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

## ADR-012 · El público responde por una sola puerta, que lo comprueba todo (16/11/2026)

**Decisión.** El público ya no escribe en ninguna tabla. Solo puede llamar a la función `responder()` (migración 0008), que guarda **una** respuesta cada vez después de comprobarla contra el cuestionario de su campaña. Aprobado por Jose (decisiones 1 a 7 del 16/11/2026).

**Por qué.** La clave pública va dentro de la página del formulario, así que cualquiera puede usarla. Antes, `respuesta.respuestas` aceptaba cualquier JSON y cualquier número de filas: con 10 inserciones iguales, un texto inventado habría llegado a `v_indicador` y a la web.

**Qué comprueba `responder()`.**
- La campaña está activa y el día cae dentro de ella. El día y la franja los pone el móvil al responder; la base acepta como mucho una semana de retraso (la cola sin conexión) y un día de adelanto (husos horarios). *Descartado:* que los ponga la base al recibir: una respuesta guardada sin cobertura quedaría con el día equivocado.
- El canal, si lo hay, es de esa playa; la zona es una unidad de esa playa.
- Cada respuesta es de una pregunta del cuestionario que vale en ese modo y en esa playa (sus módulos), y su valor es uno de sus códigos, un entero en su rango o un lugar de la lista de la campaña. **No entra texto libre.**
- Están todas las obligatorias.
- «Otro» en el lugar de procedencia: lo que la persona escribe va a `lugar_propuesto`, que solo ve el personal técnico de ese municipio; en los resultados cuenta como «Otro».
- Tope diario por campaña (300 por defecto, `campana.tope_diario`), contado en `recepcion_diaria` por día de llegada: acota los envíos masivos **sin guardar la IP ni la hora**. Por encima, la API responde 429 y el formulario lo reintenta otro día. *Descartado por ahora:* un captcha (mete a un tercero) y limitar por IP (habría que tratarla).
- `envio` (un identificador al azar que crea el navegador para cada respuesta) evita duplicados cuando el formulario reintenta.

**Consecuencias.**
- La campaña vive en la configuración (`config/playas/<id>/campanas/<campaña>.json`) y `npm run campana:sql` escribe el SQL que la crea o la pone al día en la base, con su cuestionario y sus lugares (`config/lugares/`).
- El cuestionario dice además qué preguntas dependen de un módulo de la playa (cierre al baño, cierre a los vehículos), qué rango admite un número y de qué respuesta dependen las listas de lugares.
- La entrada pública de reportes de conflictos queda cerrada hasta que exista el reporte ciudadano (B-17): aceptaba texto libre, una geometría en cualquier sitio y la ruta de una foto.
- El registro de cuentas de Supabase debe estar desactivado. Aunque no lo esté, una cuenta recién creada no es de ningún municipio y no ve nada (hay un test).
- **Riesgo conocido, sin resolver (decisión pendiente):** restando al total los grupos publicados se puede deducir el reparto de un grupo oculto. En el estudio del Confital, el total menos las zonas C, D y F da las respuestas de las 7 personas de las zonas no publicadas, pregunta a pregunta. Afecta a lo ya publicado, no solo a la API. La solución habitual es ocultar también el grupo publicado más pequeño o juntarlo con los ocultos («otras zonas»); cambia lo que se ve en el panel.

## ADR-013 · Formulario propio: una pregunta por pantalla, generado para cada playa (B-13, 16/11/2026)

**Decisión.** Cada playa con una campaña tiene su formulario en `/playas/<id>/encuesta/`, generado como sus otras páginas (ADR-010) desde el cuestionario, la campaña, las zonas y los lugares. Sustituye a Google Forms (ADR-003). Aprobado por Jose (decisiones 6 a 10 del 16/11/2026; «que dé ganas de rellenarla»).

