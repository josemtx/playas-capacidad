# Auditoría de diseño — web de capacidad de carga de playas

3 de diciembre de 2026 · Revisión de solo lectura del repositorio `playas-capacidad` (rama `main`, commit 5b2cd44), compilado y servido en local. No se ha cambiado ningún archivo de la web.

## Resumen

1. La base es buena: páginas ligeras, cero fallos automáticos de accesibilidad (axe, WCAG 2.1 AA, en todas las páginas a 375 y 1440 px), datos con margen de error y lo simulado avisado. Las fotos aéreas y el mapa por zonas son lo más propio y lo mejor.
2. Lo más grave es de confianza. Hoy la web promete cosas que la versión publicada no cumple: el botón «Participa», «los resultados se publican solos», «unos 3 minutos» con 25 preguntas, y «¿Has estado en las Alcaravaneras?» en una playa simulada. Un técnico que lo pruebe en la reunión lo verá.
3. El foco del teclado desaparece sobre la banda azul y se queda corto sobre los fondos oscuros y en los puntos del mapa. Incumple WCAG 2.1 AA, que es obligatoria para las webs de la administración.
4. La cifra grande de la ficha («24») es la de una sola zona y, junto a «1.250 personas entraron», se lee como si el Confital estuviera 50 veces por encima de su capacidad. La historia del estudio ocupa unas 57 pantallas y la respuesta llega tarde.
5. El contenido es específico. El armazón suena a plantilla: portada de landing, sobretítulos en mayúsculas espaciadas, Inter con los grises y colores de Tailwind, brillo en los botones. Se arregla puliendo y con un sistema de tipografía y color; no hace falta rediseñar entera.

## Tabla de problemas

Los problemas repetidos están fusionados en una sola fila. Las líneas son las del commit 5b2cd44. «Manual» quiere decir revisión a mano en el navegador o el código.

### Crítico

| # | Problema | Dónde | Por qué importa | Arreglo propuesto | Herramienta |
|---|---|---|---|---|---|
| C1 | **El foco del teclado no se ve o se ve poco.** Todo usa el mismo anillo azul. Sobre la banda azul el contraste es 1:1 (invisible). Sobre los fondos oscuros de portada e historia es de 2,6–2,7:1. En los puntos del mapa solo crece el punto (1,72:1). | `src/estilos.css:90-93` (`:focus-visible` azul para todo); `src/estilos.css:756-760` (`.pin--mapa:focus-visible`, solo `scale`). Capturas `foco-banda-azul.png` y `foco-portada-oscura.png` | WCAG 2.4.7 y 1.4.11 piden un foco visible con al menos 3:1. La accesibilidad es obligación legal para las webs del sector público (RD 1112/2018): es lo primero que puede revisar un técnico de la administración. | Un anillo blanco en las superficies oscuras y azules (una regla con `outline-color: #fff`), o un anillo doble en todas partes (`outline` blanco más `box-shadow` azul). En los puntos del mapa, añadir un `outline` además del `scale`. | Manual (Impeccable audit lo puntúa en accesibilidad) |
| C2 | **La web promete lo que hoy no hace.** (a) «Participa» está en la cabecera de todas las páginas, pero lleva a la lista de playas o a una banda azul con «Muy pronto…» sin ninguna acción. (b) «3. Los resultados se publican solos / La web se pone al día con cada tanda de respuestas», con la exportación diaria apagada. (c) «Son unos 3 minutos» para 25 preguntas. (d) «¿Has estado en las Alcaravaneras?» en una playa de demostración. (e) «Informe del último mes» abre abril de 2026. | (a) `scripts/paginas.ts:186`, `:285`, `:330`, `:340`, `:375`; `src/paginas/playa/pagina.html:53`. (b) `src/paginas/portada/pagina.html:71-72`. (c) `src/paginas/encuesta/textos.ts:13`, `src/paginas/encuesta/pagina.html:12`, `scripts/carteles.ts:76`. (d) `src/paginas/playa/pagina.html:53`. (e) `scripts/paginas.ts:206` | Se presenta para venderla a la administración. Si alguien pulsa «Participa» y no puede participar, o lee «se publican solos» y ve datos de abril, desconfía también de las cifras. Contradice el principio del proyecto «lo que aún no funciona no se promete». | (a) Hasta que la encuesta envíe (B-04), quitar «Participa» de la cabecera o llevarlo a una explicación con fecha de cómo será. (b) Contarlo en futuro o como funciona hoy. (c) Cronometrar la encuesta real y poner el tiempo verdadero (también en los carteles). (d) En playas simuladas, que la banda diga «Playa de demostración». (e) Poner el mes en el enlace: «Informe de abril de 2026». *Los textos necesitan tu OK.* | Manual + Impeccable critique |

