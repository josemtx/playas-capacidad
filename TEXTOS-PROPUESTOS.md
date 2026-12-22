# Textos propuestos (pendientes de tu OK)

Cambios de texto visible que salen del rediseño. Solo están aplicados los que lo dicen en su título; en el resto, la web sigue diciendo lo de la columna «Texto actual» hasta que digas cuáles sí. El número entre corchetes es el de la auditoría (`AUDITORIA.md`).

**Fuera de esta lista, por decisión tuya:** los textos del punto C2 se quedan como están («Participa», «Los resultados se publican solos», «Son unos 3 minutos», la banda «¿Has estado en…?» y «Informe del último mes»).

## Fase 1 — Fallos

Aplicados en la fase 4: tomé tu «apruebo los textos» del 3 dic 2026 como OK también a estos dos, que seguían pendientes. Si no era así, se deshacen en un momento.

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 1 | Panel de gestión cuando falta la configuración [B2] (`src/paginas/gestion/main.ts:33`) | «El panel no está configurado: falta la dirección de la base (SUPABASE_URL y SUPABASE_CLAVE_PUBLICA al compilar).» | «El panel no está disponible ahora mismo.» (el detalle técnico, solo en la consola del navegador) | Si alguna vez pasa, lo lee un técnico del Ayuntamiento, no quien programa la web. |
| 2 | Mapas de la historia cuando GRAFCAN no responde [M11] (`src/web/mapa-gl.ts`, `vigilarOrto`) | *(ninguno: el mapa muestra la foto fija de respaldo sin decir nada)* | Un aviso pequeño sobre el mapa: «Foto aérea de respaldo: el servicio de GRAFCAN no responde ahora mismo.» | Explica por qué la foto se ve más borrosa de lo normal. |

## Fase 3 — Señales de IA

### Ya hechos, porque el plan los pedía (dime si alguno no te gusta y lo deshago)

No cambia ninguna palabra; solo signos.

| Dónde | Antes | Ahora | Motivo |
|---|---|---|---|
| Portada, «Qué obtiene cada playa» (`scripts/paginas.ts`) | «Verlo en el Confital →» | «Verlo en el Confital» (subrayado) | Flecha pegada al enlace [señal 8] |
| Ficha, tarjetas de los apartados (`scripts/paginas.ts`) | «… →» | sin flecha (subrayado) | Ídem |
| Historia, portada (`historia.html:13`) | «Explora los resultados ↓» | «Explora los resultados» | Ídem |
| Ficha, lugar (`scripts/paginas.ts`) | «La Isleta · Las Palmas de Gran Canaria» | «La Isleta, Las Palmas de Gran Canaria» | Cadena con punto medio [señal 7]; en un lugar lo normal es la coma |
| Historia, portada (`historia.html:9`) | «La Isleta · Las Palmas de Gran Canaria» | «La Isleta, Las Palmas de Gran Canaria» | Ídem |
| Fichas sin historia propia, encuesta e informe | «Las Palmas de Gran Canaria · Gran Canaria» | «Las Palmas de Gran Canaria, Gran Canaria» | Ídem |
| Etiqueta de la playa con estudio (portada y ficha) | «Estudio completo · 2024–2026» | «Estudio completo, 2024–2026» | Ídem |

Las flechas que indican hacia dónde se va («← Todos los conflictos» y «← anterior / siguiente →» en los paneles de la ruta) se quedan: ahí la flecha dice algo.

### Titulares de discurso [señal 5] y sobretítulos encadenados [señal 7] — aprobados y aplicados (3 dic 2026)

Todos están en `config/playas/confital/historia.html` salvo el último. Los titulares de discurso son frases cortas con punto final y a tamaño enorme. En castellano los títulos no llevan punto final, y un titular que dice qué muestra la sección se entiende mejor que un eslogan.