**Cómo es.**
- **Una pregunta por pantalla, que avanza sola al tocar la respuesta.** En el móvil y con una mano no hay que desplazarse. Con el teclado no avanza sola (las flechas cambian la respuesta): se pasa con «Siguiente». Van juntos el lugar con «¿Dónde vives?» y las valoraciones opcionales de los servicios. *Descartado:* seis pasos largos, como estaba al principio: demasiado desplazamiento.
- **Orden:** la zona y cómo se siente, primero; el perfil (edad, sexo, estudios), al final. Lo fija `formulario.pasos` en el cuestionario, no el código.
- **Dos situaciones, según el canal.** Con el QR de un cartel o en una encuesta presencial, la franja y el tipo de día salen del reloj del móvil (cortes en el cuestionario: `reloj`, `desde`, `dias`) y la zona del cartel viene marcada. Desde un enlace se preguntan los días y la hora habituales, como en el formulario de Google.
- **Los datos van dentro de la página** (un bloque JSON que escribe el generador): carga de una vez, sin más peticiones, y sigue funcionando sin conexión. La zona se elige en una lista (el control de verdad) y en un plano esquemático en SVG de unos KB, hecho desde `unidades.geojson`; el mapa 3D pesa 1 MB.
- **Sin conexión:** cada respuesta se guarda en el dispositivo (IndexedDB) y se borra cuando la base confirma que la tiene; se reintenta al volver la red, al volver a la página y cada 30 s. La base rechaza para siempre solo lo que no cumple el cuestionario o llega a una campaña cerrada; lo demás espera. Límite conocido: solo reintenta con la página abierta.
- **Borrador de lo respondido** en el dispositivo (12 horas): recargar no pierde nada; al enviar, se borra.
- **Contra programas:** campo trampa y tiempo mínimo (10 s); se les dan las gracias y no se envía nada. Lo serio lo hace la base (ADR-012).
- **Privacidad:** se envían el día y la franja, nunca la hora; el texto de «Otro lugar» va aparte. La CSP solo deja conectar con la base. La página no se enlaza ni se indexa mientras el texto legal esté pendiente (B-04), y lo dice en un aviso.
- **Accesibilidad:** controles nativos (`fieldset`, `legend`, `radio`, `select`), foco en el encabezado de cada pantalla, errores con `role="alert"`; axe sin incumplimientos en todas las pantallas probadas.

**Consecuencias.**
- La dirección de la base y su clave pública llegan al compilar desde `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICA` (`plataforma/.env` o los secretos de la CI). Sin ellas, el formulario avisa de que no puede enviar.
- Las pruebas en el navegador nunca llegan a la base: todo lo externo se corta y la llamada a `responder()` se intercepta.
- Los registros de acceso de Supabase guardan la IP de cada petición durante un tiempo corto, como cualquier servidor. La base no la guarda. El texto legal debe decirlo (pendiente de B-04); el formulario no afirma que no se trate la IP.

## ADR-014 · Campañas en la configuración y carteles con QR en PDF (#5, 16/11/2026)

**Decisión.** Una campaña es un archivo de la playa (`config/playas/<id>/campanas/<campaña>.json`: fechas, cuestionario, tope diario y canales). De él salen el SQL que la crea en la base (`npm run campana:sql`), lo que el formulario sabe sin conexión (si está abierta y la zona de cada cartel) y los carteles (`npm run campana:carteles`). Aprobado por Jose (decisiones 10 a 12 del 16/11/2026).

**Detalles.**
- **Canales:** un cartel por zona, uno para quien encuesta y uno para el enlace web (`npm run campana:nueva` los crea). Código: `<prefijo de la playa>-<zona>-<número>-v<versión>`, p. ej. `CF-D-01-v1`; único entre todas las playas (lo comprueba `playa:validar`). Si un cartel se cambia de sitio o de diseño, sube la versión y el antiguo sigue valiendo.
- **Carteles:** un A4 por zona, impreso con Chrome (con su sandbox) como PDF etiquetado, igual que el informe. Llevan el QR, el nombre de la zona, la frase en español y en inglés y «No pedimos nombre ni correo». Salen con la marca «BORRADOR · no colocar» salvo que se pida la versión definitiva. Si un cartel no cabe en su página, el comando falla en lugar de imprimir algo roto.
- **QR:** la dirección lleva solo el código del cartel (`…/encuesta/?canal=CF-D-01-v1`): cuanto más corta, menos denso el QR y mejor se lee; la zona la sabe el formulario por el cartel. Nivel de corrección Q (se lee con una cuarta parte dañada) y margen blanco de 4 módulos.
- **Librerías** (versión fija, sin dependencias, solo para el script y los tests; ninguna va a la web): `qrcode-generator` 2.0.4 dibuja el QR y `jsqr` 1.4.0 comprueba en los tests que se lee, también con una mancha en el centro. *Descartado:* programar el QR a mano (más riesgo de que no se lea) y un servicio web de QR (la dirección saldría fuera).
- La dirección de la web publicada se pasa al generar los carteles: todavía no hay dominio.

