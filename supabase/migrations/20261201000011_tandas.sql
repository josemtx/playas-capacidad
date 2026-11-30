-- Publicación «en vivo» por tandas de 10 (ADR-018). Si las cifras cambiaran con cada respuesta,
-- restar las de dos momentos daría las respuestas que llegaron entre medias. El público ya no lee
-- las cifras en directo (v_indicador y el cruce dejan de ser públicos), sino una copia publicada:
--
-- 1. El total de cada pregunta (toda la playa, toda la campaña) se pone al día cuando ha cambiado
--    en 10 respuestas o más: en vivo, de 10 en 10.
-- 2. Lo que reparte ese total (meses, zonas, meses por zona y los cruces en los que es la segunda
--    pregunta) se pone al día EN BLOQUE y con el MISMO corte que un total ya publicado, y solo si
--    cada una de sus cifras ha cambiado en 0 o en 10 o más. Si no, espera. Así, el total menos la
--    suma de sus partes solo puede dar tandas de 10 que ya son públicas. (Con cada cifra por su
--    lado, una simulación daba grupos de 1 a 9 personas en 41 de 52 días.)
--
-- El corte es el id de la última respuesta incluida. publicado_corte guarda, por pregunta, el del
-- total y el del detalle. Aprobado por Jose («tandas de 10» y el arreglo en bloque, 30/11/2026).