### Alto

| # | Problema | Dónde | Por qué importa | Arreglo propuesto | Herramienta |
|---|---|---|---|---|---|
| A1 | **La cifra principal es ambigua.** La primera tarjeta de la ficha es la capacidad de la zona elegida («24 personas a la vez caben hoy en la pasarela de madera»). Justo al lado: «1.250 personas entraron el día con más gente». No aparece el total de la playa. | `scripts/paginas.ts:146-158` (`cifras()`, elige `config.playa.pagina.uso`). Captura `confital-1440.png` | Un político se queda con el número grande. Leído así, el Confital estaría 50 veces por encima de su capacidad, y no es lo que dice el estudio. Es justo la cifra que se va a citar. | Primera tarjeta: la respuesta para la playa entera (el total, o la frase «¿cabe más gente?» con su sí/no). Las zonas, como desglose debajo y con su nombre delante («Pasarela de madera: 24 a la vez»). | Impeccable critique + manual |
| A2 | **La respuesta llega tarde.** La historia del Confital mide unos 51.600 px a 1440 (≈57 pantallas) y más de 28 pantallas en móvil. La cifra de capacidad llega después de una cronología de 13 hitos. En la portada, el titular llega a 108 px y a 1280×800 los botones quedan por debajo del pliegue. | `config/playas/confital/historia.html` (completo); `src/estilos.css:143-145` (`.titular--portada`, `clamp(…, 6.75rem)`). Capturas `confital-estudio-1440-recorrido.jpg`, `confital-estudio-375-recorrido.jpg`, `portada-1440.png` | En una reunión nadie baja 57 pantallas. Lo que convence tiene que estar en la primera. | Al principio de la historia, un bloque «Qué hemos encontrado» con 3 cifras y un enlace a cada capítulo. La cronología, plegada («Ver los 13 hitos»). Titular de portada a ~64–72 px para que los botones entren en la primera pantalla. | Impeccable critique + Hallmark (presupuesto de pantallas) |
| A3 | **Contenido oculto hasta que se baja o si falla el JavaScript.** Todo lo marcado con `data-revelar` empieza transparente y solo aparece cuando el script detecta que entra en pantalla. Son 43 bloques en la historia. | `src/estilos.css:1373-1380` (`[data-revelar] { opacity: 0 }`), `:1494` (`.tarjeta`); `src/web/comun.ts:46` (`revelar()`) | Imprimir la página o guardarla en PDF, que es lo normal para llevarla a una reunión, deja huecos en blanco. También pasa si el script falla o si una herramienta (buscador, captura) recorre la página. | Que el estado oculto solo se aplique con una clase que pone el propio script (`html.js [data-revelar]`), y en `@media print` mostrarlo todo. | Manual + Impeccable audit |
| A4 | **El formulario de avisos se sale por un lado.** El campo de foto oculto queda anulado por una regla más específica que le da `width: 100%`. El documento mide 391 px a 375, 848 a 768 y 1.856 a 1440. | `src/paginas/encuesta/encuesta.css:422-427` (`.rep-archivo`) anulado por `:448` (`.enc-pregunta input[type="file"]`). Capturas `ejemplo-reportar-*.png` | Es el formulario que se usará en la playa, con el móvil y una mano: la página se mueve hacia los lados. | Excluirlo en la regla de la línea 448 (`input[type="file"]:not(.rep-archivo)`) o subir la especificidad del oculto (`.enc-pregunta .rep-archivo`). | Manual (medido en navegador) |
| A5 | **Panel de gestión en móvil: las acciones quedan fuera de pantalla.** En la tabla de conflictos, «Responsable» y «Cambiar a» quedan a la derecha, fuera de la vista, sin ninguna pista de que hay más. | `src/paginas/gestion/gestion.css:161` (`.ges-tabla`). Captura `gestion-dentro-375-completa.png` | Los técnicos moderarán también desde el móvil, y lo que se viene a hacer (cambiar el estado) es justo lo que no se ve. | Por debajo de 640 px, cada conflicto como una ficha con el estado y el botón de cambio a la vista. | Manual |
| A6 | **Gráficos del panel de datos difíciles de leer.** En «Barrios», las etiquetas giradas -40° se pisan entre sí y con la nota «Otro». Los tonos de azul cambian sin significar nada. El anillo de «Sexo» usa rosa y azul, fuera de la paleta y con un estereotipo. | `src/graficos/graficos.ts:190` (`rotate(-40 …)`), `:51` (`escalaTono`); `config/cuestionarios/troncal-1.0.json:21` y `estudio-tfm-2025.json:19` (`#ec4899`). Capturas `confital-datos-*.png` | Los gráficos son la prueba del rigor: si no se leen, el rigor no se ve. | En «Barrios», barras horizontales con la etiqueta a la izquierda, como ya hacen otros gráficos del panel; un solo color y gris para «Otro». En «Sexo», dos colores neutros de la paleta propia. | Manual + Impeccable audit (tema) |
| A7 | **Armazón de plantilla.** La portada es la anatomía típica de una landing: portada oscura, 4 tarjetas iguales con monedas azules numeradas, 3 pasos, banda azul de llamada y pie de 3 columnas. Cada capítulo de la historia arranca igual (sobretítulo, titular gigante, párrafo gris, tarjeta blanca). Los sobretítulos van en mayúsculas espaciadas. | `src/paginas/portada/pagina.html:24-74`; `src/estilos.css:127-134` (`.sobretitulo`, `uppercase` con `letter-spacing: .12em`) y las mismas mayúsculas espaciadas en `:491`, `:603`, `:645`, `:827`, `:1003`, `:1087`; `config/playas/confital/historia.html` | Es el esqueleto de miles de webs hechas con plantilla o con IA. Se nota aunque no se sepa nombrar, y resta justo lo que se quiere transmitir: trabajo propio y riguroso. Ver la sección «Señales de web hecha con IA». | Primero, los sobretítulos en minúscula normal y sin espaciado (o quitarlos donde repiten el titular). Después, romper la simetría de la portada: una playa protagonista con su foto grande en lugar de 4 tarjetas iguales, y capítulos que no empiecen todos igual (alguno con la foto, otro con la cifra o con el mapa). | Hallmark (uniformidad; reglas 54 y 67) + Impeccable critique |

