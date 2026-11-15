-- Acceso (ADR-004): el público (rol anon) solo inserta respuestas y reportes en campañas activas
-- y solo LEE vistas agregadas; el personal técnico (authenticated) ve lo de su municipio.
-- Los roles anon y authenticated ya existen en Supabase; aquí se crean si faltan (otros proveedores, tests).

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

-- Solo valen los permisos que conceden estas migraciones. Un proyecto de Supabase creado con
-- «Default privileges for new entities» daría al público todos los permisos sobre lo nuevo de
-- public: las tablas seguirían protegidas por RLS, pero las vistas no (por v_conteos se podrían
-- cambiar los conteos).
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- Usuario de la petición, leído del token como lo hace Supabase (claim «sub»). Portátil: otro
-- backend solo tiene que fijar request.jwt.claims con set_config.
create schema if not exists app;
create or replace function app.usuario() returns uuid
language sql stable as $$
  select nullif(coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid
$$;

create or replace function app.municipios_del_usuario() returns setof text
language sql stable security definer set search_path = public as $$
  select municipio_id from usuario_rol where usuario = app.usuario()
$$;

grant usage on schema public, app to anon, authenticated;
grant execute on function app.usuario(), app.municipios_del_usuario() to anon, authenticated;

-- Todas las tablas con RLS: sin política, nadie ve nada.
alter table municipio enable row level security;
alter table playa enable row level security;
alter table unidad enable row level security;
alter table capacidad enable row level security;
alter table cuestionario_version enable row level security;
alter table campana enable row level security;
alter table canal enable row level security;
alter table respuesta enable row level security;
alter table categoria enable row level security;
alter table conflicto enable row level security;
alter table reporte enable row level security;
alter table actuacion enable row level security;
alter table conteo enable row level security;
alter table usuario_rol enable row level security;

-- Datos de referencia (no personales): lectura pública.
grant select on municipio, playa, unidad, capacidad, cuestionario_version, campana, canal, categoria to anon, authenticated;
create policy lectura_publica on municipio for select using (true);
create policy lectura_publica on playa for select using (true);
create policy lectura_publica on unidad for select using (true);
create policy lectura_publica on capacidad for select using (true);
create policy lectura_publica on cuestionario_version for select using (true);
create policy lectura_publica on campana for select using (true);
create policy lectura_publica on canal for select using (true);
create policy lectura_publica on categoria for select using (true);

-- Respuestas: el público solo puede INSERTAR, y solo en una campaña activa, con un canal de esa playa.
grant insert on respuesta to anon, authenticated;
create policy publico_responde on respuesta for insert to anon, authenticated with check (
  exists (select 1 from campana c where c.id = campana_id and c.activa and dia >= c.inicio and (c.fin is null or dia <= c.fin))
  and (canal_codigo is null or exists (
    select 1 from canal k join campana c on c.playa_id = k.playa_id where k.codigo = canal_codigo and c.id = campana_id))
);
grant select on respuesta to authenticated;
create policy tecnico_lee on respuesta for select to authenticated using (
  exists (select 1 from campana c join playa p on p.id = c.playa_id where c.id = campana_id and p.municipio_id in (select app.municipios_del_usuario()))
);

-- Reportes: el público inserta como 'nuevo', sin conflicto asignado; el técnico los modera.
grant insert on reporte to anon, authenticated;
create policy publico_reporta on reporte for insert to anon, authenticated with check (estado = 'nuevo' and conflicto_id is null);
grant select, update on reporte to authenticated;
create policy tecnico_modera on reporte for all to authenticated
  using (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())))
  with check (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())));

-- Conflictos, actuaciones y conteos: gestión del técnico de su municipio (el público, por vistas).
grant select, insert, update on conflicto, actuacion, conteo to authenticated;
create policy tecnico_gestiona on conflicto for all to authenticated
  using (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())))
  with check (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())));
create policy tecnico_gestiona on actuacion for all to authenticated
  using (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())))
  with check (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())));
create policy tecnico_gestiona on conteo for all to authenticated
  using (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())))
  with check (exists (select 1 from playa p where p.id = playa_id and p.municipio_id in (select app.municipios_del_usuario())));

-- Cada persona ve sus propios roles.
grant select on usuario_rol to authenticated;
create policy ver_mis_roles on usuario_rol for select to authenticated using (usuario = app.usuario());
