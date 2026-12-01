-- Mapa público v2 (ADR-022): un conflicto validado sin sitio exacto (el aviso solo dijo la zona)
-- se publica con la zona entera y la marca «aproximado»; los que tienen punto, con su punto.
-- Lo demás (estado, avisos que lo respaldan, fechas de apertura y resolución) ya estaba en la vista.
create or replace view v_conflictos_publicos as
select k.id, k.playa_id, k.categoria, cat.nombre as categoria_nombre, k.titulo, k.descripcion,
       k.unidad_codigo, k.geom, k.estado, k.abierto, k.resuelto, k.fuente,
       (select count(*) from reporte rp where rp.conflicto_id = k.id and rp.estado = 'validado')::integer as reportes,
       extensions.st_asgeojson(coalesce(k.geom, u.geom), 6)::json as geometria,
       k.geom is null as aproximado
from conflicto k
join categoria cat on cat.playa_id = k.playa_id and cat.codigo = k.categoria
left join unidad u on u.playa_id = k.playa_id and u.codigo = k.unidad_codigo
where k.estado in ('validado', 'asignado', 'en_actuacion', 'resuelto', 'reabierto') and not cat.sensible;
