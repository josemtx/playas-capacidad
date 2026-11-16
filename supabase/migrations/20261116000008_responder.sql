-- Una sola puerta para responder (ADR-012). La clave pública va dentro de la página del formulario:
-- cualquiera puede usarla. Hasta ahora el público podía insertar directamente en «respuesta», con
-- cualquier contenido y miles de filas de golpe: con 10 inserciones iguales, un texto inventado
-- habría llegado a v_indicador y a la web. Ahora solo puede llamar a responder(), que guarda una
-- respuesta cada vez y la comprueba contra el cuestionario de su campaña.

-- Cada campaña: tope de respuestas recibidas al día y lugares de procedencia que admite, según la
-- respuesta de la que dependen (p. ej. {"mismo_municipio": ["La Isleta", …]}).
alter table campana
  add column tope_diario integer not null default 300 check (tope_diario > 0),
  add column lugares jsonb not null default '{}'::jsonb check (jsonb_typeof(lugares) = 'object');

-- Identificador de cada envío, creado al azar en el navegador: si el formulario reintenta (cola sin
-- conexión), la respuesta no se guarda dos veces. No identifica a la persona ni al dispositivo.
alter table respuesta add column envio uuid unique;

-- Respuestas recibidas cada día (el día en que llegan, no el de la respuesta), para el tope.
-- Es solo un número: no dice cuándo llegó cada una.
create table recepcion_diaria (
  campana_id text not null references campana (id) on delete cascade,
  dia date not null,
  n integer not null,
  primary key (campana_id, dia)
);
alter table recepcion_diaria enable row level security; -- sin políticas: solo la usa responder()

-- Lugar de procedencia escrito a mano («Otro»): no se publica nunca; lo modera el personal técnico.
create table lugar_propuesto (
  id bigint generated always as identity primary key,
  respuesta_id bigint not null references respuesta (id) on delete cascade,
  texto varchar(60) not null,
  estado text not null default 'nuevo' check (estado in ('nuevo', 'aceptado', 'descartado'))
);
alter table lugar_propuesto enable row level security;
grant select, update on lugar_propuesto to authenticated;
create policy tecnico_modera on lugar_propuesto for all to authenticated
  using (exists (select 1 from respuesta r join campana c on c.id = r.campana_id join playa p on p.id = c.playa_id
                 where r.id = respuesta_id and p.municipio_id in (select app.municipios_del_usuario())))
  with check (exists (select 1 from respuesta r join campana c on c.id = r.campana_id join playa p on p.id = c.playa_id
                      where r.id = respuesta_id and p.municipio_id in (select app.municipios_del_usuario())));

-- Rechazo con un código que el formulario entiende (la API responde 400 con ese mensaje).
create function app.rechazar(codigo text, detalle text default null) returns void
language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = codigo, detail = coalesce(detalle, '');
end $$;

-- Guarda una respuesta. Códigos de rechazo: campana_cerrada, dia_no_valido, canal_no_valido,
-- zona_no_valida, respuesta_no_valida (con la pregunta en el detalle) y tope_diario (HTTP 429:
-- el formulario la guarda y lo reintenta otro día).
create function responder(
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

revoke execute on function app.rechazar(text, text) from public;
revoke execute on function responder(text, text, text, date, text, text, jsonb, uuid, text) from public;
grant execute on function responder(text, text, text, date, text, text, jsonb, uuid, text) to anon, authenticated;

-- El público ya no escribe en la tabla: solo por responder().
revoke insert on respuesta from anon, authenticated;
drop policy publico_responde on respuesta;

-- Reportes de conflictos: la entrada pública se cierra hasta que exista el reporte ciudadano (B-17).
-- Aceptaba texto libre, una geometría en cualquier sitio y la ruta de una foto, sin ninguna comprobación.
revoke insert on reporte from anon, authenticated;
drop policy publico_reporta on reporte;