create function app.indicador(campana text, corte bigint)
returns table (playa_id text, campana_id text, mes date, unidad_codigo text, pregunta text, opcion text, n_opcion integer, n_total integer)
language sql stable as $$
with r as (
  select r.id, c.playa_id, r.campana_id, date_trunc('month', r.dia)::date as mes,
         coalesce(r.unidad_codigo, '(sin zona)') as unidad_codigo, e.key as pregunta, v.opcion
  from respuesta r
  join campana c on c.id = r.campana_id
  cross join lateral jsonb_each(r.respuestas || jsonb_strip_nulls(jsonb_build_object(
    'contexto.zona', r.unidad_codigo, 'contexto.franja', r.franja, 'contexto.modo', r.modo))) e
  cross join lateral jsonb_array_elements_text(
    case when jsonb_typeof(e.value) = 'array' then e.value else jsonb_build_array(e.value) end) v(opcion)
  where jsonb_typeof(e.value) <> 'null' and r.campana_id = indicador.campana and r.id <= indicador.corte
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
         case when pregunta = 'perfil.lugar' and n_opcion < 5 then 'Otro' else opcion end, n_total
$$;
revoke execute on function app.indicador(text, bigint) from public, anon, authenticated;

-- v_indicador: lo mismo, con todas las respuestas (las reglas de publicación de la 0009, en un solo sitio).
create or replace view v_indicador as
select i.* from campana c cross join lateral app.indicador(c.id, 9223372036854775807) i;

drop function app.cruce(text, text, text, text);
create function app.cruce(campana text, pregunta_a text, pregunta_b text, en_zona text default null, corte bigint default null)
returns table (opcion_a text, opcion_b text, n integer, n_fila integer)
language sql stable security definer set search_path = public as $$
  with x as (
    select r.id, r.respuestas || jsonb_strip_nulls(jsonb_build_object(
             'contexto.zona', coalesce(r.unidad_codigo, '(sin zona)'), 'contexto.franja', r.franja, 'contexto.modo', r.modo)) as resp
    from respuesta r
    where r.campana_id = campana and (en_zona is null or r.unidad_codigo = en_zona) and (corte is null or r.id <= corte)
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
revoke execute on function app.cruce(text, text, text, text, bigint) from public, anon, authenticated;

create table publicado_indicador (
  playa_id text not null,
  campana_id text not null references campana (id) on delete cascade,
  mes date,
  unidad_codigo text,
  pregunta text not null,
  opcion text not null,
  n_opcion integer not null,
  n_total integer not null
);
create index publicado_indicador_campana on publicado_indicador (campana_id, pregunta);

create table publicado_cruce (
  campana_id text not null references campana (id) on delete cascade,
  pregunta_a text not null,
  pregunta_b text not null,
  zona text, -- nulo: toda la playa
  opcion_a text not null,
  opcion_b text not null,
  n integer not null,
  n_fila integer not null
);
create index publicado_cruce_campana on publicado_cruce (campana_id, pregunta_b);

-- Corte (id de la última respuesta incluida) de lo publicado de cada pregunta: su total y su detalle.
create table publicado_corte (
  campana_id text not null references campana (id) on delete cascade,
  pregunta text not null,
  total bigint not null,
  detalle bigint,
  primary key (campana_id, pregunta)
);

alter table publicado_indicador enable row level security;
alter table publicado_cruce enable row level security;
alter table publicado_corte enable row level security; -- sin políticas: solo la usa publicar()
create policy lectura_publica on publicado_indicador for select using (true);
create policy lectura_publica on publicado_cruce for select using (true);
grant select on publicado_indicador, publicado_cruce to anon, authenticated;

-- Lo en directo deja de ser público: solo lo lee publicar().
revoke select on v_indicador from anon, authenticated;
revoke execute on function cruce(text, text, text, text) from public, anon, authenticated;

-- Pone al día la copia publicada. Cualquiera puede llamarla (la exportación lo hace con la clave
-- pública): llamarla más a menudo no cambia nada, porque todo se mueve de 10 en 10.
create function publicar() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_c record;
  v_ultima bigint;
  v_corte bigint;
  v_q record;
  v_espera boolean;
begin
  lock table publicado_indicador, publicado_cruce, publicado_corte in exclusive mode;
  for v_c in select k.id, k.playa_id from campana k order by k.id loop
    select coalesce(max(r.id), 0) into v_ultima from respuesta r where r.campana_id = v_c.id;

    -- 1 · Totales: cada pregunta, cuando ha cambiado en 10 o más (o ha aparecido o desaparecido).
    create temp table pub_ahora on commit drop as
      select i.* from app.indicador(v_c.id, v_ultima) i where i.mes is null and i.unidad_codigo is null;
    create temp table pub_cambian on commit drop as
      select coalesce(a.pregunta, p.pregunta) as pregunta, a.pregunta is not null as existe
      from (select distinct x.pregunta, x.n_total from pub_ahora x) a
      full join (select distinct x.pregunta, x.n_total from publicado_indicador x
                 where x.campana_id = v_c.id and x.mes is null and x.unidad_codigo is null) p on p.pregunta = a.pregunta
      where a.pregunta is null or p.pregunta is null or abs(a.n_total - p.n_total) >= 10;
    delete from publicado_indicador x using pub_cambian c
      where x.campana_id = v_c.id and x.mes is null and x.unidad_codigo is null and x.pregunta = c.pregunta;
    insert into publicado_indicador select a.* from pub_ahora a join pub_cambian c on c.pregunta = a.pregunta;
    insert into publicado_corte (campana_id, pregunta, total)
      select v_c.id, c.pregunta, v_ultima from pub_cambian c where c.existe
      on conflict (campana_id, pregunta) do update set total = excluded.total;
    drop table pub_ahora;
    drop table pub_cambian;

    -- 2 · Detalle de cada pregunta, en bloque, al corte de su total.
    for v_corte in select distinct k.total from publicado_corte k
                   where k.campana_id = v_c.id and k.total is distinct from k.detalle loop
      create temp table det_ahora on commit drop as
        select i.* from app.indicador(v_c.id, v_corte) i
        where not (i.mes is null and i.unidad_codigo is null)
          and i.pregunta in (select k.pregunta from publicado_corte k where k.campana_id = v_c.id and k.total = v_corte);
      create temp table cru_ahora on commit drop as
        select p.a as pregunta_a, p.b as pregunta_b, z.codigo as zona, x.opcion_a, x.opcion_b, x.n, x.n_fila
        from cruce_publico p
        join publicado_corte kb on kb.campana_id = v_c.id and kb.pregunta = p.b and kb.total = v_corte
        cross join lateral (select null::text as codigo union all
                            select u.codigo from unidad u where u.playa_id = v_c.playa_id and p.por_zona) z
        cross join lateral app.cruce(v_c.id, p.a, p.b, z.codigo, v_corte) x;
      for v_q in select k.pregunta from publicado_corte k
                 where k.campana_id = v_c.id and k.total = v_corte and k.total is distinct from k.detalle loop
        v_espera :=
          -- un cruce cuya primera pregunta tiene su total en otro corte: lo que no cuadrara entre
          -- ambos totales serían unas pocas personas
          exists (select 1 from cruce_publico p
                  join publicado_corte ka on ka.campana_id = v_c.id and ka.pregunta = p.a
                  where p.b = v_q.pregunta and ka.total <> v_corte)
          -- una cifra del detalle que ha cambiado en menos de 10
          or exists (
            select 1
            from (select distinct x.mes, x.unidad_codigo, x.n_total from det_ahora x where x.pregunta = v_q.pregunta) a
            full join (select distinct x.mes, x.unidad_codigo, x.n_total from publicado_indicador x
                       where x.campana_id = v_c.id and x.pregunta = v_q.pregunta and not (x.mes is null and x.unidad_codigo is null)) p
              on coalesce(p.mes, '0001-01-01') = coalesce(a.mes, '0001-01-01') and coalesce(p.unidad_codigo, '') = coalesce(a.unidad_codigo, '')
            where abs(coalesce(a.n_total, 0) - coalesce(p.n_total, 0)) between 1 and 9)
          or exists (
            select 1
            from (select distinct x.pregunta_a, x.zona, x.opcion_a, x.n_fila from cru_ahora x where x.pregunta_b = v_q.pregunta) a
            full join (select distinct x.pregunta_a, x.zona, x.opcion_a, x.n_fila from publicado_cruce x
                       where x.campana_id = v_c.id and x.pregunta_b = v_q.pregunta) p
              on p.pregunta_a = a.pregunta_a and coalesce(p.zona, '') = coalesce(a.zona, '') and p.opcion_a = a.opcion_a
            where abs(coalesce(a.n_fila, 0) - coalesce(p.n_fila, 0)) between 1 and 9);
        if not v_espera then
          delete from publicado_indicador x
            where x.campana_id = v_c.id and x.pregunta = v_q.pregunta and not (x.mes is null and x.unidad_codigo is null);
          insert into publicado_indicador select a.* from det_ahora a where a.pregunta = v_q.pregunta;
          delete from publicado_cruce x where x.campana_id = v_c.id and x.pregunta_b = v_q.pregunta;
          insert into publicado_cruce
            select v_c.id, a.pregunta_a, a.pregunta_b, a.zona, a.opcion_a, a.opcion_b, a.n, a.n_fila from cru_ahora a where a.pregunta_b = v_q.pregunta;
          update publicado_corte k set detalle = v_corte where k.campana_id = v_c.id and k.pregunta = v_q.pregunta;
        end if;
      end loop;
      drop table det_ahora;
      drop table cru_ahora;
    end loop;
  end loop;
end $$;
revoke execute on function publicar() from public;
grant execute on function publicar() to anon, authenticated;
