-- Supresión complementaria (ADR-016) y modo presencial solo por su canal.
--
-- 1. Un grupo con menos de 10 respuestas no se publica, pero se podía deducir restando: el total de
--    la campaña menos las zonas publicadas daba el reparto de las zonas ocultas (en el estudio del
--    Confital, el de 7 personas). Ahora, si hay zonas ocultas, se juntan en «(otras zonas)»; si
--    juntas no llegan a 10, se les añaden las zonas publicadas más pequeñas hasta llegar. Si al final
--    todas las zonas acaban juntas, no se publica ninguna zona (sería igual que el total). Lo mismo,
--    en los cruces: las filas de menos de 10 se juntan en «Otro» (o «(otras zonas)» si la primera
--    pregunta es la zona). Aprobado por Jose («otras zonas», 30/11/2026).
--    En los cruces cuentan también quienes no respondieron la primera pregunta («(sin respuesta)»;
--    sin zona, «(sin zona)»): si no, el total de la segunda menos las filas los dejaba al descubierto.
--    Queda abierta la misma resta con los meses (el total menos los meses publicados).
-- 2. Cualquiera podía responder en modo presencial (el de quien encuesta) y falsear lo que apunta.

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
-- Zonas de cada grupo (campaña o mes, y pregunta): en orden, primero las ocultas y después las
-- publicadas de menor a mayor; «antes» es lo que suman las anteriores.
zonas as (
  select t.playa_id, t.campana_id, t.sin_mes, t.mes, t.pregunta, t.unidad_codigo, t.n_total,
         bool_or(t.n_total < 10) over todo as hay_ocultas,
         count(*) over todo as n_zonas,
         coalesce(sum(t.n_total) over (todo order by (t.n_total < 10) desc, t.n_total, t.unidad_codigo rows between unbounded preceding and 1 preceding), 0) as antes
  from totales t
  where t.sin_unidad = 0
  window todo as (partition by t.playa_id, t.campana_id, t.sin_mes, t.mes, t.pregunta)
),
destino as (
  select z.*, case when z.n_total < 10 or (z.hay_ocultas and z.antes < 10) then '(otras zonas)' else z.unidad_codigo end as grupo
  from zonas z
),
grupos_zona as (
  select playa_id, campana_id, sin_mes, mes, pregunta, grupo, sum(n_total) as n_total, count(*) as juntas, max(n_zonas) as n_zonas
  from destino group by playa_id, campana_id, sin_mes, mes, pregunta, grupo
),
unidos as (
  -- Toda la playa (por campaña o por mes)
  select o.playa_id, o.campana_id, case when o.sin_mes = 1 then null else o.mes end as mes, null::text as unidad_codigo,
         o.pregunta, o.opcion, o.n_opcion, t.n_total
  from opciones o
  join totales t
    on t.playa_id = o.playa_id and t.campana_id = o.campana_id and t.pregunta = o.pregunta
   and t.sin_mes = o.sin_mes and t.sin_unidad = 1 and t.mes is not distinct from o.mes
  where o.sin_unidad = 1 and t.n_total >= 10
  union all
  -- Por zona: las publicadas, y las demás juntas en «(otras zonas)»
  select o.playa_id, o.campana_id, case when o.sin_mes = 1 then null else o.mes end, d.grupo,
         o.pregunta, o.opcion, sum(o.n_opcion), g.n_total
  from opciones o
  join destino d
    on d.playa_id = o.playa_id and d.campana_id = o.campana_id and d.pregunta = o.pregunta
   and d.sin_mes = o.sin_mes and d.mes is not distinct from o.mes and d.unidad_codigo = o.unidad_codigo
  join grupos_zona g
    on g.playa_id = d.playa_id and g.campana_id = d.campana_id and g.pregunta = d.pregunta
   and g.sin_mes = d.sin_mes and g.mes is not distinct from d.mes and g.grupo = d.grupo
  where o.sin_unidad = 0 and g.n_total >= 10 and not (g.grupo = '(otras zonas)' and g.juntas = g.n_zonas)
  group by o.playa_id, o.campana_id, o.sin_mes, o.mes, d.grupo, o.pregunta, o.opcion, g.n_total
)
-- El lugar de procedencia: los lugares con menos de 5 personas en el grupo, como «Otro».
select playa_id, campana_id, mes, unidad_codigo, pregunta,
       case when pregunta = 'perfil.lugar' and n_opcion < 5 then 'Otro' else opcion end as opcion,
       sum(n_opcion)::integer as n_opcion, n_total::integer as n_total