**Opción mínima, si prefieres no reescribir:** quitar solo el punto final de los titulares 3 a 11 y dejar el resto como está.

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 3 | Por qué este estudio (`:21-22`) | Sobretítulo «Por qué este estudio» y titular «Una costa bajo presión.» | Titular «Por qué se estudian las playas de la ciudad», sin sobretítulo | Dice de qué va la sección (lo cuenta la entradilla) y el sobretítulo ya no hace falta |
| 4 | Línea del tiempo (`:31-32`) | «De la pregunta a GeoLab» y «Dos años de trabajo de campo.» | Titular «Dos años de trabajo de campo», sin sobretítulo | Sin punto final; el sobretítulo usa el nombre provisional |
| 5 | Primera investigación (`:106-107`) | «Primera investigación · Cuánta gente cabe · 2024–2025» y «¿Cuánta gente cabe en el Confital?» | Sobretítulo «Primera investigación, 2024–2025»; el titular, igual | «Cuánta gente cabe» repite el titular, y se quita la cadena de puntos |
| 6 | El embudo (`:124-125`) | «Un ejemplo: la pasarela de madera» y «Tres filtros para una cifra.» | Titular «Tres filtros para calcular cuánta gente cabe»; el sobretítulo, igual | Dice para qué son los filtros |
| 7 | Conteos (`:170-171`) | «¿Se supera esa capacidad?» y «Contando personas, una a una.» | Titular «¿Se supera esa capacidad?», sin sobretítulo | La pregunta es lo que responde la sección; que se contó a mano ya lo dice la entradilla |
| 8 | Área de reposo (`:231-232`) | «El área de reposo» y «Algunos días, se supera el límite.» | Titular «Algunos días se supera el límite del área de reposo», sin sobretítulo | Un solo título informativo en vez de dos piezas |
| 9 | Segunda investigación (`:254-255`) | «Segunda investigación · Cómo se siente la gente · 2025–2026» y «Pero un número no lo dice todo. / ¿Cómo se siente la gente?» (la segunda línea, en otro color) | Sobretítulo «Segunda investigación, 2025–2026»; titular «¿Cómo se siente la gente en el Confital?», todo del mismo color | Señales 5, 6 y 7. La idea de «un número no lo dice todo» ya la abre la entradilla («Que se supere la capacidad no significa…») |
| 10 | Quién viene (`:268-269`) | «Un espacio de barrio.» | «Un espacio de barrio» | Solo el punto final (no propongo otro texto para no afirmar nada que no esté en los datos) |
| 11 | Lo más destacado (`:284-285`) | «Lleno no significa incómodo.» | «Aunque se supere la capacidad, la mayoría está cómoda» | Lo dice la entradilla; el titular pasa de eslogan a conclusión |
| 12 | Mapa de conflictos (`:297`) | Sobretítulo «Mapa de conflictos · Lo que la gente señaló» | «Mapa de conflictos» | Sin cadena; lo de «lo que la gente señaló» ya lo explica la entradilla |
| 13 | Propuesta (`:313`) | Sobretítulo «Propuesta · Una ruta con carteles de Las Coloradas al Confital» | «Propuesta: una ruta con carteles de Las Coloradas al Confital» | Sin cadena |
| 14 | Carteles (`:331-332`) | «Así serían los carteles.» | «Así serían los carteles» | Solo el punto final |
| 15 | Pasos del embudo (`:135`, `:140`, `:147`) | «Filtro 1 · El espacio», «Filtro 2 · El tiempo y el terreno», «Filtro 3 · Los servicios» | «Filtro 1: el espacio», «Filtro 2: el tiempo y el terreno», «Filtro 3: los servicios» | Sin cadena |
| 16 | Fichas sin historia propia (`src/paginas/ficha/pagina.html:99`) | «Algunos resultados de la última encuesta.» | «Algunos resultados de la última encuesta» | Solo el punto final |

## Fase 4 — Textos nuevos de las maquetas (aprobados el 3 dic 2026, con la dirección A: aplicados los #17–26; los #27–32 eran de B y no se usan)

Solo hacen falta los de la dirección que elijas. Las cifras son las que ya publica la web; lo nuevo son las frases que las presentan. Los textos que las maquetas copian tal cual de la web no aparecen aquí.