### Medio

| # | Problema | Dónde | Por qué importa | Arreglo propuesto | Herramienta |
|---|---|---|---|---|---|
| M1 | **No hay escala tipográfica:** unos 40 tamaños de letra distintos, 7 pesos (400, 600, 650, 700, 750, 780 y 800) y 14 radios de esquina. | `src/estilos.css` (todo el archivo) | El ojo nota la falta de sistema aunque no sepa decir qué falla: cada página parece de una mano distinta. | 6 o 7 tamaños en variables, 3 pesos (400, 600 y 750) y 3 radios. | Impeccable audit (tema) + manual |
| M2 | **Variables duplicadas que ya no coinciden, y colores de fábrica de Tailwind.** Tres hojas definen sus propias variables: el gris de línea es `#e5e7eb`, `#9ca3af` y `#d1d5db`; el texto, 1,125, 1,0625 y 1 rem. Los grises y los colores de los gráficos son los de serie de Tailwind (`#111827`, `#4b5563`, `#38bdf8`, `#ef4444`, `#10b981`, `#f97316`, `#22c55e`, `#a855f7`). | `src/estilos.css:7-31`; `src/paginas/encuesta/encuesta.css:7-17`; `src/paginas/gestion/gestion.css:4-13`; `src/paginas/historia/propuesta.ts:21` | El mismo elemento cambia de una página a otra. Y la paleta de serie de Tailwind es la más reconocible de las webs generadas. | Un solo archivo de variables que importen las tres hojas. Una paleta propia derivada del azul #0038FF de Adrián: azul, tinta, dos grises, un acento y el semáforo. | Impeccable audit/detect + manual |
| M3 | **Las imágenes principales cargan tarde y sin tamaño.** La función que pinta las imágenes pone siempre `loading="lazy"` y no indica ancho ni alto. Se usa también para la foto de la portada y la de la cabecera de cada playa. | `scripts/paginas.ts:177` (`img`), usada en `:225` y `:342` | Retrasa la imagen más grande de la primera pantalla (LCP) y la página salta al cargar (CLS). | Un parámetro para las imágenes principales: sin `lazy`, con `fetchpriority="high"`, `width` y `height`. | Manual (rendimiento) |
| M4 | **Brillo y cristal.** Sombra azul brillante en el botón principal, fondo esmerilado en las pestañas y en el botón claro, y botones en forma de píldora. | `src/estilos.css:211` (sombra), `:220`, `:985`, `:1778` (`backdrop-filter`) | Son efectos decorativos de plantilla y chocan con los colores planos que pediste. | Quitar la sombra y usar fondo sólido en `.pestanas` y `.boton--claro`. | Hallmark + Impeccable detect |
| M5 | **Enlaces repetidos y con flecha.** La portada tiene cuatro «Verlo en el Confital →» iguales, y hay flechas pegadas al texto («Explora los resultados ↓»). | `scripts/paginas.ts:274`, `:315`; `config/playas/confital/historia.html:13` | Con lector de pantalla son cuatro enlaces que suenan igual. La flecha pegada es otra marca de plantilla. | Que cada enlace diga su destino («Ver el mapa de zonas del Confital») y sin flecha. | Hallmark + manual |
| M6 | **Tableta (768 px).** Una cifra queda sola en la segunda fila, las pestañas se cortan sin indicar que hay más, y la ficha con 5 cifras queda apretada. | `src/estilos.css:2194` y `:2370` (`.cifras`), `:1778` (`.pestanas`). Capturas `*-768.png` | Las tabletas son habituales en reuniones. | Rejilla de 2 columnas entre 600 y 1024 px. En las pestañas, dejar asomar la siguiente para que se vea que hay más. | Manual |
| M7 | **Las imágenes de «Cómo se suma una playa» no explican nada.** El paso 1 es una rejilla de puntos y el paso 3 una captura recortada del panel. | `src/paginas/portada/pagina.html:58-74` (`medimos.webp`, `publica.webp`) | Es el bloque que le cuenta el servicio a un político, y las imágenes no ayudan a entenderlo. | Una foto real del trabajo de campo (conteo o encuesta en la playa) y una captura legible del informe mensual. | Impeccable critique |
| M8 | **«Dato simulado: esta playa es una demostración.»** se repite debajo de cada cifra. | `scripts/paginas.ts:170` | Es ruido y diluye el aviso. | Una sola línea encima del bloque de cifras; el aviso de la cabecera ya existe. | Manual |
| M9 | **Tamaños mínimos.** Los enlaces de la cabecera miden 33–39 px de alto (se recomiendan 44). La atribución de las fotos va a 11,2 px y toca el borde en móvil. | `src/estilos.css:265-271`, `:314`, `:323` (`.cab__menu a`); `:499` (`.atribucion`) | No es un fallo de WCAG 2.1 AA (44 px es nivel AAA), pero la web se usa en la playa, con una mano y al sol. | Relleno vertical de 12 px en el menú; atribución a 12–13 px con margen. | Manual |
| M10 | **La tabla de conteos por horas tiene 30 columnas** y en móvil casi todas quedan fuera de la pantalla. | `src/paginas/historia/conteos.ts:129` | En móvil no se puede leer la evolución del día. | En móvil, un gráfico de línea o la tabla girada (horas en filas). | Manual |
| M11 | **El mapa no tiene plan B.** Depende del servicio de fotos aéreas de GRAFCAN y no hay alternativa si falla. | Mapa de la historia (`src/web/mapa-gl.ts`, MapLibre con las teselas de GRAFCAN) | Si GRAFCAN va lento en plena demo, el mapa sale en blanco. | Una imagen fija de respaldo para la vista inicial (ya hay fotos aéreas) y un aviso si fallan las teselas. | Manual |
| M12 | **El resumen del panel no tiene jerarquía:** tres bloques azules iguales y muy saturados, sin que destaque lo urgente. | `src/paginas/gestion/gestion.css:211` (`.ges-cifra`). Captura `gestion-dentro-1440-completa.png` | Quien entra tiene que ver primero lo que necesita atención (avisos pendientes). | Destacar solo «pendientes» y dejar el resto en neutro. | Manual |

