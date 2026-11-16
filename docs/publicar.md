# Publicar la web (GitHub Pages)

> **Todavía no se ha hecho nunca.** El repositorio no tiene remoto y los flujos de `.github/workflows/` no se han ejecutado. Esto es lo que hay que hacer cuando exista la organización de GitHub. Nada de esto se hace sin el visto bueno de Jose.

## Qué hace la publicación automática

`.github/workflows/desplegar.yml` (ADR-015), cada día a las 05:17 UTC y también a mano:

1. **Exporta** de la base en la nube los recuentos públicos, con la clave pública (`npm run datos:nube`). Antes comprueba que con esa clave no se pueden leer respuestas, reportes, conflictos sin publicar ni roles; si se pudiera, se para.
2. **Revisa lo exportado** (`tests/publicado.test.ts`): ningún grupo con menos de 10 respuestas, solo preguntas y respuestas del cuestionario, lugares de las listas, cruces de los que publica la web. Si algo falla, no se publica.
3. **Guarda en git** los archivos de `datos/` que hayan cambiado, con un commit «Datos: exportación del AAAA-MM-DD». Así cada cifra publicada queda en el historial.
4. **Compila y despliega** la web en GitHub Pages.

Al cambiar `main` (un cambio de código o de configuración) se despliega sin exportar.

De paso, la consulta diaria mantiene activo el proyecto gratuito de Supabase, que se pausa tras una semana sin uso.

## Pasos, la primera vez

1. **Crear el repositorio** en la organización (vacío, sin README) y subir este:
   ```
   git remote add origin https://github.com/<organización>/<repositorio>.git
   git push -u origin main
   ```
   Antes de subir: `git log` no debe tener nada que no se quiera publicar (este repositorio nació limpio: sin datos personales ni claves).
2. **Secretos** (*Settings → Secrets and variables → Actions → New repository secret*):
   - `SUPABASE_URL`: la dirección del proyecto (`https://<referencia>.supabase.co`);
   - `SUPABASE_CLAVE_PUBLICA`: la clave pública (`sb_publishable_…`).
   
   No son secretos de verdad (van dentro de la página del formulario), pero así no quedan escritos en el repositorio y se cambian sin tocar el código. **La contraseña de la base y la clave secreta no se ponen aquí ni en ningún sitio.**
3. **Pages:** *Settings → Pages → Build and deployment → Source: GitHub Actions*.
4. **Permiso de escritura del flujo:** *Settings → Actions → General → Workflow permissions* puede quedarse en «Read repository contents»: el flujo pide el permiso de escritura solo en el trabajo que guarda los datos.
5. **Primera ejecución, a mano:** *Actions → Desplegar → Run workflow*. Revisar que los tres trabajos (datos, construir y publicar) acaban en verde y abrir la dirección que da el último.
6. **CI:** el flujo `CI` (tests, build, navegador y Lighthouse) se ejecuta solo en cada cambio. `Informe mensual` valida el PDF con veraPDF por primera vez: mirar su resultado.

## Avisos

- **Protección de `main`:** si se exige que todo cambio entre por *pull request*, el commit automático de los datos será rechazado. O se permite a `github-actions[bot]` saltarse esa regla, o se deja `main` sin esa regla mientras el equipo sea de dos o tres personas.
- **Flujos programados:** GitHub los desactiva en un repositorio público tras 60 días sin actividad y avisa por correo; se reactivan con un botón.
- **El formulario** se compila con el resto de la web, pero no está enlazado ni indexado, y solo acepta respuestas si hay una campaña abierta en la base. **No abrir una campaña al público hasta validar el texto legal (B-04).**
- **Uso comercial:** las condiciones de GitHub Pages no permiten un servicio comercial; cuando lo sea, hay que cambiar de alojamiento (ADR-005).
- **Dirección propia:** con un dominio, se configura en *Settings → Pages → Custom domain*; los carteles con QR deben generarse con esa dirección definitiva.
