# Protocolo de anonimización y publicación

> Interno. Lo aplican la web, los informes y la moderación. Nace de la auditoría de noviembre de 2026: en el piloto, el 58–86 % de las respuestas eran únicas al combinar edad, sexo, estudios, lugar, día y franja.
>
> Objetivo: **nada de lo publicado permite identificar a una persona**.

## 1. Qué se publica y qué no

| Dato | Publicable | Regla |
|---|---|---|
| Respuestas individuales (filas) | **Nunca** | La web y los informes solo reciben agregados |
| Porcentajes y recuentos por categoría | Sí | **n ≥ 10** por celda. Si **n < 30**, con aviso. Si n < 10, «muestra insuficiente» |
| Cruces de dos variables (p. ej. procedencia × medio de llegada) | Sí, con cuidado | Cada celda con n ≥ 10. Si no, se agrupan categorías («otros») |
| Marca temporal | **No** | Solo el **día** y la **franja** (mañana, mediodía o tarde). En publicaciones, preferentemente el **mes** |
| Lugar de procedencia | Generalizado | Un barrio o municipio con menos de 5 personas en el periodo se publica como «otro barrio» u «otro municipio» |
| Texto libre («otro», comentarios) | Solo tras moderar | Ver §2 |
| Fotos | Solo tras revisar | Ver §3 |
| Reportes de conflictos | Agregados por zona y categoría | Los individuales solo los ven los técnicos |
| Categorías sensibles (`VUL`, `SEG`, `ANI` con personas) | **Solo agregadas por zona** | Sin punto exacto, sin foto y con un lenguaje no estigmatizante |

## 2. Texto libre y citas

1. Nunca se publica tal cual.
2. Antes de publicar una cita:
   - quitar nombres, apodos, matrículas, teléfonos, direcciones, descripciones físicas y cualquier detalle que identifique a alguien (a quien escribe o a otros);
   - recortarla a lo esencial (máximo de unos 200 caracteres).
3. **La cita no va con su fecha exacta.** Como mucho, con **una** característica general (p. ej. «persona usuaria habitual»); **nunca** sexo y edad juntos.
4. Si una cita se refiere a un colectivo vulnerable, se publica en términos generales o no se publica.

## 3. Fotos

1. **En el dispositivo:** se quitan el EXIF y la ubicación al subirla.
2. **En el servidor:** se comprueba que no quedan metadatos.
3. **Detección automática de caras y matrículas**, siempre con **revisión humana** (ninguna herramienta detecta el 100 %).
4. **Se difuminan** todas las personas reconocibles y todas las matrículas.
5. **No se publican** fotos de viviendas o pertenencias de personas en situación de vulnerabilidad, ni fotos que asocien a una persona con una infracción («perros sueltos»…), aunque esté difuminada.
6. El original se borra al validar. Se conserva solo la versión difuminada.

## 4. Antes de cada publicación (lista de comprobación)

- [ ] Ninguna celda publicada con n < 10.
- [ ] Ningún archivo de la web pública contiene filas individuales.
- [ ] Ninguna marca temporal más fina que el día (en la web, el mes).
- [ ] Citas moderadas, sin fecha ni combinación de características.
- [ ] Fotos revisadas y difuminadas; ninguna de categorías sensibles.
- [ ] Mapa de categorías sensibles solo agregado.
- [ ] Registro de la publicación: qué se publicó, cuándo y quién lo revisó.

## 5. Microdatos para investigación

Solo bajo un acuerdo escrito, para una finalidad compatible (investigación). Antes:
- quitar el día;
- generalizar el lugar y la edad;
- comprobar que ninguna combinación de variables deja grupos de menos de 5 personas (k ≥ 5).

Nunca en repositorios públicos.
