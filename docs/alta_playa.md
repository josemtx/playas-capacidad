# Dar de alta una playa (parte de software)

> La parte de campo (zonificación, superficies, factores, conteos y encuestas) está en el protocolo de campo, pendiente de las horas reales de Adrián.

1. Copiar `config/playas/ejemplo/` a `config/playas/<id>/`. El `<id>` va en minúsculas, sin espacios (p. ej. `canteras`).
2. **`playa.json`:** nombre, municipio, isla, centro `[lon, lat]`, tipo, espacio protegido (si lo hay), idiomas y módulos (`surf`, `bano_no_recomendado`, `espacio_protegido`…). Las zonas compuestas suman varios usos (p. ej. el área de reposo del Confital: C.1 + C.2).
3. **`unidades.geojson`:** la zonificación en WGS84 (EPSG:4326). Cada polígono lleva `codigo` y `nombre`, exportados desde QGIS.
4. **`capacidad.json`:** cada unidad con sus usos y CCF, CCR, CCE y capacidad de manejo (de 0 a 1). Si se conoce el cálculo (superficie, espacio por persona y factores), se añade en `calculo` y el validador comprueba que las cifras cuadran.
5. **`taxonomia.json`:** las categorías de conflictos (copiar las del Confital y añadir las propias). Las categorías sensibles llevan `"sensible": true`.
6. `npm run playa:validar <id>`. Los **errores** hay que corregirlos; los **avisos** hay que revisarlos con la fuente (por ejemplo, una CCE que no cuadra con CCR × capacidad de manejo).
