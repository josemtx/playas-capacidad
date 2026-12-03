# Textos propuestos (pendientes de tu OK)

Cambios de texto visible que salen del rediseño. Solo están aplicados los que lo dicen en su título; en el resto, la web sigue diciendo lo de la columna «Texto actual» hasta que digas cuáles sí. El número entre corchetes es el de la auditoría (`AUDITORIA.md`).

**Fuera de esta lista, por decisión tuya:** los textos del punto C2 se quedan como están («Participa», «Los resultados se publican solos», «Son unos 3 minutos», la banda «¿Has estado en…?» y «Informe del último mes»).

## Fase 1 — Fallos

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
