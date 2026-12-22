# Dar de alta una playa (parte de software)

> La parte de campo (zonificación, superficies, factores, conteos y encuestas) está en el protocolo de campo, pendiente de las horas reales de Adrián.

1. Copiar `config/playas/ejemplo/` a `config/playas/<id>/`. El `<id>` va en minúsculas, sin espacios (p. ej. `canteras`).
2. **`playa.json`:** nombre, municipio, isla, centro `[lon, lat]`, tipo, espacio protegido (si lo hay), idiomas y módulos (`surf`, `bano_no_recomendado`, `espacio_protegido`…). Las zonas compuestas suman varios usos (p. ej. el área de reposo del Confital: C.1 + C.2).
3. **`unidades.geojson`:** la zonificación en WGS84 (EPSG:4326). Cada polígono lleva `codigo` y `nombre`, exportados desde QGIS.
4. **`capacidad.json`:** cada unidad con sus usos y CCF, CCR, CCE y capacidad de manejo (de 0 a 1). Si se conoce el cálculo (superficie, espacio por persona y factores), se añade en `calculo` y el validador comprueba que las cifras cuadran.
5. **`taxonomia.json`:** las categorías de conflictos (copiar las del Confital y añadir las propias). Las categorías sensibles llevan `"sensible": true`.
6. `npm run playa:validar <id>`. Los **errores** hay que corregirlos; los **avisos** hay que revisarlos con la fuente (por ejemplo, una CCE que no cuadra con CCR × capacidad de manejo).
7. **La web de la playa** se genera sola (ADR-023): `npm run build` (o `npm run dev`) crea, a partir de esta carpeta:
   - `playas/<id>/`, **su página**: sus cifras (capacidad, conteos y encuesta, solo las que tienen datos), los cuatro apartados (cuánta gente cabe, qué opina quien la visita, qué se puede mejorar, qué proponemos), cómo participar y el enlace a su estudio completo. Sale en la portada, con su chincheta en el mapa si cae dentro (`config/web/web.json`), salvo con `"enPortada": false`;
   - `playas/<id>/estudio/`, **su estudio completo**: su historia (punto 8) o, si no tiene, su ficha: las zonas y su capacidad en el mapa 3D y, solo si hay datos publicados, los conteos (con `conteos` y `zonasCompuestas` en `playa.json`), las cifras de la última encuesta y los conflictos;
   - `playas/<id>/datos/`, su panel de datos.

   No hay que tocar `src/` ni `vite.config.ts`. Los textos de su página van en `pagina` de `playa.json` (todos opcionales; sin ellos salen los genéricos): `estado` (`"estudio"` o `"demostracion"`), `periodo`, `lugar` (barrio o zona), `resumen` (una línea para la portada), `entrada`, `uso` (el uso cuya capacidad se destaca), un texto por apartado en `apartados` y `estudio`. Sus fotos, en `img/pagina/`: `cabecera.webp`, una por apartado (`cabe.webp`, `opina.webp`, `mejorar.webp`, `proponemos.webp`) y `estudio.webp`. En el pie salen el equipo de `config/web/web.json` y `pie.fuentes` de `playa.json`.
8. **Historia propia** (opcional; el Confital sirve de modelo). Si la carpeta tiene `historia.html`, su estudio completo es su historia en lugar de la ficha:
   - **`historia.html`:** el texto de las secciones de la página (copiar el del Confital y cambiarlo). La cabecera, el menú y el pie son comunes. `{{raiz}}` lleva a la carpeta pública (`img/…`) y `{{config}}`, a la carpeta de la playa (sus imágenes);
   - **`historia.json`:** título, descripción, resumen para compartir y la sección de la historia a la que lleva cada apartado de su página (`pagina.apartados`: `cabe`, `mejorar`, `proponemos`); encuadre del vuelo de la portada, el uso que se explica en el embudo, el orden y los textos de las unidades (del mar a la ladera) y la zona que se destaca en el mapa de procedencia;
   - **`public/img/<id>/portada.webp`:** la imagen fija de la portada en el móvil;
   - **`geo/`:** capas de procedencia (barrios, municipios, zona destacada y líneas de flujo), cada rasgo **solo con `nombre`** y su geometría: nunca recuentos;
   - **`propuesta.json`** e **`img/`:** si hay una propuesta de actuación con su ruta y sus carteles.
   - **`articulo.json`:** solo si un artículo científico enlaza a la web: nombres y colores de las unidades en su figura y el mapa de situación; con sus respuestas en `datos/articulo/<id>.json` (ADR-025; ejemplo, el del Confital).
9. **Encuesta** (ver también `docs/nube.md`):
   - en `playa.json`, un `prefijo` de 2 a 4 letras para los códigos de sus carteles (p. ej. `"CF"`) y los `modulos` que añaden preguntas (`bano_no_recomendado`, `acceso_rodado_cerrado`);
   - si su isla aún no tiene lista de lugares, crear `config/lugares/<isla>.json` con sus municipios y los barrios del municipio de la playa (lo que no esté en la lista se elige como «Otro»);
   - `npm run campana:nueva <id> <campaña> <inicio AAAA-MM-DD>` crea `campanas/<campaña>.json` con un cartel por zona, un canal para quien encuesta y otro para el enlace web; se revisa a mano;
   - `npm run campana:sql <id> <campaña> campana.sql` escribe el SQL que la crea en la base (se pega en el editor SQL);
   - `npm run campana:carteles <id> <campaña> https://<web>/` genera los carteles con QR en PDF;
   - `npm run build` crea `playas/<id>/encuesta/`.
10. **Reporte de conflictos** (ADR-020): en `playa.json`, `"reportes": { "abierto": true }` crea `playas/<id>/reportar/` (con `topeDiario` y `avisos: { "nombre", "url" }` si hace falta). No abrirlo al público antes de validar el texto legal (B-04).
11. `npm run datos:nube` (o `npm run datos:exportar`, con la base local) cuando haya respuestas.

**Playa de demostración** (ADR-024; Las Alcaravaneras sirve de modelo): con `"pagina": { "estado": "demostracion" }` en `playa.json` y un `simulacion.json` (campaña, número de respuestas, reparto por zonas, ajustes, conteos y avisos), `npm run demo:simular -- <id>` genera sus datos simulados en una base local y los deja en `datos/`. Todas sus páginas dicen que es una demostración. Nunca se cargan en la nube.
