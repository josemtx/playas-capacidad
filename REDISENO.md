# Rediseño de la web, diciembre de 2026

Qué se ha cambiado a partir de [AUDITORIA.md](AUDITORIA.md), cómo se ha comprobado y qué queda pendiente. Se hizo en la rama `rediseno`, con uno o dos commits por fase, y se publicó el 3/12/2026 (`418fef3`).

## En una frase por fase

| Fase | Commit | Qué cambió |
|---|---|---|
| 1. Fallos | `d74c084` | Foco del teclado visible en todos los fondos, nada oculto si falla el JavaScript, el formulario de avisos y el panel de gestión ya caben en el móvil, imágenes principales que cargan primero, tableta ordenada, «Dato simulado» una sola vez, informe sin errores al abrirlo sin datos, foto fija de respaldo si GRAFCAN no responde. |
| 2. Sistema de diseño | `8fbcf74`, `ff99b91` | Un solo archivo de colores, tamaños y radios para toda la web. Paleta propia a partir del azul #0038FF. 7 tamaños de letra, 3 pesos y 3 radios. Letra Source Sans 3 en lugar de Inter. |
| 3. Señales de web hecha con IA | `3338fb2`, `af3e78d` | Fuera las mayúsculas espaciadas, el brillo azul, el cristal esmerilado, las píldoras, las flechas pegadas a los enlaces y la aparición palabra a palabra. Titulares que dicen qué muestra cada sección. |
| 4. Estructura (dirección A, «El Confital como prueba») | `0714ef1` | La portada abre con la foto aérea del Confital y sus zonas dibujadas encima. Debajo va la respuesta para la playa entera: «Algunos días, en el área de reposo». La historia empieza por «Qué hemos encontrado», pliega la cronología y sus capítulos ya no empiezan igual. La marca va solo en letra. |
| 5. Verificación | `ab3a6ac` | Comprobaciones de este documento y los arreglos que salieron de ellas (ver «Arreglado en la fase 5»). |
| Remate | (este) | Textos #39–41 y las cuatro mejoras pequeñas que quedaban (ver «Remate»). |

## Estado de cada punto de la auditoría