from unidos
group by playa_id, campana_id, mes, unidad_codigo, pregunta,
         case when pregunta = 'perfil.lugar' and n_opcion < 5 then 'Otro' else opcion end, n_total;

create or replace function app.cruce(campana text, pregunta_a text, pregunta_b text, en_zona text default null)
returns table (opcion_a text, opcion_b text, n integer, n_fila integer)
language sql stable security definer set search_path = public as $$
  with x as (
    select r.id, r.respuestas || jsonb_strip_nulls(jsonb_build_object(
             'contexto.zona', coalesce(r.unidad_codigo, '(sin zona)'), 'contexto.franja', r.franja, 'contexto.modo', r.modo)) as resp
    from respuesta r
    where r.campana_id = campana and (en_zona is null or r.unidad_codigo = en_zona)
  ),
  r as (
    select x.id, a.opcion as opcion_a, b.opcion as opcion_b
    from x
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(x.resp -> pregunta_a) = 'array' then x.resp -> pregunta_a
           when x.resp ? pregunta_a and jsonb_typeof(x.resp -> pregunta_a) <> 'null' then jsonb_build_array(x.resp -> pregunta_a)
           else '["(sin respuesta)"]'::jsonb end) a(opcion)
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(x.resp -> pregunta_b) = 'array' then x.resp -> pregunta_b else jsonb_build_array(x.resp -> pregunta_b) end) b(opcion)
    where x.resp ? pregunta_b and jsonb_typeof(x.resp -> pregunta_b) <> 'null'
  ),
  filas as (select opcion_a, count(distinct id) as n_fila from r group by opcion_a),
  r2 as (
    select r.id,
           case when pregunta_a = 'perfil.lugar' and f.n_fila < 5 then 'Otro' else r.opcion_a end as opcion_a,
           case when pregunta_b = 'perfil.lugar' and (select count(distinct y.id) from r y where y.opcion_b = r.opcion_b and y.opcion_a = r.opcion_a) < 5 then 'Otro' else r.opcion_b end as opcion_b
    from r join filas f on f.opcion_a = r.opcion_a
  ),
  -- Filas de menos de 10, y las más pequeñas de las publicadas hasta llegar a 10: juntas, en «Otro».
  orden as (
    select opcion_a, n_fila, bool_or(n_fila < 10) over () as hay_ocultas, count(*) over () as n_filas,
           coalesce(sum(n_fila) over (order by (n_fila < 10) desc, n_fila, opcion_a rows between unbounded preceding and 1 preceding), 0) as antes
    from (select opcion_a, count(distinct id) as n_fila from r2 group by opcion_a) t
  ),
  destino as (
    select opcion_a,
           case when n_fila < 10 or (hay_ocultas and antes < 10)
                then case when pregunta_a = 'contexto.zona' then '(otras zonas)' else 'Otro' end
                else opcion_a end as fila,
           n_fila < 10 or (hay_ocultas and antes < 10) as al_cubo,
           n_filas
    from orden
  ),
  juntas as (select fila, bool_or(al_cubo) as cubo, count(*) as juntas, max(n_filas) as n_filas from destino group by fila),
  r3 as (select r2.id, d.fila as opcion_a, r2.opcion_b from r2 join destino d using (opcion_a)),
  celdas as (select opcion_a, opcion_b, count(distinct id) as n from r3 group by opcion_a, opcion_b),
  totales as (select opcion_a, count(distinct id) as n_fila from r3 group by opcion_a)
  select c.opcion_a, c.opcion_b, c.n::integer, t.n_fila::integer
  from celdas c join totales t using (opcion_a) join juntas j on j.fila = c.opcion_a
  where t.n_fila >= 10 and not (j.cubo and j.juntas = j.n_filas)
  order by c.opcion_a, c.opcion_b
