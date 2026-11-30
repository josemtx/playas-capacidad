-- El canal de quien encuesta es secreto (ADR-017): con su código se responde en modo presencial.
-- La tabla de canales la puede leer cualquiera; desde ahora, sin los canales presenciales.
-- responder() los sigue viendo (se ejecuta con los permisos de su dueño).
drop policy lectura_publica on canal;
create policy lectura_publica on canal for select using (tipo <> 'presencial');
