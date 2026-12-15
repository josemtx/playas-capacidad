# Accesibilidad

Norma: **WCAG 2.1, niveles A y AA**, que es lo que pide la UNE-EN 301549:2022 y, con ella, el Real Decreto 1112/2018. La declaración que se publicará está en borrador en [legal/declaracion_accesibilidad.md](legal/declaracion_accesibilidad.md).

Última revisión: **15 de diciembre de 2026**, con el navegador Chrome sobre la web compilada (`npm run build` y `vite preview`).

## Cómo se comprueba en cada cambio

| Prueba | Qué mira | Dónde |
|---|---|---|
| axe (WCAG 2.1 A y AA y buenas prácticas) | Contraste del texto, nombres de botones, enlaces y campos, estructura, idioma… | En cada página de `e2e/`; también dentro del panel de gestión y en cada pantalla de la encuesta |
| Lighthouse | Accesibilidad 100 en las cinco páginas que mide | `npm run lighthouse` |
| `e2e/accesibilidad.spec.ts` | Lo que axe no ve: cabe en 320 px sin moverse de lado (1.4.10); aguanta texto más espaciado (1.4.12); con el tabulador se llega a todo, el foco se ve y no queda tapado ni atrapado (2.1.1, 2.1.2, 2.4.7) | Portada, proyecto, playa, estudio, panel de datos, encuesta, avisos, informe y gestión |
| `e2e/gestion.spec.ts` | Lo mismo dentro del panel de gestión: cada vista a 320 px y con el teclado | Reportes, un reporte, conflictos, un conflicto y lugares |
| `e2e/encuesta.spec.ts` | La encuesta entera solo con el teclado; «Falta esta respuesta» solo se oye cuando falta | Encuesta |

## Revisión manual (15/12/2026)

Páginas: portada, el proyecto, la página de cada playa (Confital y Alcaravaneras), su estudio (la historia del Confital; la ficha de las Alcaravaneras y de la playa de ejemplo), el panel de datos de las dos, la encuesta (las 20 pantallas), el aviso de problemas, el informe mensual y el panel de gestión (entrada y, con la base simulada de las pruebas, cada vista de dentro).

