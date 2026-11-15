-- Citas: frases de reportes que el personal técnico decide publicar junto a un conflicto
-- (protocolo de anonimización §2: sin nombres ni detalles que identifiquen, sin fecha, sin sexo
-- ni edad). Un reporte validado NO se publica por estar validado: hace falta marcarlo como cita.
alter table reporte add column cita_publica boolean not null default false;

-- El público no puede proponerse a sí mismo como cita.
drop policy publico_reporta on reporte;
create policy publico_reporta on reporte for insert to anon, authenticated
  with check (estado = 'nuevo' and conflicto_id is null and not cita_publica);

-- Solo citas de conflictos visibles (las de categorías sensibles no salen nunca).
create view v_citas_publicas as
select rp.conflicto_id, rp.texto
from reporte rp
join v_conflictos_publicos k on k.id = rp.conflicto_id
where rp.estado = 'validado' and rp.cita_publica and rp.texto is not null;

grant select on v_citas_publicas to anon, authenticated;