$$;
revoke execute on function app.cruce(text, text, text, text) from public, anon, authenticated;

create or replace function responder(
  campana text, canal text, unidad text, dia date, franja text, modo text,
  respuestas jsonb, envio uuid, lugar_otro text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_c public.campana%rowtype;
  v_preguntas jsonb;
  v_modulos jsonb;
  v_p jsonb;
  v_clave text;
  v_valor jsonb;
  v_texto text;
  v_n integer;
  v_id bigint;
  v_lugar_otro boolean := false;
  v_otro text := nullif(btrim(regexp_replace(coalesce(responder.lugar_otro, ''), '[[:cntrl:]]', ' ', 'g')), '');
begin
  if responder.envio is null or responder.dia is null or responder.respuestas is null or jsonb_typeof(responder.respuestas) <> 'object' then
    perform app.rechazar('respuesta_no_valida', 'faltan datos');
  end if;
  -- Reintento de un envío ya guardado: ni se repite ni cuenta para el tope.
  if exists (select 1 from respuesta r where r.envio = responder.envio) then return; end if;

  select k.* into v_c from campana k where k.id = responder.campana;
  if not found or not v_c.activa or responder.dia < v_c.inicio or responder.dia > coalesce(v_c.fin, responder.dia) then
    perform app.rechazar('campana_cerrada');
  end if;
  -- El día lo pone el móvil al responder (la cola sin conexión envía después): como mucho, una
  -- semana atrás; un día de margen hacia delante por los husos horarios.
  if responder.dia < current_date - 7 or responder.dia > current_date + 1 then perform app.rechazar('dia_no_valido'); end if;
  if responder.franja is null or responder.franja not in ('manana', 'mediodia', 'tarde')
     or responder.modo is null or responder.modo not in ('presencial', 'en_linea') then
    perform app.rechazar('respuesta_no_valida', 'franja o modo');
  end if;
  if responder.canal is not null and not exists (select 1 from canal k where k.codigo = responder.canal and k.playa_id = v_c.playa_id) then
    perform app.rechazar('canal_no_valido');
  end if;
  -- Lo que apunta quien encuesta (modo presencial) solo llega por el canal de la encuesta presencial.
  if responder.modo = 'presencial' and not exists (select 1 from canal k where k.codigo = responder.canal and k.playa_id = v_c.playa_id and k.tipo = 'presencial') then
    perform app.rechazar('respuesta_no_valida', 'modo presencial sin el canal de la encuesta presencial');
  end if;

  select v.preguntas into v_preguntas from cuestionario_version v where v.id = v_c.version_id;
  select coalesce(y.config -> 'modulos', '[]'::jsonb) into v_modulos from playa y where y.id = v_c.playa_id;

  -- La zona va en su columna: una unidad de la playa; puede faltar solo si el cuestionario no la exige.
  if responder.unidad is not null then
    if not exists (select 1 from unidad u where u.playa_id = v_c.playa_id and u.codigo = responder.unidad) then
      perform app.rechazar('zona_no_valida');
    end if;
  elsif exists (select 1 from jsonb_array_elements(v_preguntas) x where x ->> 'tipo' = 'zona' and (x ->> 'obligatoria')::boolean and x -> 'modos' ? responder.modo) then
    perform app.rechazar('zona_no_valida');
  end if;

  -- Cada respuesta: de una pregunta del cuestionario que valga en este modo y en esta playa, y con
  -- un valor de los suyos. Nada de texto libre: lo que entra aquí acaba en los agregados públicos.
  for v_clave, v_valor in select e.key, e.value from jsonb_each(responder.respuestas) e loop
    select x into v_p from jsonb_array_elements(v_preguntas) x where x ->> 'id' = v_clave;
    if v_p is null or v_p ->> 'tipo' in ('contexto', 'zona') or not v_p -> 'modos' ? responder.modo
       or (v_p ? 'modulo' and not v_modulos ? (v_p ->> 'modulo')) then
      perform app.rechazar('respuesta_no_valida', v_clave);
    end if;
    v_texto := v_valor #>> '{}';
    case v_p ->> 'tipo'
      when 'unica', 'escala' then
        if jsonb_typeof(v_valor) <> 'string' or not exists (select 1 from jsonb_array_elements(v_p -> 'opciones') o where o ->> 'codigo' = v_texto) then
          perform app.rechazar('respuesta_no_valida', v_clave);
        end if;
      when 'multiple' then
        if jsonb_typeof(v_valor) <> 'array' or jsonb_array_length(v_valor) = 0 then
          perform app.rechazar('respuesta_no_valida', v_clave);
        elsif exists (select 1 from jsonb_array_elements(v_valor) e
                      where jsonb_typeof(e) <> 'string' or not exists (select 1 from jsonb_array_elements(v_p -> 'opciones') o where o ->> 'codigo' = e #>> '{}'))
              or (select count(distinct e) <> count(*) from jsonb_array_elements(v_valor) e) then
          perform app.rechazar('respuesta_no_valida', v_clave);
        end if;
      when 'numero' then
        if jsonb_typeof(v_valor) <> 'number' then
          perform app.rechazar('respuesta_no_valida', v_clave);
        elsif v_texto::numeric <> trunc(v_texto::numeric)
              or v_texto::numeric < coalesce((v_p ->> 'min')::numeric, 0) or v_texto::numeric > coalesce((v_p ->> 'max')::numeric, 100000) then
          perform app.rechazar('respuesta_no_valida', v_clave);
        end if;
      when 'lugar' then
        -- Un lugar de la lista de la campaña (según la respuesta de la que depende) u «Otro».
        if jsonb_typeof(v_valor) <> 'string' then
          perform app.rechazar('respuesta_no_valida', v_clave);
        elsif v_texto = 'Otro' then
          v_lugar_otro := true;
        elsif not coalesce(v_c.lugares -> coalesce(responder.respuestas ->> (v_p ->> 'segun'), '') ? v_texto, false) then
          perform app.rechazar('respuesta_no_valida', v_clave);
        end if;
      else
        perform app.rechazar('respuesta_no_valida', v_clave);
    end case;
  end loop;
  if v_otro is not null and not v_lugar_otro then perform app.rechazar('respuesta_no_valida', 'lugar_otro'); end if;

  -- Las obligatorias de este modo y de esta playa.
  select x ->> 'id' into v_clave from jsonb_array_elements(v_preguntas) x
  where (x ->> 'obligatoria')::boolean and x ->> 'tipo' not in ('contexto', 'zona') and x -> 'modos' ? responder.modo
    and (not x ? 'modulo' or v_modulos ? (x ->> 'modulo')) and not responder.respuestas ? (x ->> 'id')
  limit 1;
  if v_clave is not null then perform app.rechazar('respuesta_no_valida', 'falta ' || v_clave); end if;

  -- Tope diario: acota los envíos masivos sin guardar la IP ni la hora.
  insert into recepcion_diaria as d (campana_id, dia, n) values (v_c.id, current_date, 1)
  on conflict on constraint recepcion_diaria_pkey do update set n = d.n + 1
  returning d.n into v_n;
  if v_n > v_c.tope_diario then raise exception using errcode = 'PT429', message = 'tope_diario'; end if;

  insert into respuesta (campana_id, canal_codigo, unidad_codigo, dia, franja, modo, respuestas, envio)
  values (v_c.id, responder.canal, responder.unidad, responder.dia, responder.franja, responder.modo, responder.respuestas, responder.envio)
  returning id into v_id;
  if v_otro is not null then insert into lugar_propuesto (respuesta_id, texto) values (v_id, left(v_otro, 60)); end if;
end $$;