## ADR-015 · Publicación automática: exportar, revisar, guardar en git y desplegar (#4, 16/11/2026)

**Decisión.** Un flujo diario (`desplegar.yml`) exporta de la nube los recuentos públicos, comprueba que cumplen las reglas de publicación, guarda en git los archivos que cambian y despliega la web. Guía: `docs/publicar.md`. **Preparado, sin ejecutar:** no hay repositorio en GitHub. Aprobado por Jose (decisión 13, 30/11/2026).

**Por qué.** Con la encuesta abierta, las cifras de la web tienen que ponerse al día solas (ADR-008 preveía una exportación programada). Guardar en git lo exportado mantiene la trazabilidad: se puede saber qué cifra se publicó cada día. *Descartado:* exportar al compilar sin guardar, que pierde ese historial.

**Cómo se protege.**
- La exportación usa la clave pública: solo puede leer lo que ya es público, y antes comprueba que no puede leer lo que no lo es (ADR-011).
- **Última barrera:** `tests/publicado.test.ts` revisa todo lo exportado (grupos de 10 o más, solo preguntas y códigos del cuestionario, lugares de las listas, solo los cruces que publica la web). Si la base tuviera algo raro, no se publica.
- Permisos mínimos: solo el trabajo que guarda los datos puede escribir en el repositorio, y la credencial solo existe en su último paso (ni la instalación de paquetes ni la exportación la ven). Acciones fijadas por SHA. Los commits que hace el flujo no lanzan otros flujos.
- En la CI, el formulario se compila con una dirección de mentira: las pruebas no llegan a ninguna base.

**Consecuencias.**
- Si `main` exige *pull request* para todo, el commit automático se rechaza: hay que permitírselo al flujo o no poner esa regla todavía.
- La consulta diaria mantiene activo el proyecto gratuito de Supabase.
- El informe mensual sigue saliendo de los agregados versionados (ADR-007), ahora al día.

## ADR-016 · Supresión complementaria: lo pequeño va junto, para que no se deduzca restando (30/11/2026)

**Decisión.** Un grupo con menos de 10 respuestas no se publica, pero se podía deducir restando: el total menos los grupos publicados. En el estudio del Confital, el total menos las zonas C, D y F daba las respuestas de las 7 personas de las demás zonas; y cualquiera podía hacer esa resta por zona y por mes consultando las vistas públicas. Ahora (migración 0009):
- **Zonas:** las de menos de 10 se juntan en «(otras zonas)»; si juntas no llegan a 10, se les añaden las publicadas más pequeñas hasta llegar. Si al final están todas juntas, no se publica ninguna zona.
- **Cruces:** lo mismo con las filas, en «Otro» (o «(otras zonas)»). Quien no respondió la primera pregunta cuenta como «(sin respuesta)» o «(sin zona)»: si no, el total de la segunda menos las filas los dejaba al descubierto.
- La comprobación es por pregunta, sobre las respuestas a esa pregunta.

Aprobado por Jose («otras zonas», 30/11/2026). *Descartado:* tapar también el grupo más pequeño, que pierde más información.

**Consecuencias.**
- En el Confital, el panel enseña las zonas C, D y «Otras zonas» (la pista, F, va con las pequeñas), y en los cruces aparece una fila «Otros». El total y los meses no cambian. Cambio visible n.º 10 para Adrián.
- **Queda abierta la misma resta con los meses:** el total de la campaña menos los meses publicados da un mes oculto. En el estudio no pasa (todos los meses llegan a 10), pero con una campaña nueva sí. Solución pendiente: publicar el total solo con los meses publicados, o juntar el mes oculto con el contiguo.
- También desde el 30/11: el modo presencial (el de quien encuesta) solo se acepta por el canal de la encuesta presencial, y el formulario guarda el borrador una hora y nunca en la encuesta presencial.