### Bajo

| # | Problema | Dónde | Por qué importa | Arreglo propuesto | Herramienta |
|---|---|---|---|---|---|
| B1 | `/informe/` sin parámetros muestra «No hay configuración de la playa «»»; sin mes, «Invalid Date». | `src/datos/playas.ts:14`; `src/paginas/informe/main.ts`. Capturas `informe-375.png`, `informe-768.png` | Basta un enlace mal copiado para que aparezca un error en inglés. | Si faltan datos, mostrar la lista de playas y meses disponibles. | Manual |
| B2 | Si falta la configuración, el panel lo explica en lenguaje técnico («falta la dirección de la base (SUPABASE_URL…)»). Hoy no se ve en la web publicada. | `src/paginas/gestion/main.ts:33` | Si alguna vez pasa, lo leería un técnico del Ayuntamiento. | «El panel no está disponible ahora mismo», y el detalle técnico solo en la consola. | Manual |
| B3 | La encuesta abre con un sobretítulo redundante («Las Palmas de Gran Canaria · Gran Canaria»). | `src/paginas/encuesta/main.ts:96` | Ocupa la primera línea sin aportar nada. | Quitarlo o dejar solo el nombre de la playa. | Manual |
| B4 | El panel de datos se titula «Panel de datos» y lo importante va en el sobretítulo. «Voces escuchadas» suena a eslogan. | `src/paginas/panel/pagina.html:22`; `src/paginas/panel/definicion.ts:134` | El titular es lo que se lee; aquí no dice nada. | Titular con la playa y el periodo; «respuestas» en lugar de «voces escuchadas». | Impeccable critique |
| B5 | Palabras sueltas al final de algunos titulares: la encuesta y el panel de gestión no usan `text-wrap: balance`, que sí usa la hoja principal. | `src/paginas/encuesta/encuesta.css`, `src/paginas/gestion/gestion.css` (frente a `src/estilos.css:71-75`) | Es un detalle de acabado. | Añadir `text-wrap: balance` a los titulares de esas dos hojas. | Manual |
| B6 | CSS muerto: `.punto-vivo`, con una animación infinita sin alternativa para quien pide menos movimiento. | `src/estilos.css:1729-1745` | No se usa, pero si alguien lo reutiliza hereda el problema. | Borrarlo. | Manual |
| B7 | El logo es una imagen pequeña con el texto «GEOLAB CONFITAL» ilegible. | `src/paginas/cabecera.html:5` (`img/logo-128.webp`) | La marca es provisional, pero en la cabecera se ve un borrón. | Cuando haya marca, un SVG con el texto como texto; hasta entonces, solo el nombre en tipografía. | Manual |
| B8 | El tono de la mascota «Confi» en la propuesta de carteles. | `src/estilos.css:827` (`.confi-dice`), carteles de la historia | Es cercano para la ciudadanía y puede sonar poco serio ante la administración. | Es una decisión tuya. | Impeccable critique |

