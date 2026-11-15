# Decisiones de arquitectura

Resumen de las decisiones de la auditoría de noviembre de 2026. Las tres primeras las aprobó Jose el 14/11/2026.

| ADR | Decisión | Por qué |
|---|---|---|
| 001 | **Repositorio nuevo y limpio** (este), en lugar de evolucionar el del piloto | El historial del piloto contiene microdatos y PDF de prueba, el código tiene el Confital dentro y no había tests |
| 002 | **PostgreSQL con PostGIS en la UE** (Supabase en Fráncfort o París; plan gratuito en el piloto), con **SQL estándar** | Modelo para varias playas, acceso por roles y geometrías. El SQL estándar permite migrar a un proveedor con ENS (OVHcloud, Arsys) si un cliente lo exige |
| 003 | **Formulario propio** en lugar de Google Forms | Datos en la UE, pregunta de zona (lista o mapa), sin conexión, accesible, código de canal por QR |
| 004 | **Nada de microdatos en el navegador** | La web pública solo lee agregados con n ≥ 10 |
| 005 | **Alojamiento por fases**: GitHub Pages mientras el piloto no sea comercial; después, un alojamiento con uso comercial y región UE | Las condiciones de GitHub Pages no permiten un SaaS comercial |
| 006 | **La playa se describe con configuración** (`config/playas/<id>/`) | Dar de alta una playa no requiere programar: el cuello de botella debe ser el trabajo de campo |
| 007 | **Informes desde agregados versionados**, con n, intervalo, comparativa y anexo metodológico; PDF accesible y fuera del repositorio | Comparables, trazables y válidos para una auditoría de calidad |

**Coste de infraestructura en el piloto: 0 €.** Sin servicios de pago hasta que haya financiación o cliente.

## ADR-008 · La web pública incluye los agregados al compilar (B-15, 15/11/2026)

**Decisión.** La web no consulta la base de datos desde el navegador: al compilar, `npm run datos:exportar` lee las vistas públicas **como el público** (rol `anon`) y escribe un JSON por campaña en `datos/agregados/`, que se versiona y la web incluye en su paquete. Aprobado por Jose («Agregados al compilar»).

**Por qué.** Cero peticiones de datos en el navegador (ni claves ni base expuesta), la web funciona sin conexión a la base, cada cifra publicada queda en el historial de git (trazable, como pide ADR-007) y GitHub Pages basta (ADR-005). Como la exportación usa el rol `anon`, el archivo no puede contener nada que no sea público.

**Consecuencias.**
- Las cifras cambian cuando se vuelve a exportar y publicar, no en directo. Con la encuesta en marcha, una exportación diaria o semanal programada basta.
- Las preguntas de contexto (zona, franja y modo) son columnas de `respuesta`; la migración 0005 las expone como `contexto.zona`, `contexto.franja` y `contexto.modo` en `v_indicador` y en el cruce (que además admite limitarse a una zona).
- La base local (PGlite con la migración del estudio, que necesita los datos del piloto fuera del repositorio) se exporta con `npm run datos:exportar`; la de la nube, con `npm run datos:nube` (ADR-011).
- Detalle de percepción publicado: por zona y por zona × franja cuando hay al menos 10 respuestas (Jose: «Zona, y franja si llega»). El detalle por día del piloto no llega a ese mínimo y no se publica.

## ADR-009 · Cuestionario versionado en la configuración; en la base, el código de cada opción (15/11/2026)

**Decisión.** Cada versión del cuestionario es un archivo de `config/cuestionarios/` con sus preguntas (id estable, tipo, modos, si es obligatoria, color) y sus opciones (código estable, texto en español y en inglés, nombre corto, icono y color), y los indicadores del informe. En la base se guarda el **código** de la opción (`muy_amplio`), no su texto. El primer cuestionario es el del estudio (`estudio-tfm-2025`, con sus categorías literales); `troncal-1.0` es el borrador para las campañas nuevas, con los mismos ids, códigos e indicadores (un test lo comprueba) y plantillas (`{playa}`, `{isla}`, `{municipio}`) en lugar de lugares concretos. Aprobado por Jose.

**Por qué.** Corregir o traducir un texto no toca ni los datos ni el código; una respuesta en inglés cuenta igual que en español; y el código del panel y del informe ya no lleva textos de opción ni lugares concretos. Descartado: seguir guardando el texto literal, porque el código necesitaría los textos para encontrar las opciones y cada idioma guardaría una cosa distinta.

