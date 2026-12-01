-- Panel de gestión, fase 1 (B-21, ADR-019): el personal técnico de cada municipio modera los
-- reportes y los lugares escritos a mano y lleva el estado de los conflictos de sus playas.
--
-- Todo lo que cambia algo pasa por funciones: comprueban que la playa es de su municipio, que cada
-- reporte se modera una sola vez (de uno en uno: nada se junta solo) y que el estado de un conflicto
-- sigue su ciclo (auditoría 05b §5). Cada acción queda en el registro: quién, qué y cuándo.
-- El personal técnico ya no puede escribir directamente en las tablas.

-- Las vistas y funciones del panel usan PostGIS con los permisos de quien las usa (en Supabase
-- ya es así; en otros proveedores, hace falta).
grant usage on schema extensions to anon, authenticated;

-- ¿Es esta playa de uno de los municipios de quien llama?
create function app.gestiona(playa text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from playa p where p.id = gestiona.playa and p.municipio_id in (select app.municipios_del_usuario()))
$$;
revoke execute on function app.gestiona(text) from public;
grant execute on function app.gestiona(text) to authenticated;

create table registro_gestion (
  id bigint generated always as identity primary key,
  usuario uuid not null,
  cuando timestamptz not null default now(), -- del personal técnico, no de quien responde
  playa_id text not null references playa (id) on delete cascade,
  accion text not null,
  detalle jsonb not null default '{}'::jsonb
);
alter table registro_gestion enable row level security;
grant select on registro_gestion to authenticated;
create policy ver_registro on registro_gestion for select to authenticated using (app.gestiona(playa_id));

create function app.apuntar(playa text, accion text, detalle jsonb) returns void
language sql security definer set search_path = public as $$
  insert into registro_gestion (usuario, playa_id, accion, detalle) values (app.usuario(), apuntar.playa, apuntar.accion, apuntar.detalle)
$$;
revoke execute on function app.apuntar(text, text, jsonb) from public;

-- Sin escritura directa: solo por las funciones de abajo.
revoke insert, update, delete on reporte, conflicto from authenticated;
revoke update on lugar_propuesto from authenticated;

-- Lo que lee el panel (con los permisos de quien lo lee: solo lo de su municipio).
create view gestion_reportes with (security_invoker = true) as
select rp.id, rp.playa_id, rp.categoria, cat.nombre as categoria_nombre, cat.sensible, rp.unidad_codigo,
       u.nombre as unidad_nombre, rp.texto, rp.foto, rp.dia, rp.estado, rp.conflicto_id, rp.cita_publica,
       extensions.st_asgeojson(rp.geom, 6)::json as punto
from reporte rp
join categoria cat on cat.playa_id = rp.playa_id and cat.codigo = rp.categoria
left join unidad u on u.playa_id = rp.playa_id and u.codigo = rp.unidad_codigo;

create view gestion_conflictos with (security_invoker = true) as
select k.id, k.playa_id, k.categoria, cat.nombre as categoria_nombre, cat.sensible, k.titulo, k.descripcion,
       k.unidad_codigo, u.nombre as unidad_nombre, k.estado, k.responsable, k.abierto, k.resuelto, k.fuente,
       (select count(*) from reporte rp where rp.conflicto_id = k.id and rp.estado = 'validado')::integer as reportes
from conflicto k
join categoria cat on cat.playa_id = k.playa_id and cat.codigo = k.categoria
left join unidad u on u.playa_id = k.playa_id and u.codigo = k.unidad_codigo;

create view gestion_lugares with (security_invoker = true) as
select l.id, c.playa_id, r.campana_id, l.texto, l.estado
from lugar_propuesto l
join respuesta r on r.id = l.respuesta_id
join campana c on c.id = r.campana_id;

grant select on gestion_reportes, gestion_conflictos, gestion_lugares to authenticated;

-- Conflictos abiertos que se parecen a un reporte (misma categoría, y misma zona o a menos de
-- 25 m, abiertos en los últimos 60 días o sin resolver): solo una sugerencia para quien modera.
create function conflictos_parecidos(reporte bigint)
returns table (id bigint, titulo text, estado text, unidad_codigo text, distancia_m integer)
language sql stable security invoker set search_path = public as $$
  select k.id, k.titulo, k.estado, k.unidad_codigo,
         case when rp.geom is not null and k.geom is not null
              then round(extensions.st_distance(rp.geom::extensions.geography, k.geom::extensions.geography))::integer end
  from reporte rp
  join conflicto k on k.playa_id = rp.playa_id and k.categoria = rp.categoria
  where rp.id = conflictos_parecidos.reporte
    and k.estado in ('validado', 'asignado', 'en_actuacion', 'reabierto', 'resuelto')
    and (k.estado <> 'resuelto' or k.resuelto >= rp.dia - 60)
    and (k.unidad_codigo = rp.unidad_codigo
         or (rp.geom is not null and k.geom is not null
             and extensions.st_dwithin(rp.geom::extensions.geography, k.geom::extensions.geography, 25)))
  order by 5 nulls last, k.id
$$;
grant execute on function conflictos_parecidos(bigint) to authenticated;

