-- La figura del artículo (ADR-025): la saturación percibida por unidad y franja, con TODAS las respuestas.
-- Es la única cifra pública que se salta el mínimo de 10 y las tandas de 10 (ADR-004, 016 y 018), por
-- decisión de Jose (22/12/2026). Por eso solo da este recuento, solo de las playas cuyo estudio tiene un
-- artículo publicado (estudio.articulo en su playa.json), y nada más: ni días, ni otras preguntas.
create function figura_articulo(playa text)
returns table (id text, nombre text, inicio date, fin date, unidad text, franja text, opcion text, n integer)
language sql stable security definer set search_path = public as $$
  select c.id, c.nombre, c.inicio, c.fin, coalesce(r.unidad_codigo, ''), r.franja, r.respuestas ->> 'saturacion', count(*)::integer
  from respuesta r
  join campana c on c.id = r.campana_id
  join playa p on p.id = c.playa_id
  where p.id = figura_articulo.playa
    and p.config #>> '{estudio,articulo}' is not null
    and r.respuestas ->> 'saturacion' is not null
  group by c.id, 5, r.franja, 7
  order by c.inicio, c.id, 5, r.franja, 7
$$;
revoke execute on function figura_articulo(text) from public;
grant execute on function figura_articulo(text) to anon, authenticated;