### En las dos direcciones

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 17 | Historia, entradilla de la portada | La entradilla larga de la portada de la historia | «Dos investigaciones han medido cuánta gente puede acoger y cómo se siente quien la visita. Aquí están sus resultados.» | Más corta, para que «Qué hemos encontrado» entre en la primera pantalla [A2] |
| 18 | Historia, bloque nuevo «Qué hemos encontrado» [A2] | *(no existe)* | «83 personas caben a la vez en el área de reposo, y algunos días de mucha gente se superan.» / «74 % de quienes respondieron siente que hay espacio de sobra; lo que más pide son servicios.» / «10 problemas localizados junto a quienes la visitan, cada uno con su estado.» Enlaces: «Cuánta gente cabe», «Cómo se siente la gente», «Mapa de conflictos» | Lo que convence, al empezar y con un enlace a su capítulo |
| 19 | Historia, nota de fuentes del bloque anterior | *(no existe)* | «Fuentes: TFG (ULPGC, 2025), TFM (Universidad de Zaragoza, 2026), 174 encuestas y conteos de diciembre de 2024 a octubre de 2025.» | Las cifras, con su origen al lado |
| 20 | Portada, paso 1 de «Cómo se suma una playa» (texto alternativo de la imagen nueva) | *(otra imagen)* | «Las ocho zonas del Confital dibujadas sobre la foto aérea, cada una de un color» | Imagen nueva [M7] |
| 21 | Portada, paso 3 (texto alternativo de la imagen nueva) | *(otra imagen)* | «El resumen del informe mensual del Confital: cada porcentaje con su intervalo y su número de respuestas» | Ídem |

### Solo en A, «El Confital como prueba»

| # | Dónde | Propuesto | Motivo |
|---|---|---|---|
| 22 | Portada, bloque del Confital [A1] | «El Confital, la primera playa estudiada (2024–2026)» / «¿Se supera la capacidad del Confital?» / «Algunos días, en el área de reposo.» / «En los días de más gente se superan las 83 personas que caben a la vez en el área de reposo. Cada zona tiene su propio límite:» / enlace «Ver las ocho zonas» | Una respuesta para la playa entera; las zonas, debajo y con su nombre |
| 23 | Portada, cifra de entradas | «personas entraron el día con más gente, a lo largo de todo el día» (hoy: «… el día con más gente») | Que nadie lo lea como «1.250 a la vez» y lo compare con las 83 |
| 24 | Portada, pie de la foto del proyecto | «Presentación del estudio en el Foro de la Microárea Ecoturística de Las Canteras, marzo de 2026.» | La foto real sustituye a la banda azul |
| 25 | Historia, cronología plegada | Tres hitos a la vista («Primera investigación: ¿cuánta gente cabe?», con «Trabajo de Fin de Grado, con conteos a mano de diciembre de 2024 a octubre de 2025.»; «Segunda investigación: ¿cómo se siente la gente?», con «Trabajo de Fin de Máster, con encuestas en la playa.»; «Publicación científica», con «En Journal of Outdoor Recreation and Tourism.») y el botón «Ver los 12 hitos» | [A2] |
| 26 | Historia, frase tras los hallazgos | «Y una propuesta: una ruta de 7,3 km con dos recorridos y 20 paneles.» y el enlace «Ver la propuesta» | La cuarta cifra, más discreta |

### Solo en B, «Informe público»

| # | Dónde | Propuesto | Motivo |
|---|---|---|---|
| 27 | Portada, ficha [A1] | «El Confital, en tres respuestas» con «2024–2026» debajo / «¿Se supera su capacidad?» → «Algunos días, en el área de reposo, donde caben 83 personas a la vez.» / «¿Cómo se siente quien la visita?» → «El 74 % siente que hay espacio de sobra.» con «174 respuestas; con su margen de error, entre el 67 y el 80 %.» / «¿Qué falla?» → «10 problemas localizados en el mapa, cada uno con su estado.» / «Fuentes: TFG (ULPGC, 2025) y TFM (Universidad de Zaragoza, 2026).» | Una respuesta para la playa entera |
| 28 | Portada, «Qué obtiene cada playa» | Entradilla: «Cuatro respuestas, con datos y en lenguaje claro. Al lado, cómo salieron en el Confital.» Cabeceras «Cada playa obtiene» y «En el Confital». Cifras: «83 personas a la vez en el área de reposo; 34 en la zona de surf intermareal.», «174 respuestas y el 74 % siente que hay espacio de sobra.», «10 problemas localizados en el mapa, cada uno con su estado.», «7,3 km de ruta, con dos recorridos y 20 paneles.» Enlaces «Ver las ocho zonas», «Ver la encuesta», «Ver el mapa», «Ver la propuesta» | La promesa, con la cifra que la demuestra al lado [A7] |
| 29 | Portada, el proyecto | «El método, publicado», el título del artículo entre comillas, «Journal of Outdoor Recreation and Tourism, 2026.» y «Leer el artículo» | El artículo como prueba, en vez de la banda azul |
| 30 | Historia, cuarta fila de los hallazgos | «7,3 km de ruta propuesta, con dos recorridos y 20 paneles.» y «Ver la propuesta» | [A2] |
| 31 | Historia, cronología por años | Los 12 hitos en una línea cada uno, agrupados en 2024, 2025 y 2026 (con «(hasta octubre de 2025)» y «(hasta marzo de 2026)» en los dos que duran meses), y el botón «Leer cada hito con sus detalles» | [A2] |
| 32 | Historia, arranque del capítulo 1 | «83» en grande con «personas a la vez en el área de reposo» | [A7] |