**Consecuencias.**
- La migración del estudio convierte cada respuesta en su código (y falla si un texto no es ninguna opción); los agregados se volvieron a exportar con las mismas cifras (305 recuentos comparados uno a uno).
- Cambiar una escala de forma que no se pueda comparar exige una versión nueva (`troncal-2.0`).
- Las frases de interpretación del panel siguen en el código (tarea #22), pero se refieren a las opciones por su código.

## ADR-010 · Páginas de cada playa generadas desde su configuración, en `/playas/<id>/` (15/11/2026)

**Decisión.** Al arrancar Vite (desarrollo y compilación), `scripts/paginas.ts` genera las páginas de cada carpeta de `config/playas/` con las plantillas comunes de `src/paginas/` y se las pasa a Vite: `playas/<id>/` (su historia, si tiene `historia.html`, o su ficha) y `playas/<id>/datos/` (su panel). La carpeta `playas/` no se versiona. Los textos de la configuración entran siempre escapados; el texto de la historia (`historia.html`) lo escribe el equipo y va tal cual. Aprobado por Jose.

**Por qué.** Dar de alta una playa es crear su carpeta de configuración, sin tocar `src/` ni `vite.config.ts`. Las direcciones van bajo `/playas/` para que todo lo generado quede en una sola carpeta y ningún nombre de playa choque con una carpeta del proyecto. Descartado: `/<id>/`, que mezclaba carpetas generadas con el código y exigía una lista de nombres prohibidos. Aún no había nada publicado, así que el cambio de dirección no rompe enlaces ni QR.

**Consecuencias.**
- El texto de la historia del Confital se edita en `config/playas/confital/historia.html`; con `npm run dev` abierto, las páginas se regeneran al guardar.
- La página generada del Confital es idéntica a la que estaba escrita a mano, salvo las rutas (un nivel más) y la imagen de Confi de la cartelería, que antes apuntaba a un archivo inexistente.
- Las playas sin historia propia tienen una **ficha genérica** (#7) con las mismas piezas que la historia (mapa de zonas, conteos, cifras clave y destacados, conflictos). El generador solo incluye las secciones de las que la playa tiene datos públicos, así que el menú nunca lleva a una sección vacía. No hay textos interpretativos fijos: solo cifras con su número de respuestas.

## ADR-011 · La base en la nube se lee por su API, con la clave pública (#3, 15/11/2026)

**Decisión.** `npm run datos:nube` lee de Supabase por su API con la **clave pública**, que equivale al rol `anon`. El exportador es el mismo y solo cambia el lector (base local o API). La dirección y la clave van en `plataforma/.env`, fuera de git. Las migraciones se aplican con la herramienta oficial, en una versión fija (`npx supabase@2.122.0 db push`). Guía: `docs/nube.md`. Aprobado por Jose («Adelante»).

**Por qué.** Si la clave se filtrara, solo daría lo que ya es público; la contraseña de la base daría acceso a todo. No añade dependencias.

**Consecuencias.**
- La API publica todo lo que la clave pública puede leer, no solo lo que pide el exportador. Por eso:
  - el público solo puede pedir los cruces que publica la web (tabla `cruce_publico`, migración 0007); `app.cruce` admitía cualquier par de preguntas limitado a una zona, que permitía grupos muy pequeños;
  - PostGIS va en el esquema `extensions`, fuera de lo que publica la API;
  - la migración 0002 retira los permisos que Supabase pueda conceder por defecto: las vistas no tienen RLS y a través de `v_conteos` se podrían cambiar los conteos.
- Se han cambiado las migraciones 0001 y 0002, que nunca se habían aplicado fuera de las pruebas. Desde que estén en la nube, solo se añaden migraciones nuevas.
- Antes de exportar, el script comprueba que con la clave pública no se pueden leer respuestas, reportes, conflictos sin publicar ni roles. En la nube, eso comprueba los permisos reales del proyecto.
- La API devuelve un máximo de filas por petición (1000): el lector pide por tramos. Un test simula la API sobre la base local, con tramos de 100, y comprueba que sale exactamente lo mismo.
- Las respuestas del TFM no se suben hasta validar el texto legal (B-04): sus agregados siguen saliendo de la base local, y `datos:nube` solo escribe las campañas y playas que tienen datos en la nube.
- Plan gratuito: el proyecto se pausa tras una semana sin actividad y se reactiva desde el panel.
