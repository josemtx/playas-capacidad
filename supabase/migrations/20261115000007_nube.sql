-- La base en la nube (ADR-011): el exportador de agregados la lee por la API de Supabase con la
-- clave pública, como cualquiera en internet. Por eso todo lo que lee está en public (lo que publica
-- la API) y la clave pública no da más de lo que publica la web.

-- Cruces: el público solo puede pedir los que publica la web. Con cualquier par de preguntas y una
-- zona se podrían obtener grupos muy pequeños. La lista es la de CRUCES y CRUCES_POR_ZONA en
-- src/datos/agregados.ts (un test comprueba que coinciden).
create table cruce_publico (
  a text not null,
  b text not null,
  por_zona boolean not null default false, -- también se puede pedir limitado a cada zona
  primary key (a, b)
);
alter table cruce_publico enable row level security;
insert into cruce_publico (a, b, por_zona) values
  ('perfil.procedencia', 'perfil.lugar', false),
  ('perfil.procedencia', 'uso.medio', false),
  ('perfil.procedencia', 'uso.estancia', false),
  ('perfil.procedencia', 'tolerancia.haria', false),
  ('perfil.procedencia', 'tolerancia.acoger', false),
  ('perfil.procedencia', 'servicios.suficientes', false),
  ('perfil.edad', 'tolerancia.dejaria', false),
  ('perfil.edad', 'servicios.suficientes', false),
  ('uso.actividad', 'uso.estancia', false),
  ('uso.frecuencia', 'uso.medio', false),
  ('uso.frecuencia', 'tolerancia.acoger', false),
  ('uso.frecuencia', 'condicionante.cierre_bano', false),
  ('contexto.zona', 'situacion', false),
  ('contexto.zona', 'espacio', false),
  ('contexto.tipo_dia', 'situacion', false),
  ('contexto.franja', 'saturacion', true),
  ('contexto.franja', 'comodidad', true);

create function cruce(campana text, pregunta_a text, pregunta_b text, en_zona text default null)
returns table (opcion_a text, opcion_b text, n integer, n_fila integer)
language sql stable security definer set search_path = public as $$
  select x.* from app.cruce(campana, pregunta_a, pregunta_b, en_zona) x
  where exists (select 1 from cruce_publico p where p.a = pregunta_a and p.b = pregunta_b and (en_zona is null or p.por_zona))
$$;
revoke execute on function app.cruce(text, text, text, text) from public, anon, authenticated;
grant execute on function cruce(text, text, text, text) to anon, authenticated;

-- La geometría de cada conflicto visible, ya en GeoJSON (6 decimales, unos 10 cm), para que el
-- exportador la lea igual de la base local que de la API.
create or replace view v_conflictos_publicos as
select k.id, k.playa_id, k.categoria, cat.nombre as categoria_nombre, k.titulo, k.descripcion,
       k.unidad_codigo, k.geom, k.estado, k.abierto, k.resuelto, k.fuente,
       (select count(*) from reporte rp where rp.conflicto_id = k.id and rp.estado = 'validado')::integer as reportes,
       extensions.st_asgeojson(k.geom, 6)::json as geometria
from conflicto k
join categoria cat on cat.playa_id = k.playa_id and cat.codigo = k.categoria
where k.estado in ('validado', 'asignado', 'en_actuacion', 'resuelto', 'reabierto') and not cat.sensible;