## ADR-017 · El enlace de quien encuesta lleva un código secreto (30/11/2026)

**Decisión.** Responder en modo presencial (el de quien encuesta, que apunta las personas contadas) exige un código secreto por playa, `<prefijo>-ENC-<10 caracteres al azar>`. No está en la configuración (el repositorio será público) ni en la página, y la tabla de canales no lo enseña (migración 0010). Se crea con `npm run campana:encuestadores`, que da el enlace para quienes encuestan (`…/encuesta/?canal=<código>&modo=presencial`) y retira el anterior. Aprobado por Jose («arreglo rápido», 30/11/2026).

**Por qué.** Antes, cualquiera podía responder como encuestador y falsear las personas contadas o el reparto presencial / en línea. *Lo bueno de verdad:* que quien encuesta entre con su cuenta; va con el panel de administración (B-21).

**Consecuencias.**
- Si el código se filtra, se crea otro y se reparte el enlace nuevo. Las respuestas que estén sin enviar en un móvil con el código antiguo se rechazan (el formulario lo dice): cambiarlo cuando no haya trabajo de campo a medias.
- Si el código está mal, el formulario no lo sabe hasta enviar: probar el enlace antes de cada día de campo.

## ADR-018 · En vivo por tandas de 10, con el total y su reparto al mismo corte (1/12/2026)

**Decisión.** La web se pone al día sola (publicación diaria, ADR-015), pero el público ya no puede leer las cifras en directo: lee una copia publicada (`publicado_indicador` y `publicado_cruce`) que pone al día `publicar()` (migración 0011). Aprobado por Jose («en vivo» y «tandas de 10», 30/11/2026; el arreglo en bloque, 1/12/2026).
1. **El total de cada pregunta** (toda la playa, toda la campaña: las cifras clave y los gráficos generales) cambia cuando acumula **10 respuestas nuevas** o más.
2. **Su reparto** (meses, zonas, meses por zona y los cruces en los que es la segunda pregunta) cambia **en bloque, al mismo corte que un total ya publicado**, y solo si cada una de sus cifras ha cambiado en 0 o en 10 o más. Si no, espera.

**Por qué.** Si las cifras cambian con cada respuesta, restar las de dos momentos da quién respondió entre medias. Y si cada cifra se actualiza por su lado, restar el total menos la suma de sus zonas da grupos pequeños: en una campaña simulada, 41 de 52 días. Con el reparto en bloque, esas restas solo pueden dar tandas de 10 que ya son públicas. *Descartado:* redondear las cifras a múltiplos de 5 (dejan de ser exactas) y publicar solo meses cerrados (no sería en vivo).

**Cómo se comprueba.** Un test simula 60 días de campaña y, cada día, publica y resta: dos versiones de la misma cifra, el total menos las zonas, el total menos los meses y el total menos las filas de un cruce. Ninguna resta da entre 1 y 9 personas.

**Consecuencias.**
- Con una campaña tranquila (unas 4 respuestas al día), los totales se mueven cada 2 o 3 días y el detalle por zona unas 3 veces en dos meses; con más respuestas, antes. Una zona con muy pocas respuestas nuevas retiene el detalle de esa pregunta hasta que llega a 10.
- El corte es el id de la última respuesta incluida (`publicado_corte`). Las reglas de publicación (n ≥ 10, «Otro», «(otras zonas)») siguen en un solo sitio: `app.indicador` y `app.cruce`, ahora con el corte.
- `publicar()` la puede llamar cualquiera: llamarla más a menudo no cambia nada. La exportación la llama antes de leer.
- **«Actualizado el…»** (15/12/2026): con la campaña en curso, el panel dice el día en que cambió por última vez alguna cifra publicada y que cada una se pone al día con 10 respuestas nuevas. Lo calcula la exportación (`fechar`): si las cifras no cambian, se queda la fecha anterior; las campañas cerradas no la llevan. Una sola línea junto al periodo, no una por tarjeta: la misma fecha repetida en cada una sería ruido (como el «Dato simulado» repetido, M8 de la auditoría). *Descartado:* una fecha por pregunta guardada en la base (migración nueva para algo que hoy no se ve: no hay ninguna campaña en curso).