## Señales de web hecha con IA

Ninguna es un fallo por sí sola. Juntas hacen que el armazón parezca de plantilla, aunque el contenido es claramente propio. Van ordenadas de más a menos visibles.

1. **Sobretítulos en mayúsculas espaciadas** encima de cada titular. Ejemplos: `.sobretitulo`, `src/estilos.css:127-134`, y 6 sitios más (A7).
2. **La anatomía de landing en la portada:** portada oscura, cuatro tarjetas iguales, tres pasos numerados, banda azul de llamada y pie de tres columnas (A7).
3. **Filas de cifras idénticas:** número grande azul, frase gris, misma tarjeta (ficha, `scripts/paginas.ts:146-170`; resumen del panel, `gestion.css:211`).
4. **Monedas azules numeradas** en las tarjetas de la portada.
5. **Titulares de discurso:** frases cortas con punto final, a tamaño enorme y con la letra muy apretada (`letter-spacing` -0,045em). Ejemplos: «Una costa bajo presión.» (`historia.html:22`), «Tres filtros para una cifra.» (`:125`), «Lleno no significa incómodo.» (`:285`), «Pero un número no lo dice todo.» (`:255`).
6. **Segunda línea del titular en otro color:** `<span class="azul-claro">¿Cómo se siente la gente?</span>` (`historia.html:255`).
7. **Cadenas con punto medio:**
   - «Primera investigación · Cuánta gente cabe · 2024–2025» (`historia.html:106`, y su pareja en `:254`);
   - «Estudio completo · 2024–2026» (`scripts/paginas.ts:174`);
   - «La Isleta · Las Palmas de Gran Canaria» (ficha);
   - «Las Palmas de Gran Canaria · Gran Canaria» (`encuesta/main.ts:96`).