| # | Problema | Estado |
|---|---|---|
| C1 | Foco del teclado invisible | Arreglado (fase 1) |
| C2 | La web promete lo que hoy no hace | Se queda como está, por decisión tuya: «Participa», «se publican solos», «unos 3 minutos», «¿Has estado en…?» e «Informe del último mes» |
| A1 | La cifra principal es ambigua | Arreglado (fase 4): pregunta, respuesta y las zonas con su número |
| A2 | La respuesta llega tarde | Arreglado (fase 4): en la portada, justo debajo de la foto; en la historia, la ficha «Qué hemos encontrado» en la primera pantalla |
| A3 | Contenido oculto si falla el JavaScript | Arreglado (fase 1) |
| A4 | El formulario de avisos se sale | Arreglado (fase 1) |
| A5 | Panel de gestión en el móvil | Arreglado (fase 1) |
| A6 | Gráficos difíciles de leer | Arreglado: «Sexo» en gris y arena (fase 2); «Barrios» en barras horizontales con «Otro» en gris (fase 4) |
| A7 | Armazón de plantilla | Arreglado (fases 3 y 4) |
| M1 | Sin escala tipográfica | Arreglado (fase 2; en la 5, los títulos y negritas que usaban el peso del navegador pasan al del sistema) |
| M2 | Variables duplicadas y colores de Tailwind | Arreglado (fase 2) |
| M3 | Imágenes principales tarde y sin tamaño | Arreglado (fase 1) |
| M4 | Brillo y cristal | Arreglado (fase 3) |
| M5 | Enlaces repetidos y con flecha | Arreglado: sin flechas (fase 3); los cuatro «Verlo en el Confital» suenan distinto con lector de pantalla (fase 5) |
| M6 | Tableta | Arreglado (fase 1) |
| M7 | Imágenes de «Cómo se suma una playa» | Arreglado (fase 4): las zonas sobre la foto aérea y el resumen del informe |
| M8 | «Dato simulado» repetido | Arreglado (fase 1) |
| M9 | Tamaños mínimos | Arreglado (fase 1) |
| M10 | Tabla de conteos de 30 columnas | Ya no se ve en pantalla: es la tabla que solo leen los lectores de pantalla, con 12 columnas |
| M11 | El mapa sin plan B | Arreglado: foto fija (fase 1) y un aviso que lo dice (fase 4) |
| M12 | Resumen del panel sin jerarquía | Arreglado (fase 4): solo «reportes por moderar» en azul |
| B1 | Informe sin parámetros | Arreglado (fase 1) |
| B2 | Mensaje técnico en el panel | Arreglado (fase 4, texto #1) |
| B3 | Línea redundante en la encuesta | Arreglado (remate, texto #40) |
| B4 | «Panel de datos» y «voces escuchadas» | Arreglado (remate, textos #39 y #41): «Qué opina quien visita el Confital» y «174 respuestas» |
| B5 | Palabras sueltas en los títulos | Arreglado (fase 1) |
| B6 | CSS muerto | Arreglado (fase 1) |
| B7 | Logo ilegible | Arreglado (fase 4): el nombre en letra |
| B8 | El tono de Confi | Se queda, por decisión tuya |

## Cómo se ha comprobado

**Accesibilidad automática (axe, WCAG 2.1 A y AA y buenas prácticas).**
- 0 fallos en las 13 páginas a 375 y a 1440 px.
- Las páginas son: portada, El proyecto, las dos playas con su historia y su panel de datos, la encuesta, los avisos, el informe y el panel de gestión, por fuera y por dentro (este, con una base simulada en el ordenador).
- Antes del rediseño también daba 0: axe no ve el foco ni el contraste sobre fotos, que se han medido a mano. El texto blanco de la portada sobre el mar da 12:1 o más; el título oscuro sobre el cielo de la foto de la propuesta, 7,4:1.

**Pruebas del proyecto.**
- Pasan las 157 de las páginas, los datos y los gráficos.
- También las del navegador: portada, playa, historia, panel de datos, gestión, encuesta, avisos e informe, en escritorio y en móvil.

**Impeccable `audit`**, la parte técnica: de **13/20** a **16/20** («aceptable» → «bien»).

| Dimensión | Antes | Ahora | Por qué |
|---|---|---|---|
| Accesibilidad | 3 | 4 | Foco visible en todos los fondos, enlaces de 44 px, nada oculto sin JavaScript, el movimiento solo si no se pide reducirlo, tablas para lector de pantalla en los gráficos |
| Rendimiento | 3 | 3 | Primeras pantallas mucho más ligeras (tabla de abajo). Queda la foto aérea en escritorio: 398 KB, que podría bajar con una versión intermedia |
| Colores y tokens | 2 | 3 | Un solo sistema para las tres hojas. Al cerrar la fase 5 quedaban unos 19 colores escritos a mano, casi todos blancos; en el remate pasan a tokens |
| Adaptación a pantallas | 3 | 3 | Nada se sale de ancho en ninguna página; los avisos y el panel de gestión ya caben. Quedan los botones de los meses en los gráficos de la historia, de 34 px de alto: por encima del mínimo de WCAG AA (24), por debajo de los 44 recomendados |
| Integridad del diseño | 2 | 3 | El detector de Impeccable pasa de 17 hallazgos (escritorio) y 16 (móvil) a 0 en las páginas que miró la auditoría. Quedan los textos pendientes B3 y B4 |

**Impeccable `critique`** (las diez heurísticas de Nielsen): de **27/40** a **31/40** («aceptable» → «bien»).

| Heurística | Ahora | Nota |
|---|---|---|
| 1. Se ve qué pasa | 3 | Miga, menú marcado, progreso de la encuesta, aviso si falla la foto aérea |
| 2. Habla como quien la usa | 3 | Respuesta en palabras («algunos días, en el área de reposo»), «a la vez» junto a cada cifra. Quedan siglas como TFG y TFM y el «Panel de datos» |
| 3. Control y salida | 3 | Diálogos que se cierran con Escape, plegados, miga para volver |
| 4. Coherencia | 4 | Una letra, una paleta, tres pesos, tres radios y la misma cabecera en todas las páginas |
| 5. Prevención de errores | 3 | La encuesta no deja avanzar sin responder y guarda si no hay red |
| 6. Reconocer antes que recordar | 3 | Cada cifra de «Qué hemos encontrado» lleva a su capítulo; zonas con su nombre en la foto |
| 7. Atajos | 3 | Saltar al contenido, índice del panel, enlaces a cada capítulo |
| 8. Diseño sobrio | 3 | Portada con una idea por pantalla; la historia sigue siendo larga (20 secciones) |
| 9. Errores que se entienden | 3 | Mensajes en lenguaje llano; el informe sin datos ofrece la lista de informes |
| 10. Ayuda | 3 | «¿Qué significa?», márgenes de error explicados, página de El proyecto |

Notas sobre estas puntuaciones:
- Como en la auditoría, la crítica se hizo en un solo contexto, sin los dos subagentes que prevé la herramienta.
- La auditoría no guardó la nota de cada heurística, solo el total: la comparación es del total.
- El informe no se ha guardado con el comando de Impeccable, porque con sesión iniciada puede subirlo a su servicio. Las puntuaciones quedan aquí.

**Hallmark `sloplint`**, con las mismas páginas y plantillas que la auditoría.

| | Antes | Ahora |
|---|---|---|
| Fallos | 161 | 68 |
| Reflejos | 151 | 64 |
| Avisos | 28 | 11 |

De los 68 fallos que quedan:
- **Reglas de la casa de Hallmark que no aplican aquí** (ya descartadas en la auditoría):
  - 19 colores escritos a mano, que son la mayoría de los 19 colores de la tabla anterior;
  - 13 «blanco puro»: el fondo blanco es intencionado;
  - 4 por no llevar su sello en el CSS.
- **Falsos positivos ya conocidos:**
  - 17 de plantillas sin estilos y del enlace «saltar al contenido»;
  - 2 de las tablas ocultas para lectores de pantalla;
  - 1 de la raya en «2024–2026», que es la tipografía correcta en español;
  - 1 del gráfico fijo de la historia.
- **11 de densidad de texto** («muchas palabras en una pantalla»): la historia y el panel son para leer, y así lo pide PRODUCT.md.

**Peso de las páginas** a 375 px, comprimido:

| Página | Primera pantalla, antes → ahora | Página entera, antes → ahora |
|---|---|---|
| Portada | 411 → 151 KB | 652 → 755 KB (la foto aérea nueva) |
| Página de la playa | 176 → 144 KB | 350 → 327 KB |
| Panel de datos | 138 → 115 KB | — |
| Historia | 269 → 246 KB | ~1.060 → 765 KB |
| Encuesta | 86 → 61 KB | — |
| Avisos | 74 → 50 KB | — |
| Gestión | 129 → 104 KB | — |

## Arreglado en la fase 5

- **Las Alcaravaneras.** «1.044» se montaba sobre «a la vez» en las barras de zonas. Ahora los números se alinean y toman el ancho del mayor. Además, «Arena» salía dos veces: ya no se repite una zona que forma parte de otra.
- **Pesos de letra.** Los títulos h3 y las negritas usaban el negro del navegador (700), un cuarto peso. Ahora usan el del sistema (750).
- **Portada.**
  - La caja del texto ya no tapa las etiquetas de la foto.
  - Dos imágenes de «Cómo se suma una playa» pesaban mucho más de lo que se ven: de 348 y 74 KB a 67 y 36 KB.
  - En el móvil, la foto aérea baja la versión de 1.280 px en lugar de la de 2.560.
- **«Verlo en el Confital».** Cada uno de los cuatro enlaces dice adónde lleva cuando lo lee un lector de pantalla (texto #38).

## Remate

Lo que quedaba pendiente al cerrar la fase 5, hecho:
- **Textos #39–41**, aprobados: el panel de datos se titula «Qué opina quien visita el Confital» (o «las Alcaravaneras»), su primera cifra dice «174 respuestas» y la encuesta ya no abre con «Las Palmas de Gran Canaria, Gran Canaria».
- **Foto aérea de la portada**: versión intermedia de 1.920 px. Una pantalla de escritorio normal baja 225 KB en lugar de 398; las pantallas de alta densidad siguen recibiendo la de 2.560.
- **Botones de los meses** en los gráficos de la historia y del panel: de 34 a 44 px de alto, sin más hueco entre filas.
- **Blancos escritos a mano**: los 63 de las cuatro hojas de estilo pasan a ser tokens (`--fondo` para los fondos y `--blanco`, nuevo, para texto, trazos y bordes sobre fondos oscuros, fotos y el azul).
- **Informe**: párrafos de unos 75 caracteres (antes, unos 100) y etiquetas de los gráficos a 14 px (antes, 12). Las tablas y los gráficos siguen a todo el ancho.

## Lo que queda

- El informe sigue llevando en su portada el logo antiguo («GeoLab Confital»), que sale de la configuración de la playa. Cambiarlo es un cambio visible: pendiente de que decidas la marca.

**Decisiones tuyas que se mantienen:**
- Los textos de C2.
- Confi.
- La marca y el nombre provisionales.

## Capturas

- `rediseno-capturas/antes/` y `rediseno-capturas/despues/`: las mismas seis páginas (portada, Confital, historia, panel de datos, encuesta y gestión) a 375, 768 y 1440 px, con los mismos nombres. Se comparan abriendo el mismo archivo en las dos carpetas.
  - La historia va pantalla a pantalla (`historia-<ancho>/`) y en una hoja con las diez primeras pantallas (`historia-<ancho>-pantallas.jpg`).
  - En las capturas de la historia, el mapa de la portada sale con un triángulo gris: es un fallo del programa de captura (ya pasaba antes); en un navegador normal se ve entero.
- Las capturas de cada fase intermedia (tipografías, las dos direcciones, detalles de la fase 4) y las maquetas de las dos direcciones se borraron el 3 dic 2026, con las decisiones ya tomadas.
- Las carpetas de capturas no van en el repositorio: están solo en el ordenador del equipo.