## ADR-019 · Panel de gestión: cuentas por invitación y todo por funciones de la base (B-21, fase 1, 1/12/2026)

**Decisión.** El personal técnico entra en `/gestion/` con correo y contraseña (Supabase Auth). Las cuentas las crea el equipo: el registro sigue cerrado. Desde el panel modera los reportes de las playas de su municipio, lleva el estado de sus conflictos y revisa los lugares escritos a mano. Aprobado por Jose (1/12/2026).
- **Sin doble factor por ahora** (decisión de Jose). Queda apuntado para cuando haya financiación.
- **Cada reporte se modera de uno en uno.** Nada se junta automáticamente: el panel sugiere conflictos parecidos (misma categoría, y misma zona o a menos de 25 m) y quien modera elige. Jose: «ahí la atomicidad apremia».
- **Todo cambio pasa por funciones de la base** (`moderar_reporte`, `cambiar_estado`, `moderar_lugar`; migración 0012). Comprueban que la playa es del municipio de quien llama, que un reporte no se modera dos veces y que el estado sigue el ciclo de la auditoría (05b §5). El personal técnico ya no puede escribir directamente en las tablas.
- **Registro** (`registro_gestion`): quién hizo qué y cuándo. Cada municipio ve el suyo.
- **Librería oficial de Supabase** (`@supabase/supabase-js` 2.120.0, versión fija), solo en la página del panel. *Descartado:* programar a mano el inicio de sesión y la renovación de la sesión, que es la parte delicada.

**Consecuencias.**
- Una cuenta sin fila en `usuario_rol` entra pero no ve nada.
- «Aceptar» un lugar escrito a mano no lo añade solo a `config/lugares/`: avisa al equipo para que lo incluya.
- Pendiente de la fase 1: cuentas de encuestador, que sustituirían el código secreto (ADR-017).
- Fotos (fase 2): se guardarán en privado (solo personal técnico) y nunca se publicarán (Jose, 1/12/2026).
- **Cómo está montado** (10/12/2026): una vista cada vez, según la dirección (`#reportes/41`, `#conflictos/7`…), para que funcionen el botón «atrás» y el recargar. Lista a la izquierda y detalle a la derecha; en el móvil, primero una y luego lo otro. Al guardar un reporte se pasa al siguiente. El plano resalta la zona y, si la playa tiene foto aérea (`aerea` en su `playa.json`), se dibuja sobre ella; la foto va con la web, no se pide fuera.

## ADR-020 · Reporte ciudadano: por una sola puerta, con la foto privada dentro de la base (B-17, 1/12/2026)

**Decisión.** Cada playa con `"reportes"` en su `playa.json` tiene `/playas/<id>/reportar/`: qué pasa (categoría), dónde (zona, y si se quiere el sitio exacto tocando el plano), un texto de 280 caracteres y una foto, opcionales. Envía a `reportar()` (migración 0013), que lo comprueba todo; el reporte entra como «nuevo» y no se publica hasta que se modera en el panel (ADR-019). Aprobado por Jose (1/12/2026: foto sí, pero privada).
- **Foto privada.** Se limpia en el móvil: se vuelve a dibujar en un lienzo, así que sale sin EXIF ni GPS, con 1600 px como mucho y en JPEG de 380 KB o menos. La base lo comprueba otra vez (JPEG, 400 KB y sin bloque EXIF). Solo la ve el personal técnico del municipio en el panel, y nunca se publica.
- **Dentro de la base** (`reporte_foto`), no en el almacén de archivos de Supabase: el reporte y su foto entran juntos o nada, no quedan fotos sueltas y se comprueba igual en local y en la nube. *Límite:* el plan gratuito tiene 500 MB (unas 3.000 fotos de 150 KB). Al escalar, pasar al almacén de archivos.
- **El sitio exacto es el del problema, tocado en el plano, nunca el GPS del móvil** (sería la ubicación de quien avisa). Debe caer a menos de 300 m de la playa.
- **Lo sensible** (p. ej. personas en situación de vulnerabilidad) no admite foto ni sitio exacto: basta la zona.
- **Abuso:** tope diario por playa (`reportes.topeDiario`, 50 por defecto), campo trampa, tiempo mínimo y sin guardar la IP ni la hora. Un reintento sin conexión no lo duplica.
- **Canal municipal:** si la playa tiene `reportes.avisos` (p. ej. LPGC Avisa), el formulario lo enlaza para lo urgente.