| Criterio | Cómo se ha mirado | Resultado |
|---|---|---|
| 1.1.1 Contenido no textual | Árbol de accesibilidad de Chrome | Cada gráfico es una imagen con nombre y lleva una tabla con sus datos para lectores de pantalla; cada mapa, su nombre. Ninguna imagen sin nombre |
| 1.3.1 Información y relaciones | Árbol de accesibilidad | En todas: cabecera, navegación, contenido principal y pie (la encuesta, los avisos y la gestión, sin pie ni menú a propósito); un solo título principal; ningún salto de nivel en los títulos |
| 1.3.5 Propósito de los campos | Código | La entrada de la gestión pide «correo» y «contraseña actual» con su `autocomplete`; la encuesta no pide datos personales |
| 1.4.1 Uso del color | Vista | Los gráficos escriben sus porcentajes y tienen leyenda con texto; los errores se dicen con texto, no solo en rojo |
| 1.4.3 Contraste del texto | axe y cálculo (tabla de abajo) | Todo por encima de 4,5:1 |
| 1.4.4 Texto al 200 % | Pantalla de 640 × 450 px (lo que se ve en una de 1280 px al 200 %) | Nada se sale ni se corta |
| 1.4.10 Reflujo a 320 px | Pantalla de 320 × 640 px, bajando hasta el final | **Arreglado** (ver abajo). Ahora nada obliga a moverse de lado |
| 1.4.11 Contraste no textual | Cálculo | Bordes de los campos 6,8:1; anillo de foco 7:1 (azul) o blanco con borde oscuro sobre fotos y fondos oscuros. Los tonos claros de los gráficos (arena, verde claro, rojo claro) no llegan a 3:1 sobre blanco, pero cada porción lleva su cifra escrita cuando cabe, y todas están en la ficha flotante y en la tabla |
| 1.4.12 Espaciado del texto | Se fuerza el espaciado que pide la norma en cada página | **Arreglado** en la portada (ver abajo). Ningún texto queda cortado |
| 1.4.13 Contenido al pasar el ratón | Código | La ficha flotante de los gráficos ya se puede cerrar con Esc (**arreglado**) |
| 2.1.1 y 2.1.2 Teclado, sin trampas | Recorrido con el tabulador | Se llega a todo y se sale de todo, también de los mapas. Los puntos del mapa de conflictos tienen al lado su lista con botones |
| 2.2.1 Tiempo ajustable | Código | Nada caduca mientras se responde. El borrador de la encuesta se guarda una hora (solo sirve para retomarla al volver) |
| 2.2.2 Pausar, parar, ocultar | Código y vista con y sin «reducir movimiento» | **Pendiente de decisión**: el mapa de la portada del estudio del Confital (solo en pantallas anchas) vuela 9 s y después gira despacio mientras se ve, sin botón para pararlo. Con «reducir movimiento» está quieto. El resto de animaciones duran 2,6 s o menos y no se repiten |
| 2.4.1 Saltar bloques | Recorrido | «Saltar al contenido» en todas, salvo el informe (es un documento para imprimir, sin menú) |
| 2.4.2 Título de la página | Lista de títulos | Todas tienen título; el del estudio de las Alcaravaneras y de la playa de ejemplo repite el nombre (propuesta #64 en `TEXTOS-PROPUESTOS.md`) |
| 2.4.3 y 2.4.7 Orden y foco visible | Recorrido | El orden sigue la lectura; el foco se ve siempre. **Arreglado**: un punto del mapa con el foco quedaba debajo de su vecino, y en el panel de datos el bloque de cada pestaña quedaba debajo de las pestañas fijas |
| 2.5.1 Gestos | Código | En el móvil, mover el mapa de conflictos pide dos dedos (así un dedo desplaza la página y no queda atrapado en el mapa), pero todo lo que ofrece se alcanza con un dedo: sus botones de acercar y alejar y la lista de conflictos, que lleva el mapa a cada uno. Los demás mapas no se mueven con gestos |
| 2.5.3 Etiqueta en el nombre | Comparación del texto visible con el nombre accesible | Coinciden en todos los botones y enlaces |
| 3.1.1 y 3.1.2 Idioma | Código y vista | `lang="es"` en todas; la encuesta en inglés cambia el idioma de la página, y el botón de cambio de idioma está marcado en el otro idioma |
| 3.2.1 y 3.2.2 Sin cambios inesperados | Vista | En la encuesta, tocar una respuesta pasa a la siguiente pantalla solo con el dedo o el ratón; con el teclado, las flechas cambian la respuesta sin avanzar |
| 3.3.1 y 3.3.3 Errores | Árbol de accesibilidad antes y después de enviar sin responder | Un aviso general («Falta una respuesta.») que se lee solo, el foco va a la primera pregunta que falta y esta dice «Falta esta respuesta.». **Arreglado**: antes ese texto se leía en cada pregunta aunque no faltara |
| 3.3.2 Etiquetas | axe | Cada campo tiene su etiqueta; los opcionales lo dicen |
| 4.1.2 Nombre, función y valor | axe y árbol de accesibilidad | Las pestañas del panel siguen el patrón de pestañas (flechas, Inicio y Fin) |
| 4.1.3 Mensajes de estado | Código | Los errores se anuncian solos (`role="alert"`) y los resultados de enviar o guardar también (`role="status"`), en la encuesta, el aviso de problemas y la gestión |
| Movimiento reducido | Con y sin «reducir movimiento» | Con él, nada se anima: ni el dibujo de la portada, ni los gráficos, ni los mapas, ni el desplazamiento al pulsar una pestaña o un conflicto (**arreglado**: estos dos se movían suaves aunque se pidiera lo contrario) |

### Contraste de los colores (sobre qué fondo)

| Uso | Texto | Fondo | Contraste | Mínimo |
|---|---|---|---|---|
| Texto | tinta `#0c1624` | blanco | 18,2:1 | 4,5:1 |
| Texto secundario | gris `#515c6c` | blanco / banda `#f3f6fa` | 6,8:1 / 6,3:1 | 4,5:1 |
| Enlaces y botones | azul `#0038ff` | blanco | 7,0:1 | 4,5:1 |
| Botón principal | blanco | azul `#0038ff` | 7,0:1 | 4,5:1 |
| Azul sobre fondo oscuro | `#97b7f8` | tinta | 9,0:1 | 4,5:1 |
| Errores | rojo `#ba2b28` | blanco / `#ffebe9` | 6,1:1 / 5,3:1 | 4,5:1 |
| Arena que se lee | `#a06024` | blanco | 5,0:1 | 4,5:1 |
| Verde del semáforo | `#1d7d3e` | blanco | 5,2:1 | 4,5:1 |
| Texto blanco sobre la foto de la portada | blanco | mar de la foto | 12:1 o más (medido en la foto) | 4,5:1 |

## Arreglado en esta revisión

1. **Cabecera a 320 px**: el menú se pasaba menos de un píxel y obligaba a moverse de lado en todas las páginas.
2. **Gráfico de anillo en el móvil**: la leyenda de la derecha se salía de la pantalla («(133)» cortado); ahora el anillo encoge para que quepa.
3. **Tabla del informe a 320 px**: se salía 4 px; en papel no cambia nada.
4. **Etiquetas de la foto de la portada**: con el texto más espaciado o más grande, la portada se alarga, la foto se recorta y las etiquetas («83 a la vez») quedaban cortadas. Ahora se ocultan según la forma de la portada, no de la ventana; en las pantallas habituales (1280 a 1920 px de ancho) se ven igual que antes.
5. **«Falta esta respuesta»**: un lector de pantalla lo decía en cada pregunta de la encuesta antes de contestar. Ahora solo se une a la pregunta cuando falta (también en el aviso de problemas).
6. **Foco tapado**: un punto del mapa de conflictos con el foco pasa por encima de sus vecinos; en el panel de datos, el bloque de cada pestaña ya no queda debajo de las pestañas fijas.
7. **Movimiento reducido**: dos desplazamientos suaves (al pulsar una pestaña del panel y un conflicto en el móvil) ya respetan «reducir movimiento».
8. **Ficha flotante de los gráficos**: se cierra con Esc.

## Pendiente

- **Mapa de la portada del estudio** (2.2.2): decidir entre un botón para pararlo o un movimiento de 5 s como máximo. Propuesta #63 en `TEXTOS-PROPUESTOS.md`. Mientras no se resuelva, la declaración diría «parcialmente conforme».
- **Títulos repetidos** del estudio de las Alcaravaneras y de la playa de ejemplo: propuesta #64.
- **Prueba con lector de pantalla hecha por una persona** (abajo). Lo revisado aquí se basa en el árbol de accesibilidad que Chrome entrega a los lectores, que es lo que leen, pero no sustituye a escucharlo.
- **Prueba en un móvil de verdad** con VoiceOver (iPhone) y TalkBack (Android): la encuesta y los avisos se responden en la playa con el móvil.

## Prueba con lector de pantalla (para hacer a mano)

Con NVDA (gratuito) y Chrome o Firefox en Windows, unos 30 minutos:

1. **Portada**: con `H`, saltar de título en título; con `D`, de zona en zona (cabecera, navegación, contenido, pie). Deben oírse en orden y con sentido.
2. **Panel de datos**: con el tabulador hasta las pestañas; con las flechas, cambiar de pestaña. Debe oírse «pestaña, seleccionada, 2 de 5». En un gráfico, debe oírse su nombre y, con las flechas, su tabla de datos.
3. **Encuesta**: contestarla entera solo con el teclado. Al llegar a una pregunta debe oírse su enunciado y sus opciones, sin «Falta esta respuesta». Pulsar «Siguiente» sin contestar: debe oírse «Falta una respuesta» y, en la pregunta, «Falta esta respuesta». Cambiar a inglés: NVDA debe pasar a la voz inglesa.
4. **Avisar de un problema**: enviarlo sin elegir nada y comprobar lo mismo; elegir la foto con el teclado.
5. **Gestión** (con una cuenta de pruebas): entrar con una contraseña mala (debe oírse el error), moderar un reporte y cambiar el estado de un conflicto. Tras guardar, debe oírse el resultado.

Apuntar aquí la fecha, el lector y el navegador usados, y lo que no se entienda.
