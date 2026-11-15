-- Vistas públicas: lo único que lee la web (ADR-004). Se ejecutan con los permisos de su dueño
-- (no del público), así que pueden agregar tablas que el público no ve; por eso cada vista
-- aplica sus propias reglas de publicación (protocolo de anonimización).

-- Indicadores: recuento de cada opción de cada pregunta, por campaña, mes y zona.
-- Una fila por (playa, campaña, mes, zona, pregunta, opción). mes nulo = la campaña entera;
-- unidad nula = toda la playa; '(sin zona)' = respuestas que no indicaron zona.
-- Solo se publican grupos con al menos 10 respuestas a esa pregunta.
create view v_indicador as
with r as (
  select r.id, c.playa_id, r.campana_id, date_trunc('month', r.dia)::date as mes,
         coalesce(r.unidad_codigo, '(sin zona)') as unidad_codigo, e.key as pregunta, v.opcion
  from respuesta r
  join campana c on c.id = r.campana_id
  cross join lateral jsonb_each(r.respuestas) e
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
-- El lugar de procedencia es un dato casi identificativo: los lugares con menos de 5 personas
-- en el grupo se publican juntos como «Otro» (protocolo de anonimización §1).
select playa_id, campana_id, mes, unidad_codigo, pregunta,
       case when pregunta = 'perfil.lugar' and n_opcion < 5 then 'Otro' else opcion end as opcion,
       sum(n_opcion)::integer as n_opcion, n_total::integer as n_total
from unidos
group by playa_id, campana_id, mes, unidad_codigo, pregunta,
         case when pregunta = 'perfil.lugar' and n_opcion < 5 then 'Otro' else opcion end, n_total;

-- Conflictos visibles: validados y NO sensibles, con su geometría y el número de reportes que agrupan.
create view v_conflictos_publicos as
select k.id, k.playa_id, k.categoria, cat.nombre as categoria_nombre, k.titulo, k.descripcion,
       k.unidad_codigo, k.geom, k.estado, k.abierto, k.resuelto, k.fuente,
       (select count(*) from reporte rp where rp.conflicto_id = k.id and rp.estado = 'validado')::integer as reportes
from conflicto k
join categoria cat on cat.playa_id = k.playa_id and cat.codigo = k.categoria
where k.estado in ('validado', 'asignado', 'en_actuacion', 'resuelto', 'reabierto') and not cat.sensible;

-- Todas las categorías (también las sensibles), solo como recuento por zona: sin punto, texto ni foto.
create view v_conflictos_por_zona as
select k.playa_id, k.categoria, cat.nombre as categoria_nombre, cat.sensible,
       coalesce(k.unidad_codigo, '(sin zona)') as unidad_codigo,
       count(*)::integer as conflictos,
       count(*) filter (where k.estado = 'resuelto')::integer as resueltos
from conflicto k
join categoria cat on cat.playa_id = k.playa_id and cat.codigo = k.categoria
where k.estado in ('validado', 'asignado', 'en_actuacion', 'resuelto', 'reabierto')
group by k.playa_id, k.categoria, cat.nombre, cat.sensible, coalesce(k.unidad_codigo, '(sin zona)');

-- Conteos de afluencia (no contienen datos personales).
create view v_conteos as
select playa_id, fecha, periodo, tipo_dia, franja, zona, medida, valor, fuente from conteo;

grant select on v_indicador, v_conflictos_publicos, v_conflictos_por_zona, v_conteos to anon, authenticated;