**Consecuencias.**
- El Confital no tiene el reporte abierto (`reportes` no está en su `playa.json`): no se abre al público hasta validar el texto legal (B-04). La playa de ejemplo sí, para las pruebas y la demostración.
- La página no se enlaza ni se indexa todavía. Solo en español por ahora (las categorías no tienen inglés).
- La cola sin conexión es la misma que la de la encuesta (`crearCola`).

## ADR-021 · Cuentas de encuestador (1/12/2026)

**Decisión.** Quien encuesta en la playa tiene una cuenta del panel con el rol `encuestador`. Entra en `/gestion/`, que solo le enseña las playas de su municipio con una campaña abierta, y abre desde allí la encuesta en modo presencial (`…/encuesta/?modo=presencial`). El formulario envía con la sesión de esa cuenta (la que el panel deja en el dispositivo) y la renueva si va a caducar, sin cargar la librería de Supabase en la encuesta. `responder()` acepta el modo presencial sin código si quien llama tiene una cuenta de ese municipio (migración 0014). Aprobado por Jose (plan del 1/12/2026).

**Consecuencias.**
- Una cuenta de encuestador **no es personal técnico**: no ve respuestas, reportes, lugares ni conflictos, y no modera (`app.municipios_del_usuario()` ya no la cuenta).
- Sin sesión, el formulario presencial no deja empezar y lleva al panel. Si la sesión no se puede renovar (sin red o caducada), las respuestas esperan en la cola: no llegan sin cuenta ni se pierden.
- El código secreto (ADR-017) queda **de reserva** hasta probar las cuentas en el campo; después, Jose decide si se quita.
- La sesión vive en el dispositivo: en un móvil compartido, salir del panel al terminar.

## ADR-022 · Mapa público de conflictos v2 (1/12/2026)

**Decisión.** Los conflictos que nacen de avisos ciudadanos salen en el mapa público con la misma publicación diaria que las cifras (ADR-015), igual que los del estudio. Aprobado por Jose (puntos 1 a 7 del plan del 1/12/2026).
- **Dónde:** con su punto si el aviso lo tenía; si solo dijo la zona, con la zona entera y el texto «Sitio: zona … (sin punto exacto)» (migración 0015, columna `aproximado`).
- **Qué dice cada uno:** su estado (Validado, Asignado, En actuación, Resuelto, Reabierto), cuántos avisos lo respaldan y sus fechas: el día en que se abrió y, si está resuelto, el día y cuánto tardó. Los del estudio dicen «Detectado en el estudio» y el mes del trabajo de campo.
- **Resueltos:** se quedan en el mapa, en gris y al final de la lista.
- **Color:** el de su categoría (`color` en `taxonomia.json`, lo puede cambiar Adrián); los del estudio conservan el suyo.
- **Avisar:** si la playa admite avisos (`reportes.abierto`), la sección de conflictos enlaza el formulario, aunque todavía no haya ningún conflicto publicado.

**Por qué las fechas.** Jose las considera importantes (cuánto tarda en resolverse un problema, cuándo aparece). Se publica el día, nunca la hora; el aviso es anónimo, y lo sensible sigue sin fecha, sin punto y sin ficha: solo el recuento por zona. *Descartado:* leer el mapa en directo de la base (se perdería el registro de qué se publicó cada día).

**Consecuencias.**
- El día de apertura de un conflicto nacido de un aviso es el del primer aviso: dice que alguien estuvo allí ese día, no quién.
- La exportación lee columnas nuevas: hay que aplicar la migración 0015 en la nube antes de `npm run datos:nube`.

## ADR-023 · La cara nueva: la portada presenta el proyecto y cada playa lo enseña funcionando (2/12/2026)