-- Moderar un reporte nuevo, de uno en uno:
--   descartar        → no se publica (spam, fuera de ámbito, repetido…);
--   validar_nuevo    → abre un conflicto con su categoría, su zona y su punto (titulo obligatorio);
--   validar_en       → lo suma a un conflicto existente de la misma playa y categoría que elige
--                      quien modera (si estaba resuelto, se reabre).
-- cita: publicar su texto como cita (solo si se valida y la categoría no es sensible).
create function moderar_reporte(reporte bigint, accion text, conflicto bigint default null, titulo text default null, cita boolean default false)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_r public.reporte%rowtype;
  v_k public.conflicto%rowtype;
  v_sensible boolean;
  v_conflicto bigint;
begin
  select * into v_r from public.reporte r where r.id = moderar_reporte.reporte for update;
  if not found or not app.gestiona(v_r.playa_id) then perform app.rechazar('sin_permiso'); end if;
  if v_r.estado <> 'nuevo' then perform app.rechazar('ya_moderado'); end if;
  select c.sensible into v_sensible from categoria c where c.playa_id = v_r.playa_id and c.codigo = v_r.categoria;
  if cita and (v_sensible or accion = 'descartar' or v_r.texto is null) then perform app.rechazar('cita_no_valida'); end if;

  if accion = 'descartar' then
    update public.reporte r set estado = 'descartado' where r.id = v_r.id;
  elsif accion = 'validar_nuevo' then
    if nullif(btrim(coalesce(titulo, '')), '') is null then perform app.rechazar('falta_titulo'); end if;
    insert into public.conflicto (playa_id, categoria, titulo, unidad_codigo, geom, estado, abierto, fuente)
    values (v_r.playa_id, v_r.categoria, left(btrim(titulo), 120), v_r.unidad_codigo, v_r.geom, 'validado', v_r.dia, 'reporte')
    returning id into v_conflicto;
  elsif accion = 'validar_en' then
    select * into v_k from public.conflicto k where k.id = moderar_reporte.conflicto for update;
    if not found or v_k.playa_id <> v_r.playa_id or v_k.categoria <> v_r.categoria or v_k.estado in ('nuevo', 'descartado') then
      perform app.rechazar('conflicto_no_valido');
    end if;
    v_conflicto := v_k.id;
    if v_k.estado = 'resuelto' then
      update public.conflicto k set estado = 'reabierto', resuelto = null where k.id = v_k.id;
    end if;
  else
    perform app.rechazar('accion_no_valida');
  end if;

  if accion <> 'descartar' then
    update public.reporte r set estado = 'validado', conflicto_id = v_conflicto, cita_publica = moderar_reporte.cita where r.id = v_r.id;
  end if;
  perform app.apuntar(v_r.playa_id, 'reporte:' || accion, jsonb_build_object('reporte', v_r.id, 'conflicto', v_conflicto, 'cita', cita));
  return v_conflicto;
end $$;
revoke execute on function moderar_reporte(bigint, text, bigint, text, boolean) from public;
grant execute on function moderar_reporte(bigint, text, bigint, text, boolean) to authenticated;

-- Cambiar el estado de un conflicto, siguiendo su ciclo (05b §5); y su responsable, si se da.
create function cambiar_estado(conflicto bigint, estado text, responsable text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_k public.conflicto%rowtype;
begin
  select * into v_k from public.conflicto k where k.id = cambiar_estado.conflicto for update;
  if not found or not app.gestiona(v_k.playa_id) then perform app.rechazar('sin_permiso'); end if;
  if (v_k.estado, cambiar_estado.estado) not in (
       ('nuevo', 'validado'), ('nuevo', 'descartado'), ('validado', 'asignado'), ('validado', 'descartado'),
       ('asignado', 'en_actuacion'), ('en_actuacion', 'resuelto'), ('resuelto', 'reabierto'), ('reabierto', 'asignado')) then
    perform app.rechazar('estado_no_valido', v_k.estado || ' → ' || cambiar_estado.estado);
  end if;
  update public.conflicto k
  set estado = cambiar_estado.estado,
      responsable = coalesce(nullif(btrim(cambiar_estado.responsable), ''), k.responsable),
      resuelto = case when cambiar_estado.estado = 'resuelto' then current_date when cambiar_estado.estado = 'reabierto' then null else k.resuelto end
  where k.id = v_k.id;
  perform app.apuntar(v_k.playa_id, 'conflicto:estado', jsonb_build_object('conflicto', v_k.id, 'de', v_k.estado, 'a', cambiar_estado.estado));
end $$;
revoke execute on function cambiar_estado(bigint, text, text) from public;
grant execute on function cambiar_estado(bigint, text, text) to authenticated;

-- Un lugar escrito a mano: aceptado (se añadirá a la lista de la isla) o descartado.
create function moderar_lugar(lugar bigint, estado text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_playa text;
begin
  select c.playa_id into v_playa
  from lugar_propuesto l join respuesta r on r.id = l.respuesta_id join campana c on c.id = r.campana_id
  where l.id = moderar_lugar.lugar and l.estado = 'nuevo';
  if v_playa is null or not app.gestiona(v_playa) then perform app.rechazar('sin_permiso'); end if;
  if estado not in ('aceptado', 'descartado') then perform app.rechazar('estado_no_valido'); end if;
  update lugar_propuesto l set estado = moderar_lugar.estado where l.id = moderar_lugar.lugar;
  perform app.apuntar(v_playa, 'lugar:' || estado, jsonb_build_object('lugar', lugar));
end $$;
revoke execute on function moderar_lugar(bigint, text) from public;
grant execute on function moderar_lugar(bigint, text) to authenticated;
