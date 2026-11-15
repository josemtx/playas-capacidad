-- Esquema multiplaya (auditoría §5 de 03_ARQUITECTURA_OBJETIVO, ADR-002).
-- SQL estándar de PostgreSQL + PostGIS: se puede llevar a cualquier proveedor (Supabase en la UE,
-- OVHcloud, Arsys…) con un volcado. Nada de funciones exclusivas de un proveedor en la lógica.
-- Regla: ninguna tabla guarda nombres, correos, IP ni la hora exacta de una respuesta.

-- PostGIS, en su propio esquema, como recomienda Supabase: así sus tablas internas no quedan en
-- public, que es lo que publica la API. Su tipo se escribe con el esquema delante para no depender
-- de la ruta de búsqueda de cada proveedor.
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

create table municipio (
  id text primary key check (id ~ '^[a-z0-9_-]+$'),
  nombre text not null,
  isla text not null
);

create table playa (
  id text primary key check (id ~ '^[a-z0-9_-]+$'),
  municipio_id text not null references municipio (id),
  nombre text not null,
  centro extensions.geometry(Point, 4326) not null,
  config jsonb not null default '{}'::jsonb -- playa.json validado (idiomas, módulos, zonas compuestas…)
);

create table unidad (
  playa_id text not null references playa (id) on delete cascade,
  codigo text not null,
  nombre text not null,
  geom extensions.geometry(MultiPolygon, 4326) not null,
  primary key (playa_id, codigo)
);

create table capacidad (
  playa_id text not null,
  uso_id text not null,
  unidad_codigo text not null,
  nombre text not null,
  ccf integer not null,
  ccr integer not null,
  cce integer not null,
  capacidad_manejo numeric(4, 3) not null check (capacidad_manejo > 0 and capacidad_manejo <= 1),
  calculo jsonb, -- superficie, espacio por persona y factores, si se conocen
  primary key (playa_id, uso_id),
  foreign key (playa_id, unidad_codigo) references unidad (playa_id, codigo) on delete cascade,
  check (ccf >= ccr and ccr >= cce and cce >= 0)
);

-- Cuestionario versionado: las preguntas troncales tienen un id estable; cambiar una escala
-- sube la versión mayor y rompe la comparabilidad (05_METODOLOGIA §3).
create table cuestionario_version (
  id text primary key, -- p. ej. 'troncal-1.0'
  preguntas jsonb not null check (jsonb_typeof(preguntas) = 'array'),
  publicada date not null
);

create table campana (
  id text primary key,
  playa_id text not null references playa (id) on delete cascade,
  version_id text not null references cuestionario_version (id),
  nombre text not null,
  inicio date not null,
  fin date,
  modo text not null check (modo in ('presencial', 'en_linea', 'mixto')),
  activa boolean not null default false,
  check (fin is null or fin >= inicio)
);

-- Canal: el código de cada cartel o QR (p. ej. 'CF-A03-v2'); dice de dónde llega cada respuesta.
create table canal (
  codigo text primary key check (codigo ~ '^[A-Za-z0-9-]+$'),
  playa_id text not null references playa (id) on delete cascade,
  tipo text not null check (tipo in ('cartel', 'web', 'presencial', 'otro')),
  unidad_codigo text,
  descripcion text,
  foreign key (playa_id, unidad_codigo) references unidad (playa_id, codigo)
);

create table respuesta (
  id bigint generated always as identity primary key,
  campana_id text not null references campana (id) on delete cascade,
  canal_codigo text references canal (codigo),
  unidad_codigo text, -- la zona que elige quien responde (puede faltar)
  dia date not null, -- el día, nunca la hora exacta
  franja text not null check (franja in ('manana', 'mediodia', 'tarde')),
  modo text not null check (modo in ('presencial', 'en_linea')),
  respuestas jsonb not null check (jsonb_typeof(respuestas) = 'object')
);
create index respuesta_campana_dia on respuesta (campana_id, dia);

create table categoria (
  playa_id text not null references playa (id) on delete cascade,
  codigo text not null,
  nombre text not null,
  responsable text not null,
  sensible boolean not null default false, -- solo se publican agregadas por zona, sin punto ni foto
  primary key (playa_id, codigo)
);

create table conflicto (
  id bigint generated always as identity primary key,
  playa_id text not null references playa (id) on delete cascade,
  categoria text not null,
  titulo text not null,
  descripcion text,
  unidad_codigo text,
  geom extensions.geometry(Geometry, 4326),
  estado text not null default 'nuevo' check (estado in ('nuevo', 'validado', 'asignado', 'en_actuacion', 'resuelto', 'reabierto', 'descartado')),
  responsable text,
  abierto date not null,
  resuelto date,
  fuente text not null default 'reporte', -- 'estudio' para la línea de base del TFM
  foreign key (playa_id, categoria) references categoria (playa_id, codigo)
);

-- Reporte ciudadano: entra como 'nuevo' y no se ve hasta que lo valida un técnico.
create table reporte (
  id bigint generated always as identity primary key,
  playa_id text not null references playa (id) on delete cascade,
  categoria text not null,
  unidad_codigo text,
  geom extensions.geometry(Geometry, 4326), -- la ubicación del problema, nunca la de quien reporta
  texto varchar(280),
  foto text, -- ruta de la foto ya limpia (sin EXIF), en el almacenamiento
  canal_codigo text references canal (codigo),
  dia date not null,
  estado text not null default 'nuevo' check (estado in ('nuevo', 'validado', 'descartado')),
  conflicto_id bigint references conflicto (id),
  foreign key (playa_id, categoria) references categoria (playa_id, codigo)
);

create table actuacion (
  id bigint generated always as identity primary key,
  playa_id text not null references playa (id) on delete cascade,
  conflicto_id bigint references conflicto (id),
  indicador text, -- p. ej. 'servicio.socorrismo' si la actuación busca mover un indicador
  tipo text not null,
  descripcion text not null,
  fecha date not null,
  coste numeric(12, 2),
  geom extensions.geometry(Geometry, 4326),
  check (conflicto_id is not null or indicador is not null)
);

-- Conteos de afluencia en formato largo: sirve para conteos manuales por periodo o para sensores.
create table conteo (
  id bigint generated always as identity primary key,
  playa_id text not null references playa (id) on delete cascade,
  fecha date, -- si se conoce el día exacto
  periodo text, -- p. ej. 'Diciembre/Enero' en los conteos del estudio
  tipo_dia text check (tipo_dia in ('valle', 'pico')),
  franja text not null, -- p. ej. '10:30–11:30'
  zona text not null, -- 'acceso', o un uso o zona compuesta ('area_reposo', 'surf'…)
  medida text not null check (medida in ('entradas', 'salidas', 'presentes')),
  valor integer check (valor >= 0),
  fuente text not null, -- 'manual', 'sensor:…'
  check (fecha is not null or periodo is not null)
);

create table usuario_rol (
  usuario uuid not null,
  municipio_id text not null references municipio (id) on delete cascade,
  rol text not null check (rol in ('superadmin', 'municipio', 'tecnico')),
  primary key (usuario, municipio_id)
);
