# Textos propuestos (pendientes de tu OK)

Cambios de texto visible que salen del rediseño. Ninguno está aplicado: la web sigue diciendo lo de la columna «Texto actual» hasta que digas cuáles sí. El número entre corchetes es el de la auditoría (`AUDITORIA.md`).

**Fuera de esta lista, por decisión tuya:** los textos del punto C2 se quedan como están («Participa», «Los resultados se publican solos», «Son unos 3 minutos», la banda «¿Has estado en…?» y «Informe del último mes»).

## Fase 1 — Fallos

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 1 | Panel de gestión cuando falta la configuración [B2] (`src/paginas/gestion/main.ts:33`) | «El panel no está configurado: falta la dirección de la base (SUPABASE_URL y SUPABASE_CLAVE_PUBLICA al compilar).» | «El panel no está disponible ahora mismo.» (el detalle técnico, solo en la consola del navegador) | Si alguna vez pasa, lo lee un técnico del Ayuntamiento, no quien programa la web. |
| 2 | Mapas de la historia cuando GRAFCAN no responde [M11] (`src/web/mapa-gl.ts`, `vigilarOrto`) | *(ninguno: el mapa muestra la foto fija de respaldo sin decir nada)* | Un aviso pequeño sobre el mapa: «Foto aérea de respaldo: el servicio de GRAFCAN no responde ahora mismo.» | Explica por qué la foto se ve más borrosa de lo normal. |
