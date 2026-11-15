-- Cruce de dos preguntas (p. ej. procedencia × medio de llegada) para los gráficos de barras apiladas.
-- Solo se devuelven las filas (opciones de la primera pregunta) con al menos 10 respuestas, y los
-- lugares de procedencia con menos de 5 personas se juntan en «Otro», como en v_indicador.
-- Se expone como función (RPC) y no como vista para no calcular todos los pares posibles.
create or replace function app.cruce(campana text, pregunta_a text, pregunta_b text)
returns table (opcion_a text, opcion_b text, n integer, n_fila integer)
language sql stable security definer set search_path = public as $$
  with r as (
    select r.id, a.opcion as opcion_a, b.opcion as opcion_b
    from respuesta r
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(r.respuestas -> pregunta_a) = 'array' then r.respuestas -> pregunta_a else jsonb_build_array(r.respuestas -> pregunta_a) end) a(opcion)
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(r.respuestas -> pregunta_b) = 'array' then r.respuestas -> pregunta_b else jsonb_build_array(r.respuestas -> pregunta_b) end) b(opcion)
    where r.campana_id = campana and r.respuestas ? pregunta_a and r.respuestas ? pregunta_b
      and jsonb_typeof(r.respuestas -> pregunta_a) <> 'null' and jsonb_typeof(r.respuestas -> pregunta_b) <> 'null'
  ),
  filas as (select opcion_a, count(distinct id) as n_fila from r group by opcion_a),
  -- Lugares poco frecuentes → «Otro» (en cualquiera de las dos preguntas)
  r2 as (
    select r.id,
           case when pregunta_a = 'perfil.lugar' and f.n_fila < 5 then 'Otro' else r.opcion_a end as opcion_a,
           case when pregunta_b = 'perfil.lugar' and (select count(distinct x.id) from r x where x.opcion_b = r.opcion_b) < 5 then 'Otro' else r.opcion_b end as opcion_b
    from r join filas f on f.opcion_a = r.opcion_a
  ),
  celdas as (select opcion_a, opcion_b, count(distinct id) as n from r2 group by opcion_a, opcion_b),
  totales as (select opcion_a, count(distinct id) as n_fila from r2 group by opcion_a)
  select c.opcion_a, c.opcion_b, c.n::integer, t.n_fila::integer
  from celdas c join totales t using (opcion_a)
  where t.n_fila >= 10
  order by c.opcion_a, c.opcion_b
$$;

grant execute on function app.cruce(text, text, text) to anon, authenticated;