8. **Flechas pegadas a los enlaces:** «Verlo en el Confital →», «Explora los resultados ↓» (M5).
9. **Inter con los grises y colores de serie de Tailwind** (M2).
10. **Brillo azul bajo el botón principal y fondos esmerilados** (M4).
11. **Botones en píldora** y tarjetas con radio de 20 px, sombra doble difusa y borde finísimo, todo a la vez (`src/estilos.css:28`, `--radio` y `--sombra`).
12. **Todo aparece al hacer scroll,** con subida palabra a palabra en los titulares (A3).

En los textos **no hay** cifras ni testimonios inventados, los datos simulados están avisados y el tono es natural. Las señales están en el diseño, no en lo que se dice. La excepción son los titulares de la señal 5.

## Quick wins (menos de 15 minutos cada uno)

| Cambio | Arregla | Tiempo |
|---|---|---|
| Anillo de foco blanco sobre fondos oscuros y azules, y `outline` en los puntos del mapa | C1 | 10 min |
| Excluir `.rep-archivo` de la regla `input[type="file"]` | A4 | 5 min |
| Imágenes principales sin `lazy`, con `fetchpriority` y tamaño | M3 | 15 min |
| Ocultar `data-revelar` solo con `html.js` y mostrarlo todo al imprimir | A3 | 10 min |
| Sobretítulos en minúscula normal y sin espaciado | A7 | 5 min |
| Quitar el brillo del botón principal y el esmerilado | M4 | 5 min |
| Rejilla de cifras a 2 columnas en tableta | M6 | 10 min |
| Una sola línea de «Dato simulado» | M8 | 5 min |
| Poner el mes real en el enlace del informe | C2 (e) | 5 min |
| Mensaje del panel sin jerga | B2 | 5 min |
| Borrar `.punto-vivo` | B6 | 2 min |
| **Con tu OK sobre los textos:** quitar «Participa» de la cabecera hasta B-04; cambiar «se publican solos», «unos 3 minutos» y la banda «Muy pronto / ¿Has estado…?» en las playas simuladas | C2 | 15 min |

## Capturas

Están en `auditoria-capturas/` (82 archivos).

- **`<página>-<375|768|1440>.png`:** la primera pantalla a cada ancho (375×812, 768×1024 y 1440×900).
- **`<página>-<ancho>-completa.jpg`:** la página entera. Las páginas son portada, proyecto, informe, gestion, confital, confital-datos, confital-encuesta, alcaravaneras, alcaravaneras-datos, ejemplo y ejemplo-reportar.
- **Historia del estudio:** la captura de página entera salía rota por los elementos fijos, así que se sustituyó por recorridos pantalla a pantalla. Son `confital-estudio-1440-recorrido.jpg`, `confital-estudio-375-recorrido.jpg` y `alcaravaneras-estudio-1440-recorrido.jpg`, más `confital-estudio-1440-secciones-finales.jpg`.
- **Foco del teclado:** `foco-banda-azul.png` (no se ve) y `foco-portada-oscura.png` (se ve poco).
- **Panel de gestión por dentro:** `gestion-entrar-*.png` y `gestion-dentro-*-completa.png`, hechas con una base **simulada** en el propio ordenador (como las pruebas del proyecto; no se conectó a Supabase). Las `gestion-375/768/1440` del recorrido general muestran «no configurado» porque esa compilación local no tenía la dirección de la base; la web publicada no tiene ese problema.
- **Informe:** `informe-1440.png` es el informe bueno (`?playa=confital&mes=2026-04`). Las demás `informe-*` muestran el error de abrir `/informe/` sin datos (B1).

