# Dar de alta una playa (parte de software)

> La parte de campo (zonificación, superficies, factores, conteos y encuestas) está en el protocolo de campo, pendiente de las horas reales de Adrián.

1. Copiar `config/playas/ejemplo/` a `config/playas/<id>/`. El `<id>` va en minúsculas, sin espacios (p. ej. `canteras`).
2. **`playa.json`:** nombre, municipio, isla, centro `[lon, lat]`, tipo, espacio protegido (si lo hay), idiomas y módulos (`surf`, `bano_no_recomendado`, `espacio_protegido`…). Las zonas compuestas suman varios usos (p. ej. el área de reposo del Confital: C.1 + C.2).
3. **`unidades.geojson`:** la zonificación en WGS84 (EPSG:4326). Cada polígono lleva `codigo` y `nombre`, exportados desde QGIS.
4. **`capacidad.json`:** cada unidad con sus usos y CCF, CCR, CCE y capacidad de manejo (de 0 a 1). Si se conoce el cálculo (superficie, espacio por persona y factores), se añade en `calculo` y el validador comprueba que las cifras cuadran.
5. **`taxonomia.json`:** las categorías de conflictos (copiar las del Confital y añadir las propias). Las categorías sensibles llevan `"sensible": true`.
6. `npm run playa:validar <id>`. Los **errores** hay que corregirlos; los **avisos** hay que revisarlos con la fuente (por ejemplo, una CCE que no cuadra con CCR × capacidad de manejo).
7. **La web de la playa** se genera sola: `npm run build` (o `npm run dev`) crea `playas/<id>/` (su ficha) y `playas/<id>/datos/` (su panel de datos) a partir de esta carpeta. La ficha muestra las zonas y su capacidad en el mapa 3D (un paso por unidad, con su nota o sus usos) y, solo si hay datos publicados, los conteos (con `conteos` y `zonasCompuestas` en `playa.json`), las cifras de la última encuesta y los conflictos. No hay que tocar `src/` ni `vite.config.ts`. En el pie salen `pie.equipo` y `pie.fuentes` de `playa.json` (si faltan, los participantes del informe).
8. **Historia propia** (opcional; el Confital sirve de modelo). Si la carpeta tiene `historia.html`, la página de la playa es su historia en lugar de la ficha:
   - **`historia.html`:** el texto de las secciones de la página (copiar el del Confital y cambiarlo). La cabecera, el menú y el pie son comunes. `{{raiz}}` lleva a la carpeta pública (`img/…`) y `{{config}}`, a la carpeta de la playa (sus imágenes);
   - **`historia.json`:** título, descripción, resumen para compartir y menú de la página (`pagina`); encuadre del vuelo de la portada, el uso que se explica en el embudo, el orden y los textos de las unidades (del mar a la ladera) y la zona que se destaca en el mapa de procedencia;
   - **`public/img/<id>/portada.webp`:** la imagen fija de la portada en el móvil;
   - **`geo/`:** capas de procedencia (barrios, municipios, zona destacada y líneas de flujo), cada rasgo **solo con `nombre`** y su geometría: nunca recuentos;
   - **`propuesta.json`** e **`img/`:** si hay una propuesta de actuación con su ruta y sus carteles.
9. `npm run datos:exportar` cuando haya datos en la base.
