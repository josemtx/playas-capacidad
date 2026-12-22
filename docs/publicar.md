# Publicar la web (GitHub Pages)

> **Desde el 2/12/2026, la web está en `https://josemtx.github.io/playas-capacidad/`** (repositorio público `josemtx/playas-capacidad`, nombre neutro porque «GeoLab» es provisional). La web antigua, `josemtx.github.io/geolab-confital/`, sigue donde estaba. Ningún cambio en GitHub sin el visto bueno de Jose.

## Qué hace la publicación, hoy

`.github/workflows/desplegar.yml` (ADR-015), **cada vez que cambia `main`** y también a mano (*Actions → Desplegar → Run workflow*):

1. Pasa los tests y valida la configuración de las playas.
2. Compila la web y la despliega en GitHub Pages.

Publica **lo que está en el repositorio**, `datos/` incluido. **La exportación diaria desde la base está apagada** (decisión de Jose, 2/12/2026).

**Solo el panel de gestión está conectado a la base** (decisión de Jose, 3/12/2026). GitHub tiene dos secretos, `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICA` (la pública, `sb_publishable_…`), subidos desde `.env` con `grep -E '^SUPABASE_(URL|CLAVE_PUBLICA)=' .env | gh secret set -f - -R josemtx/playas-capacidad`. El paso de compilar lleva además `SUPABASE_SOLO_PANEL: "1"`: con eso, la encuesta y el aviso de problemas publicados se generan sin la dirección de la base, dicen que el envío no está configurado y no mandan nada. Ninguno está enlazado desde la web hasta validar el texto legal (B-04). Para conectarlos, quitar esa línea de `desplegar.yml`. La figura del artículo del Confital sigue la misma regla: se descarga con las respuestas del estudio, sin consultar la base (ADR-025 dice qué falta para que se actualice sola). La encuesta presencial que se abre desde el panel tampoco envía, por lo mismo. En local (con `.env`), todo sigue conectado como siempre.

El proyecto gratuito de Supabase se pausa tras una semana sin uso. Para evitarlo, `.github/workflows/mantener-base.yml` lee la lista de playas cuatro veces al día (solo lectura, con la clave pública; Jose, 10/12/2026). Si la base no responde, falla y GitHub avisa por correo: hay que reactivarla desde el panel de Supabase (*Restore project*). GitHub apaga los trabajos programados tras 60 días sin actividad en el repositorio: se vuelven a encender en *Actions → Mantener la base despierta → Enable workflow*.

Para actualizar las cifras publicadas a mano: `npm run datos:nube` en local, revisar el cambio (`npx vitest run tests/publicado.test.ts`), guardarlo en git y subirlo.

## Volver a encender la exportación diaria (cuando Jose lo decida)

1. **Secretos:** ya están (ver arriba). **La contraseña de la base y la clave secreta no se ponen en GitHub ni en ningún sitio.**
2. **Recuperar el trabajo `datos`** de `desplegar.yml` desde el historial de git (commit «Publicar…» del 2/12/2026 y anteriores): exporta con la clave pública tras comprobar que con ella no se lee nada privado, revisa lo exportado con `tests/publicado.test.ts`, guarda en git lo que cambie («Datos: exportación del AAAA-MM-DD») y despliega. Volver a poner el `schedule` (`cron: "17 5 * * *"`) y que `construir` espere a `datos`.
3. De mantener activo el proyecto gratuito de Supabase ya se encarga `mantener-base.yml`.

## Cómo se hizo la primera vez (2/12/2026)

1. Revisión del historial antes de subir: sin claves reales, sin la dirección de la base, sin datos personales ni correos (solo los de prueba `@ejemplo.org`); construcción y tests en una copia limpia sin `.env`.
2. `gh repo create josemtx/playas-capacidad --public --source . --push`.
3. Pages con *Source: GitHub Actions* (`gh api -X POST repos/josemtx/playas-capacidad/pages -f build_type=workflow`).
4. El primer `push` lanza `Desplegar`; se comprueba que acaba en verde y que la dirección responde.

## Avisos

- **CI:** el flujo `CI` (tests, build, navegador y Lighthouse) se ejecuta en cada cambio; si falla, no impide publicar, pero hay que mirarlo. `Informe mensual` se ejecuta el día 1 de cada mes y valida el PDF con veraPDF en GitHub.
- **Flujos programados:** GitHub los desactiva en un repositorio público tras 60 días sin actividad y avisa por correo; se reactivan con un botón.
- **Playas de demostración:** sus datos simulados están en `datos/` y se publican con su etiqueta (ADR-024). Nunca se cargan en la base.
- **Uso comercial:** las condiciones de GitHub Pages no permiten un servicio comercial; cuando lo sea, hay que cambiar de alojamiento (ADR-005).
- **Dirección propia:** con un dominio, se configura en *Settings → Pages → Custom domain*; los carteles con QR deben generarse con esa dirección definitiva.