## Apéndice: método y puntuaciones

**Cómo se ha revisado.**
- Compilación local servida con Vite y recorrida con Playwright (Chrome) a 375, 768 y 1440 px.
- Accesibilidad automática con axe-core (WCAG 2.1 A y AA): 0 fallos en todas las páginas a 375 y 1440.
- Contraste del foco medido sobre las capturas.
- Peso medido en el navegador, a 375 px y comprimido:

| Página | Primera pantalla | Página entera |
|---|---|---|
| Portada | 411 KB | 652 KB |
| Ficha de playa | 176 KB | 350 KB |
| Panel de datos | 138 KB | — |
| Historia | 269 KB | ~1.060 KB |
| Encuesta | 86 KB | — |
| Avisos | 74 KB | — |
| Gestión | 129 KB | — |

Las fuentes pesan 47 KB. El mapa (MapLibre, 294 KB) solo se carga en la historia.

**Lo que ya está bien:**
- enlace para saltar al contenido;
- un estilo de foco común, aunque falla en fondos oscuros;
- `lang="es"`;
- textos alternativos;
- movimiento reducido respetado en las apariciones;
- sin desbordamientos salvo en los avisos;
- fotos aéreas reales y mapa por zonas hecho a medida;
- márgenes de error a la vista;
- privacidad explicada;
- encuesta y avisos con botones grandes y formularios limpios.

**Impeccable 4.13.1** (contexto en `PRODUCT.md`, escrito para esta auditoría a partir de tu encargo).
- `audit`: 13/20, «aceptable». Accesibilidad 3, rendimiento 3, tema 2, adaptación a pantallas 3 e integridad 2.
- `critique`: 27/40 en las heurísticas de Nielsen, «aceptable».
- ⚠️ La crítica se hizo en un solo contexto, sin los dos subagentes que prevé la herramienta: en esta sesión solo se lanzan si los pides. Las preguntas finales de la crítica se omitieron porque el encargo pedía un informe.
- Veredicto: el contenido y las imágenes son específicos; el armazón (maquetación, tipografía, elementos de interfaz) es intercambiable con cualquier web del sector.
- Telemetría desactivada nada más instalar.

**Hallmark 2.0.0** (`sloplint`, género «modern-minimal», deducido).
- Lectura: el propósito y la acción están claros. Funcionan las fotos aéreas, el mapa por zonas, los márgenes de error, el lenguaje llano y la sobriedad del panel. Suena a generado lo que lista la sección de señales. Está roto: el foco, el contenido oculto en reposo, el desbordamiento de los avisos y las imágenes principales en diferido.
- Profundidad recomendada:
  - pulido para las señales y los fallos;
  - reestilo para el sistema de tipografía y color;
  - rediseño solo para la anatomía de la portada y la longitud de la historia.

**Falsos positivos descartados:**
- Impeccable marcó «jerarquía tipográfica plana» en las plantillas sin rellenar.
- Hallmark marcó:
  - «no hay `:focus-visible`» en las plantillas (sí lo hay, en `estilos.css:90`);
  - el enlace para saltar al contenido;
  - el gráfico fijo de la historia (es intencionado);
  - la raya en rangos como «2024–2026», que es la tipografía correcta en español;
  - sus reglas de casa 24b, 48 y 20.
- En las capturas del panel con base simulada, un desplegable vacío se debe a la simulación, no a la web.
- Las teselas de GRAFCAN «fallidas» son las que el mapa cancela al moverse.
