-- Las figuras del artículo (ADR-025): la saturación y la comodidad percibidas por unidad y franja, con
-- TODAS las respuestas. Son las únicas cifras públicas que se saltan el mínimo de 10 y las tandas de 10
-- (ADR-004, 016 y 018), por decisión de Jose (22/12/2026). Por eso solo da estos dos recuentos, cada uno
-- por su lado, solo de las playas cuyo estudio tiene un artículo publicado (estudio.articulo en su
-- playa.json), y nada más: ni días, ni otras preguntas (aunque donde solo hay una respuesta
-- se sabe que las dos son de la misma persona).
-- Se puede ejecutar más de una vez.
drop function if exists figura_articulo(text);
create function figura_articulo(playa text)
returns table (id text, nombre text, inicio date, fin date, pregunta text, unidad text, franja text, opcion text, n integer)
language sql stable security definer set search_path = public as $$
  select c.id, c.nombre, c.inicio, c.fin, q.pregunta, coalesce(r.unidad_codigo, ''), r.franja, r.respuestas ->> q.pregunta, count(*)::integer
  from respuesta r
  join campana c on c.id = r.campana_id
  join playa p on p.id = c.playa_id
  cross join (values ('saturacion'), ('comodidad')) q (pregunta)
  where p.id = figura_articulo.playa
    and p.config #>> '{estudio,articulo}' is not null
    and r.respuestas ->> q.pregunta is not null
  group by c.id, q.pregunta, 6, r.franja, 8
  order by c.inicio, c.id, q.pregunta, 6, r.franja, 8
$$;
revoke execute on function figura_articulo(text) from public;
grant execute on function figura_articulo(text) to anon, authenticated;