**Decisión.** Desde el cambio de rumbo del 2/12 (una demo que entienda a la primera alguien sin conocimientos técnicos), la web se reorganiza con los bocetos aprobados por Jose (`docs/bocetos/` del proyecto):
- **Portada** (`index.html`, generada desde `config/web/`): la pregunta, la isla, el mapa con las playas y sus fichas (más un hueco para «la próxima playa»), las cuatro cosas que obtiene cada playa enseñadas con la destacada, cómo se suma una playa en tres pasos y el enlace a «El proyecto».
- **Página corta de cada playa** (`playas/<id>/`): cifras en azul y sin semáforo, calculadas con su configuración y sus datos públicos (lo técnico, en «¿Qué significa?»); los cuatro apartados con los mismos nombres y el mismo orden que la portada (cuánta gente cabe, qué opina quien la visita, qué se puede mejorar, qué proponemos); participar; y el enlace a su estudio completo.
- **Estudio completo** (`playas/<id>/estudio/`): la historia del Confital, intacta, o la ficha de las demás. Cada apartado de la página corta lleva a su sección (`historia.json` → `pagina.apartados`) o al panel de datos.
- **«El proyecto»** (`proyecto/`, texto en `config/web/proyecto.html`): de dónde viene (el TFG y el TFM de Adrián; no hay convenio), cómo se hace, privacidad y equipo.
- **Menú común de cuatro entradas** en todas las páginas públicas, también en el móvil: Inicio · Playas · El proyecto · Participa. Las que cuelgan de una playa dicen dónde se está («Playas / El Confital / …»). Desaparecen el menú por capítulos de la historia y la barra transparente.
- **Lo del equipo técnico**, en el pie y discreto: panel de gestión e informe del último mes.

**Por qué.** La revisión con ojos del político (`docs/REVISION_DEMO_POLITICO.md` del proyecto) encontró que no había puerta de entrada, que el ciclo no se veía y que la historia del Confital ocupaba 57 pantallas con 11 entradas de menú. Ahora la página del Confital ocupa 3,5 pantallas en el ordenador y 6 en el móvil, y la portada 4,3 y 8,3. *Descartado:* el semáforo de «salud» (a Jose no le parece agradable para un político ver su playa en rojo, aunque sea la realidad) y dibujar el ciclo como un esquema (lo cuentan las cuatro promesas).

**Consecuencias.**
- La encuesta no se enlaza desde la página de la playa hasta que el texto legal esté validado (B-04): `encuestaEnlazada` en `config/web/web.json`. Mientras, «Participa» dice que llegará muy pronto (o enlaza el aviso de problemas, si la playa lo admite).
- La portada y «El proyecto» se generan como las páginas de las playas: `index.html` y `proyecto/` salen de git.
- Las imágenes de la portada y de los apartados son capturas de la web; hay que rehacerlas cuando cambien las páginas que enseñan (p. ej., tras quitar la jerga).
- La playa ficticia de las pruebas no sale en la portada (`"enPortada": false`).

## ADR-024 · Playas de demostración, con datos simulados que nunca tocan la base real (2/12/2026)

**Decisión.** Una playa puede ser de demostración (`"pagina": { "estado": "demostracion" }` en su `playa.json`) para enseñar cómo se vería sin haber hecho el trabajo de campo. La primera es Las Alcaravaneras: zonas dibujadas sobre la ortofoto, capacidad con el mismo método que el Confital y parámetros orientativos, y respuestas, conteos y avisos inventados. Lo que se simula está en `config/playas/<id>/simulacion.json`; `npm run demo:simular -- <id>` lo carga en una base **local, en memoria** (PGlite), lo exporta con el mismo código que los datos reales (mismas reglas de publicación) y escribe `datos/agregados/<campaña>.json` y `datos/playas/<id>.json`.

**Por qué.** Jose quería enseñar una segunda playa en la demo para el Cabildo, y una sola playa no deja ver que el método sirve para cualquiera. Las respuestas parten del reparto de la encuesta del Confital, con retoques al azar (con semilla: siempre salen las mismas) y ajustes de playa urbana. *Descartado:* escribir los agregados a mano (no pasarían por las reglas de publicación) e inventar citas de personas (los avisos simulados no llevan texto).

