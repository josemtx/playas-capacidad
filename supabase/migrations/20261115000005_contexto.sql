-- La zona, la franja y el modo de cada respuesta son columnas, no respuestas, pero el panel los
-- necesita como cualquier otra pregunta («qué zonas usan más», «saturación según la hora»…).
-- Aquí se exponen como preguntas de contexto: contexto.zona, contexto.franja y contexto.modo.
-- El total de contexto.modo es el número de respuestas de la campaña.
-- Las reglas de publicación no cambian (n ≥ 10; lugares con menos de 5 → «Otro»).
create or replace view v_indicador as
with r as (
  select r.id, c.playa_id, r.campana_id, date_trunc('month', r.dia)::date as mes,
         coalesce(r.unidad_codigo, '(sin zona)') as unidad_codigo, e.key as pregunta, v.opcion
  from respuesta r
  join campana c on c.id = r.campana_id
  cross join lateral jsonb_each(r.respuestas || jsonb_strip_nulls(jsonb_build_object(
    'contexto.zona', r.unidad_codigo, 'contexto.franja', r.franja, 'contexto.modo', r.modo))) e
  cross join lateral jsonb_array_elements_text(
    case when jsonb_typeof(e.value) = 'array' then e.value else jsonb_build_array(e.value) end) v(opcion)
  where jsonb_typeof(e.value) <> 'null'
),
opciones as (
  select playa_id, campana_id, mes, unidad_codigo, pregunta, opcion, count(distinct id) as n_opcion,
         grouping(mes) as sin_mes, grouping(unidad_codigo) as sin_unidad
  from r
  group by grouping sets (
    (playa_id, campana_id, mes, unidad_codigo, pregunta, opcion),
    (playa_id, campana_id, mes, pregunta, opcion),
    (playa_id, campana_id, unidad_codigo, pregunta, opcion),
    (playa_id, campana_id, pregunta, opcion))
),
totales as (
  select playa_id, campana_id, mes, unidad_codigo, pregunta, count(distinct id) as n_total,
         grouping(mes) as sin_mes, grouping(unidad_codigo) as sin_unidad
  from r
  group by grouping sets (
    (playa_id, campana_id, mes, unidad_codigo, pregunta),
    (playa_id, campana_id, mes, pregunta),
    (playa_id, campana_id, unidad_codigo, pregunta),
    (playa_id, campana_id, pregunta))
),
unidos as (
  select o.playa_id, o.campana_id,
         case when o.sin_mes = 1 then null else o.mes end as mes,
         case when o.sin_unidad = 1 then null else o.unidad_codigo end as unidad_codigo,
         o.pregunta, o.opcion, o.n_opcion, t.n_total
  from opciones o
  join totales t
    on t.playa_id = o.playa_id and t.campana_id = o.campana_id and t.pregunta = o.pregunta
   and t.sin_mes = o.sin_mes and t.sin_unidad = o.sin_unidad
   and t.mes is not distinct from o.mes and t.unidad_codigo is not distinct from o.unidad_codigo
  where t.n_total >= 10
)
select playa_id, campana_id, mes, unidad_codigo, pregunta,
       case when pregunta = 'perfil.lugar' and n_opcion < 5 then 'Otro' else opcion end as opcion,
       sum(n_opcion)::integer as n_opcion, n_total::integer as n_total
from unidos
group by playa_id, campana_id, mes, unidad_codigo, pregunta,
         case when pregunta = 'perfil.lugar' and n_opcion < 5 then 'Otro' else opcion end, n_total;

-- El cruce admite también las preguntas de contexto y, opcionalmente, limitarse a una zona
-- (p. ej. saturación según la franja, solo en el área de reposo).
drop function app.cruce(text, text, text);
create function app.cruce(campana text, pregunta_a text, pregunta_b text, en_zona text default null)
returns table (opcion_a text, opcion_b text, n integer, n_fila integer)
language sql stable security definer set search_path = public as $$
  with x as (
    select r.id, r.respuestas || jsonb_strip_nulls(jsonb_build_object(
             'contexto.zona', r.unidad_codigo, 'contexto.franja', r.franja, 'contexto.modo', r.modo)) as resp
    from respuesta r
    where r.campana_id = campana and (en_zona is null or r.unidad_codigo = en_zona)
  ),
  r as (
    select x.id, a.opcion as opcion_a, b.opcion as opcion_b
    from x
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(x.resp -> pregunta_a) = 'array' then x.resp -> pregunta_a else jsonb_build_array(x.resp -> pregunta_a) end) a(opcion)
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(x.resp -> pregunta_b) = 'array' then x.resp -> pregunta_b else jsonb_build_array(x.resp -> pregunta_b) end) b(opcion)
    where x.resp ? pregunta_a and x.resp ? pregunta_b
      and jsonb_typeof(x.resp -> pregunta_a) <> 'null' and jsonb_typeof(x.resp -> pregunta_b) <> 'null'
  ),
  filas as (select opcion_a, count(distinct id) as n_fila from r group by opcion_a),
  -- Lugares poco frecuentes → «Otro» (en cualquiera de las dos preguntas). Como segunda pregunta,
  -- la regla se aplica dentro de cada fila: un lugar con menos de 5 personas en esa fila va a «Otro».
  r2 as (
    select r.id,
           case when pregunta_a = 'perfil.lugar' and f.n_fila < 5 then 'Otro' else r.opcion_a end as opcion_a,
           case when pregunta_b = 'perfil.lugar' and (select count(distinct y.id) from r y where y.opcion_b = r.opcion_b and y.opcion_a = r.opcion_a) < 5 then 'Otro' else r.opcion_b end as opcion_b
    from r join filas f on f.opcion_a = r.opcion_a
  ),
  celdas as (select opcion_a, opcion_b, count(distinct id) as n from r2 group by opcion_a, opcion_b),
  totales as (select opcion_a, count(distinct id) as n_fila from r2 group by opcion_a)
  select c.opcion_a, c.opcion_b, c.n::integer, t.n_fila::integer
  from celdas c join totales t using (opcion_a)
  where t.n_fila >= 10
  order by c.opcion_a, c.opcion_b
$$;

grant execute on function app.cruce(text, text, text, text) to anon, authenticated;