## Fase 4 — Textos que han salido al montar la dirección A en la web (aprobados el 3 dic 2026, también lo que desaparece)

| # | Dónde | Texto | Motivo |
|---|---|---|---|
| 33 | Portada, texto alternativo de la foto aérea grande | «El Confital desde el aire, con sus zonas de estudio dibujadas encima, cada una de un color» | Imagen nueva |
| 34 | Portada, pie de la foto aérea | «**El Confital**, en La Isleta. Ortofoto: GRAFCAN – Gobierno de Canarias (CC BY 4.0)» | Sustituye al «El Confital, la primera playa estudiada (2024–2026)» del #22: encima del título habría sido un sobretítulo más, justo lo que la auditoría pide quitar. El pie dice qué playa es y da el crédito obligatorio de la foto |
| 35 | Portada, etiquetas sobre la foto | El nombre de cada zona (el de la configuración) y «83 a la vez», «24 a la vez», «34 a la vez» | Las cifras, encima de su sitio |
| 36 | Portada, bloque del Confital | La nota del 74 %: «174 respuestas; con su margen de error, entre el 67 y el 80 %.» (la de la maqueta B) y el botón «Leer la historia del Confital» | Cada porcentaje, con su margen de error, como en el informe |
| 37 | Historia, texto alternativo de la foto que abre el capítulo de la propuesta | «El Confital desde la montaña de La Isleta: los caminos bajan por la ladera hasta la playa, con la ciudad y el puerto al fondo» | La foto ya estaba en la carpeta de la propuesta; ahora abre el capítulo |

### Textos que desaparecen