**Consecuencias.**
- Todo lo de una playa de demostración lo dice: su ficha de la portada y su página llevan «Demostración · datos simulados»; cada cifra, «Dato simulado»; sus páginas de detalle y de datos, la etiqueta junto a la miga; su campaña se llama «Demostración…» y su pie lo explica. Un test comprueba que solo las playas de demostración tienen campañas «Demostración…».
- Los datos simulados **nunca** se cargan en la nube: el generador se niega con una playa que no sea de demostración y no tiene forma de conectarse a Supabase. La exportación desde la nube no toca los archivos de las campañas que no están allí, así que no los borra.
- En la portada, primero la playa destacada, después las de estudio y al final las de demostración.

## ADR-025 · Las figuras del artículo se descargan de la web, con todas las respuestas (22/12/2026)

**Decisión.** La tarjeta «Saturación y comodidad, zona por zona» del panel de datos ofrece, en las playas que tienen `articulo.json`, dos descargas en PDF: láminas A4 apaisadas y vectoriales con la situación, el mapa de unidades ambientales y lo percibido por unidad (filas) y franja del día (columnas). Una enseña la saturación; la otra, la saturación y la comodidad, con medio círculo para cada una. Salen **todas las unidades y todas las respuestas, sin el mínimo de 10** del resto de la web (Jose, 22/12/2026: «para este gráfico de carácter técnico-investigador vamos a obviar lo de las 10 respuestas como mínimo»). Al pulsar, el navegador pide a la base las últimas respuestas y pone la fecha de hoy; si la base no responde en 10 segundos, usa las que trae la web, pone la fecha de esas y lo dice en pantalla.

**Por qué.** Lo pidió Jose: el artículo enlaza a unas figuras que siguen creciendo. Son botones aparte porque a quien visita la web no le aporta nada. El conteo de personas de la figura original se quita: exigiría contar cada día. *Descartado:* publicar un PDF ya hecho (no se actualiza) y mantener el mínimo de 10 (tres de las cinco filas salían vacías).

**Consecuencias.**
- **Es la única excepción a ADR-004, 016 y 018**, y se queda en lo mínimo: cuántas personas eligieron cada nivel de saturación y cada nivel de comodidad en cada unidad y franja. La web lo dice donde explica el mínimo de 10 (el panel del Confital y «El proyecto»). Ni días, ni otras preguntas, ni nada de quien responde. Las figuras originales del artículo ya bajaban a una persona por día, unidad y franja.
- Las respuestas del estudio van en `datos/articulo/confital.json`, que escribe `scripts/figura-estudio.ts` con los datos del piloto (fuera del repositorio). Un test comprueba que no lleva nada más.
- Las de las campañas en curso las da `figura_articulo()` (migración 0017), solo para las playas cuyo estudio tiene un artículo (`estudio.articulo`). Sin tandas de 10, quien descargue la figura justo antes y después de que alguien responda puede saber qué nivel de saturación y de comodidad eligió esa persona; y donde solo hay una respuesta, las dos son de la misma.
- **La página de datos del Confital consulta la base también en la web publicada**, solo al pulsar y solo para leer (Jose, 22/12/2026; amplía lo decidido el 3/12, que era solo el panel de gestión). **Falta aplicar la migración 0017 en la nube:** hasta entonces la base no sabe responder, y las figuras llevan las respuestas del estudio, con su fecha.
- **La comodidad la contestaron menos personas** (115 de 174 en el estudio): debajo de cada círculo van los dos totales, y el tamaño del círculo es el de la pregunta con más respuestas.
- **Se suman las campañas de la playa** (el estudio y las que vengan), que comparten franjas y niveles (hay un test), aunque no el enunciado exacto. El pie las nombra con sus fechas. Por validar con Adrián.
- Los «Depósitos sedimentarios costeros» de la encuesta van a la unidad E, que en el artículo se llama igual; en el resto de la web siguen sin zona. La «Zona de surf» va a A1, y el pie lo dice.
- `articulo.json` lleva los nombres y colores de las unidades en el artículo, que no siempre son los de la web, y el mapa de situación, calcado de la figura original.
- pdf-lib pasa a ser dependencia de la web, en un archivo aparte (426 kB, 179 comprimido) que solo se descarga al pulsar. El texto usa Helvetica, que los lectores de PDF ya traen: no va incrustada.
