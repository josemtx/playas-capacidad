-- Reporte ciudadano de conflictos (B-17, ADR-020). Como con las respuestas (ADR-012), el público
-- no escribe en tablas: llama a reportar(), que lo comprueba todo y guarda el reporte y su foto
-- juntos (o nada). Entra como «nuevo» y no se publica hasta que lo modera el personal técnico.
--
-- La foto se guarda dentro de la base, en una tabla privada: solo la ve el personal técnico del
-- municipio y nunca se publica (Jose, 1/12/2026). Llega ya limpia del móvil (recodificada, sin EXIF
-- ni ubicación) y aquí se comprueba: JPEG, 400 KB como mucho y sin bloque EXIF. Las categorías
-- sensibles no admiten foto ni punto exacto (auditoría 05b §6).
--
-- Cada playa abre o cierra el reporte en su configuración (playa.json → "reportes": {"abierto": true});
-- no se abre al público hasta validar el texto legal (B-04).

alter table reporte add column envio uuid unique; -- para que un reintento sin conexión no lo duplique

create table reporte_foto (
  reporte_id bigint primary key references reporte (id) on delete cascade,
  imagen bytea not null,
  bytes integer not null
);
alter table reporte_foto enable row level security;
grant select on reporte_foto to authenticated;
create policy tecnico_ve on reporte_foto for select to authenticated
  using (exists (select 1 from reporte r where r.id = reporte_id and app.gestiona(r.playa_id)));

-- Reportes recibidos cada día por playa (el día en que llegan), para el tope.
create table recepcion_reportes (
  playa_id text not null references playa (id) on delete cascade,
  dia date not null,
  n integer not null,
  primary key (playa_id, dia)
);
alter table recepcion_reportes enable row level security;

create function reportar(
  playa text, categoria text, unidad text, dia date, envio uuid,
  texto text default null, lon double precision default null, lat double precision default null,
  canal text default null, foto text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_playa public.playa%rowtype;
  v_sensible boolean;
  v_punto extensions.geometry;
  v_texto text := nullif(btrim(regexp_replace(coalesce(reportar.texto, ''), '[[:cntrl:]]', ' ', 'g')), '');
  v_imagen bytea;
  v_n integer;
  v_id bigint;
begin
  if reportar.envio is null or reportar.dia is null then perform app.rechazar('reporte_no_valido', 'faltan datos'); end if;
  if exists (select 1 from public.reporte r where r.envio = reportar.envio) then return; end if; -- reintento

  select * into v_playa from public.playa p where p.id = reportar.playa;
  if not found or coalesce((v_playa.config -> 'reportes' ->> 'abierto')::boolean, false) is not true then
    perform app.rechazar('reportes_cerrados');
  end if;
  if reportar.dia < current_date - 7 or reportar.dia > current_date + 1 then perform app.rechazar('dia_no_valido'); end if;
  select c.sensible into v_sensible from categoria c where c.playa_id = v_playa.id and c.codigo = reportar.categoria;
  if v_sensible is null then perform app.rechazar('reporte_no_valido', 'categoría'); end if;
  if reportar.unidad is null or not exists (select 1 from unidad u where u.playa_id = v_playa.id and u.codigo = reportar.unidad) then
    perform app.rechazar('zona_no_valida');
  end if;
  if reportar.canal is not null and not exists (select 1 from canal k where k.codigo = reportar.canal and k.playa_id = v_playa.id) then
    perform app.rechazar('canal_no_valido');
  end if;
  if length(v_texto) > 280 then perform app.rechazar('reporte_no_valido', 'texto de más de 280 caracteres'); end if;

  -- El punto (opcional) es el del problema, tocado en el plano: dentro de la playa (a menos de 300 m
  -- de alguna de sus zonas). En las categorías sensibles no se guarda: basta la zona.
  if (reportar.lon is null) <> (reportar.lat is null) then perform app.rechazar('punto_no_valido'); end if;
  if reportar.lon is not null and not v_sensible then
    v_punto := extensions.st_setsrid(extensions.st_point(reportar.lon, reportar.lat), 4326);
    if not exists (select 1 from unidad u where u.playa_id = v_playa.id
                   and extensions.st_dwithin(u.geom::extensions.geography, v_punto::extensions.geography, 300)) then
      perform app.rechazar('punto_no_valido');
    end if;
  end if;

  if reportar.foto is not null then
    if v_sensible then perform app.rechazar('foto_no_valida', 'categoría sensible: sin fotos'); end if;
    begin
      v_imagen := decode(reportar.foto, 'base64');
    exception when others then
      perform app.rechazar('foto_no_valida', 'no es base64');
    end;
    if length(v_imagen) > 400000 or substring(v_imagen from 1 for 3) <> '\xffd8ff'::bytea
       or position('\x457869660000'::bytea in v_imagen) > 0 then -- «Exif\0\0»: el bloque con la cámara y el GPS
      perform app.rechazar('foto_no_valida', 'JPEG de 400 KB como mucho y sin EXIF');
    end if;
  end if;

  insert into recepcion_reportes as d (playa_id, dia, n) values (v_playa.id, current_date, 1)
  on conflict on constraint recepcion_reportes_pkey do update set n = d.n + 1
  returning d.n into v_n;
  if v_n > coalesce((v_playa.config -> 'reportes' ->> 'topeDiario')::integer, 50) then
    raise exception using errcode = 'PT429', message = 'tope_diario';
  end if;

  insert into public.reporte (playa_id, categoria, unidad_codigo, geom, texto, canal_codigo, dia, estado, envio)
  values (v_playa.id, reportar.categoria, reportar.unidad, v_punto, v_texto, reportar.canal, reportar.dia, 'nuevo', reportar.envio)
  returning id into v_id;
  if v_imagen is not null then
    insert into reporte_foto (reporte_id, imagen, bytes) values (v_id, v_imagen, length(v_imagen));
  end if;
end $$;
revoke execute on function reportar(text, text, text, date, uuid, text, double precision, double precision, text, text) from public;
grant execute on function reportar(text, text, text, date, uuid, text, double precision, double precision, text, text) to anon, authenticated;

-- El panel: si el reporte tiene foto, y la foto (en base64, para verla sin descargar archivos).
create or replace view gestion_reportes with (security_invoker = true) as
select rp.id, rp.playa_id, rp.categoria, cat.nombre as categoria_nombre, cat.sensible, rp.unidad_codigo,
       u.nombre as unidad_nombre, rp.texto, rp.foto, rp.dia, rp.estado, rp.conflicto_id, rp.cita_publica,
       extensions.st_asgeojson(rp.geom, 6)::json as punto,
       exists (select 1 from reporte_foto f where f.reporte_id = rp.id) as tiene_foto
from reporte rp
join categoria cat on cat.playa_id = rp.playa_id and cat.codigo = rp.categoria
left join unidad u on u.playa_id = rp.playa_id and u.codigo = rp.unidad_codigo;

create function foto_reporte(reporte bigint) returns text
language sql stable security invoker set search_path = public as $$
  -- encode() parte el base64 en líneas de 76 caracteres: se juntan.
  select translate(encode(f.imagen, 'base64'), E'\n', '') from reporte_foto f where f.reporte_id = foto_reporte.reporte
$$;
revoke execute on function foto_reporte(bigint) from public;
grant execute on function foto_reporte(bigint) to authenticated;