| Dónde | Texto | Por qué |
|---|---|---|
| Página de la playa, primera cifra | «24 personas a la vez caben hoy en la pasarela de madera» y su nota «Con más servicios, cabrían hasta 94.» | Ahora abre la respuesta para la playa entera (#22) con sus tres zonas, y la pasarela es una de ellas (24). Lo de «con más servicios» sigue en la historia, en el deslizador del capítulo 1 |
| Historia, portada | La primera frase de la entradilla («En la península de La Isleta…») y el botón «Explora los resultados» | #17: la ficha «Qué hemos encontrado» ya lleva a cada capítulo |

## Fase 5 — Verificación

### Aplicado (no se ve; solo lo oye quien usa lector de pantalla)

| # | Dónde | Texto | Motivo |
|---|---|---|---|
| 38 | Portada, los cuatro enlaces «Verlo en el Confital» | Con lector de pantalla suenan «Verlo en el Confital: cuánta gente cabe», «…: qué opina quien la visita», «…: qué se puede mejorar» y «…: qué proponemos». En pantalla no cambia nada | M5: eran cuatro enlaces que sonaban igual |

### Aprobados y aplicados (3 dic 2026)

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 39 | Panel de datos, cabecera [B4] | Sobretítulo «Qué opina quien la visita» y título «Panel de datos» | Título «Qué opina quien visita el Confital» (o «las Alcaravaneras»), sin sobretítulo | El título es lo que se lee, y «Panel de datos» no dice nada |
| 41 | Panel de datos, primera cifra [B4] | «174 voces escuchadas» | «174 respuestas» | «Voces escuchadas» suena a eslogan; la página de la playa ya dice «personas han contado cómo la viven» |
| 40 | Encuesta, primera línea [B3] | «Las Palmas de Gran Canaria, Gran Canaria» | Quitarla: el nombre de la playa ya está en la cabecera y en el título | Ocupa la primera línea sin aportar nada |

## Panel de gestión: estructura nueva (10 dic 2026)

Ningún texto visible cambia; solo se añade, donde ahora sale la foto aérea, su crédito obligatorio (el mismo que en el resto de la web).

### Aplicado (no se ve; solo lo oye quien usa lector de pantalla)

| # | Dónde | Texto | Motivo |
|---|---|---|---|
| 42 | Panel de gestión, plano de un reporte o conflicto sin sitio exacto | «Plano de El Confital con su zona resaltada: Pasarela de madera» | Antes, sin sitio exacto no había plano; ahora resalta la zona |

### Aprobado y aplicado (11 dic 2026)

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 43 | Panel de gestión, conflictos, cuando no hay ninguno | (nada: la vista sale vacía) | «No hay conflictos.» | Reportes y lugares ya lo dicen cuando están vacíos |

## «Actualizado el…» en el panel de datos (15 dic 2026)

### Aprobado y publicado (22 dic 2026)

Solo sale con una campaña en curso: hoy no se ve en ninguna página publicada (el estudio del Confital y la demostración de las Alcaravaneras están cerradas). Se ve en `npm run demo`.

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 47 | Panel de datos, debajo del periodo de la encuesta | (nada) | «Actualizado el 15 de diciembre de 2026. Cada cifra se pone al día cuando suma 10 respuestas nuevas.» | Aprobado el 2/12 (decir de cuándo es cada cifra). Una sola línea en vez de una por tarjeta: la misma fecha en cada una sería ruido. La segunda frase explica por qué una cifra puede no moverse aunque lleguen respuestas |

## Frases calculadas del panel de datos (#22 del handoff, 15 dic 2026)

El panel escribe solas unas 40 frases con las cifras de cada playa (`src/paginas/panel/definicion.ts`). He sacado todas con los datos del Confital (C) y de las Alcaravaneras (A). La mayoría dicen solo cifras y valen para cualquier playa. Estas suponen algo que no siempre es verdad.

**#48 a #60: aprobados por Jose y aplicados (15 dic 2026).** #61 y #62, pendientes de Adrián.

### Ya fallan en la web publicada (panel de las Alcaravaneras)

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 48 | Cómo usa el espacio › Qué hacen | C: «67 % viene, sobre todo, a pasear.» · A: «44 % viene, sobre todo, a solárium.» | ««Pasear» es la actividad principal más común (67 %).» | La frase solo funciona si la actividad es un verbo |
| 49 | Cruces › Cómo llegan, según la frecuencia | A: «…quien viene una vez al año o menos, en –.» | Si ese grupo no llega a 10 respuestas, la frase acaba en la primera parte: «Quien viene a diario llega a pie en 57 % de los casos.» | El grupo no tiene datos y sale un guion |
| 50 | Cruces › Espacio, según la zona | A: «…frente al 62 % en la canchas deportivas.» | «…en las canchas deportivas.» | Falta el artículo de esa zona en la configuración de la playa de demostración (`capacidad.json`, `articulo`) |
| 51 | Por qué viene › Qué valoran | C: «La tranquilidad lo es todo: 65 % la elige como lo más valioso.» · A: «…lo es todo: 34 %…» | ««Tranquilidad» es lo que más valoran (65 %).» (como la de «Cómo conocieron») | «Lo es todo» exagera, y con 34 % es falso. Además el «La» solo vale con palabras femeninas |
| 52 | Quién viene › Barrios | A: «Alcaravaneras es, con diferencia, el barrio que más visitantes aporta (28 personas).» | «Alcaravaneras es el barrio que más visitantes aporta (28 personas).» | «Con diferencia» no se comprueba: en A el segundo tiene 23. En C sí se cumple (29 frente a 12) |
| 53 | Cómo se siente › Cuánta gente sentían | A: «Solo 31 % percibía mucha o demasiada gente.» | «31 % percibía mucha o demasiada gente.» | «Solo» es un juicio: un 31 % ya no es poco |

### Hoy cuadran en el Confital, pero pueden fallar con otros datos

| # | Dónde | Texto actual (C) | Propuesto | Motivo |
|---|---|---|---|---|
| 54 | Quién viene › Sexo | «Responden algo más hombres (57 %) que mujeres (43 %).» | «57 % son hombres y 43 %, mujeres.» (primero el grupo mayor) | «Algo más» supone que la diferencia es pequeña |
| 55 | Cómo se siente › Qué haría | «43 % se quedaría igualmente; solo 3 % no volvería.» | «43 % se quedaría igualmente y 3 % no volvería.» | Igual que el #53 |
| 56 | Cómo se siente › Cómo veían la playa | «73 % la veía en un nivel ideal; solo 9 %, con más gente de la que desearía.» | «73 % la veía en un nivel ideal y 9 %, con más gente de la que desearía.» | Igual que el #53 |
| 57 | Cruces › Servicios, según la edad | «Entre 31 y 45 años, 91 % cree que no son suficientes; entre los mayores de 65, 59 %.» | «Donde más echan en falta servicios es entre 31 y 45 años (91 %); donde menos, entre los mayores de 65 (59 %).» (los dos grupos, calculados) | Los dos grupos están elegidos a mano mirando el Confital. En A, los mayores de 65 son los que más los echan en falta (84 %) y la frase no lo dice |
| 58 | Cruces › Estancia, según de dónde vienen | «Entre quienes viven en la ciudad, … entre los turistas internacionales, 74 %…» | «Entre quienes viven en el municipio, …», y la parte de los turistas internacionales solo si hay 10 respuestas | No todas las playas están en una ciudad, y sin ese grupo saldría «–» (como el #49) |
| 59 | Cruces › Saturación, según la hora | «Al mediodía es cuando más gente percibe mucha o demasiada gente: 18 %.» | «Al mediodía es cuando más personas percibían mucha o demasiada gente: 18 %.» | «Gente… gente» |
| 60 | Quién viene › Otros municipios | «Telde, Arucas y Santa Brígida son los municipios que más visitantes aportan.» | Igual. Con uno solo: «Telde es el municipio que más visitantes aporta.» | Con uno solo saldría « y Telde son…» |

### Para decidir con Adrián

| # | Dónde | Texto actual (C) | Duda |
|---|---|---|---|
| 61 | Cómo usa el espacio › A qué hora vinieron | «La mañana es la franja más visitada: 51 % de las respuestas.» | Cuenta respuestas, no visitas: depende de cuándo se encuestó. Propuesta: «51 % de las respuestas se recogieron por la mañana.» (además, «La» no vale con «mediodía») |
| 62 | Cómo usa el espacio › Qué zonas usan más (título) | «Qué zonas usan más» | Lo mismo: es dónde respondió la gente, que depende de dónde se encuestó y de dónde están los carteles. ¿«Dónde respondieron»? |

Fuera de esta lista: las frases fijas del equipo (`config/playas/confital/panel.json`, solo del Confital) y la ayuda neutra que sale en los cruces sin frase («Cada barra es un grupo…»).


## Accesibilidad (15 dic 2026)

Detalle en `docs/accesibilidad.md`. Nada de esto está aplicado: espera el OK de Jose.

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 63 | Estudio del Confital › mapa de la portada (pantallas anchas) | — (no hay botón) | **Opción A**: un botón redondo sobre el mapa, abajo a la derecha, con el dibujo de pausa (❚❚) y, para lectores de pantalla, «Parar el movimiento del mapa» (al pulsarlo, ▶ y «Seguir el movimiento del mapa»). **Opción B**, sin botón ni texto: el vuelo dura 5 s y el mapa se queda quieto, sin el giro lento | WCAG 2.2.2: lo que se mueve solo más de 5 s, junto a otro contenido, debe poder pararse. Hoy vuela 9 s y después gira sin fin. Con «reducir movimiento» ya está quieto. Recomiendo la A: conserva el efecto |
| 64 | Título de la pestaña del estudio de las playas sin historia (Alcaravaneras y la de ejemplo) | «GeoLab Alcaravaneras · Las Alcaravaneras» | «Todo el detalle · Las Alcaravaneras» (como la miga de pan de esa página) | Repite el nombre y casi no se distingue del de la página de la playa («GeoLab · Las Alcaravaneras»): con varias pestañas abiertas, o con un lector de pantalla, no se sabe cuál es cuál (WCAG 2.4.2) |

## Figura del artículo (22 dic 2026)

**#65 y #66: aprobados por Jose (22 dic 2026). #67: cambiado según sus indicaciones** (todas las unidades, todas las respuestas, sin mínimo de 10). Publicados el mismo día. **#68 y #69: aprobados por Jose (22 dic 2026)**, en plural y con la comodidad porque el mismo día pidió la segunda figura. **#70 a #72: textos de esa segunda figura**, que siguen los de la primera; publicados con ella.

| # | Dónde | Texto actual | Propuesto | Motivo |
|---|---|---|---|---|
| 65 | Panel de datos del Confital › Cómo se siente › al pie de «Saturación y comodidad, zona por zona» | — | «¿Vienes del artículo científico? Aquí tienes su figura, con las últimas respuestas publicadas. Es una lámina técnica: para ver los resultados, basta con lo de arriba.» y el botón «Descargar la versión del artículo (PDF)» | Que solo la descargue quien la busca |
| 66 | Debajo del botón, al pulsarlo | — | «Comprobando si hay respuestas nuevas…» → «Descargado, con las respuestas a 22 de diciembre de 2026.» Sin conexión con la base: «Descargado, pero no se ha podido comprobar si hay respuestas nuevas: lleva las publicadas hasta el 21 de abril de 2026.» Si falla: «No se ha podido crear el PDF. Prueba otra vez dentro de un rato.» | Decir siempre de cuándo son las cifras |
| 67 | En la lámina | Las jornadas («Viernes 7 y sábado 13 de marzo de 2026 · Alta afluencia»…) y «210 personas» | «Percepción de saturación · A día 21 de abril de 2026»; columnas «Mañana», «Mediodía», «Tarde» y «Todo el día»; las 8 unidades, con sus nombres en la figura de Adrián; «Sin unidad», solo si alguien no dijo su zona; las leyendas de la figura original («Sin encuestas», «16 o más personas»…); y el pie: «174 respuestas: todas las recibidas, también donde son muy pocas. Dentro de cada círculo, cuántas personas eligieron cada opción. La encuesta del estudio no distinguía las dos zonas de surf: sus 3 respuestas están en A1. Fuente: Encuesta del estudio (30/12/2025–21/4/2026).» | Ya no va por jornadas y salen todas las respuestas |
| 68 | Panel de datos › entradilla de arriba | «Los grupos de menos de 10 respuestas no se publican, para que nadie pueda ser reconocido.» | En el Confital: «Los grupos de menos de 10 respuestas no se publican, para que nadie pueda ser reconocido, salvo en las figuras del artículo, que solo cuentan cómo de llena y de cómoda veían cada zona.» | Con las figuras, la frase ya no es cierta del todo |
| 69 | El proyecto › privacidad | «Solo publicamos resultados de conjunto: los grupos de menos de 10 respuestas no se muestran, para que nadie pueda ser reconocido.» | «Solo publicamos resultados de conjunto: los grupos de menos de 10 respuestas no se muestran, para que nadie pueda ser reconocido, salvo en las figuras del artículo científico del Confital, que solo cuentan cómo de llena y de cómoda veían cada zona.» | Lo mismo. También está en el borrador de la política de privacidad (`docs/legal/politica_privacidad.md`, §6), que aún no está publicada |
| 70 | El #65, con dos figuras | «Aquí tienes su figura, con las últimas respuestas publicadas. Es una lámina técnica: para ver los resultados, basta con lo de arriba.» y el botón «Descargar la versión del artículo (PDF)» | «Aquí tienes sus figuras, con las últimas respuestas publicadas. Son láminas técnicas: para ver los resultados, basta con lo de arriba.» y los botones «Descargar la versión del artículo: saturación (PDF)» y «Descargar la versión del artículo: saturación y comodidad (PDF)» | Hay dos láminas |
| 71 | En la segunda lámina | Las jornadas y «315 personas» | «Saturación y comodidad · A día 21 de abril de 2026»; las mismas filas y columnas que la primera; «Cómo leer cada círculo», «Mitad izquierda: saturación» y «Mitad derecha: comodidad», como en la original; debajo de cada círculo, «n = 53 · 29»; y el pie: «174 respuestas sobre saturación y 115 sobre comodidad: todas las recibidas, también donde son muy pocas. Dentro de cada círculo, cuántas personas eligieron cada opción; debajo (n), cuántas contestaron a cada pregunta. Una mitad vacía: nadie contestó a esa pregunta. …» | Igual que la primera. Los dos totales, porque no todos contestaron a la comodidad |
| 72 | En las dos láminas, el pie | «La encuesta del estudio no distinguía las dos zonas de surf: sus 3 respuestas están en A1.» | «La encuesta del estudio no distinguía las dos zonas de surf: sus respuestas están en A1.» | En la comodidad no son 3, es 1 |
