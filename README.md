# Plataforma de capacidad de carga de playas

Nombre provisional del repositorio: `playas-capacidad` (la marca se decidirá más adelante).

Mide la **capacidad de carga turística y perceptual de las playas** y la convierte en un ciclo de mejora: **escuchar** (encuesta), **localizar** (mapa de conflictos), **informar** (informe mensual) y **actuar** (cartelería y servicios). Piloto: el Confital (Las Palmas de Gran Canaria).

> Sustituye poco a poco a la web del piloto (`josemtx/geolab-confital`), que sigue funcionando mientras tanto. Plan y motivos: `docs/decisiones.md`.

## Reglas

1. **Nunca se versionan datos personales.** Ni respuestas, ni exportaciones, ni Excel, ni fuentes originales (ver `.gitignore`). La web pública solo recibe **agregados con n ≥ 10**.
2. **Lo propio de cada playa va en `config/playas/<id>/`**, nunca en `src/`.
3. **Cada cifra con su incertidumbre:** proporciones con su intervalo de confianza (Wilson); con n < 10 no se publica y con n < 30 se avisa.
4. **Datos de usuarios en el DOM, siempre con `textContent` o `setAttribute`**, nunca dentro de cadenas `innerHTML`.
5. **Accesibilidad WCAG 2.1 AA.** Colores planos, sin degradados. El color nunca va solo.
6. **Sin push ni cambios en cuentas externas** sin el visto bueno de Jose.

## Comandos

```bash
npm ci
npm test                   # tests (Vitest): cálculos, estadística, configuración, base de datos y panel
npm run playa:validar      # valida config/playas/* y config/cuestionarios/* (o una playa: npm run playa:validar confital)
npm run dev                # desarrollo
npm run build              # tipos + build
npm run e2e                # Playwright + axe sobre el build (escritorio y móvil; usa el Chrome instalado)
npm run lighthouse         # Lighthouse en móvil con umbrales: rendimiento ≥ 90, accesibilidad ≥ 95
npm run informe confital 2026-03   # informe mensual en PDF (tras npm run build) → informes/ (fuera de git)
npm run demo               # demostración de principio a fin con la playa de ejemplo y respuestas ficticias → dist-demo/
npm run demo:simular -- alcaravaneras   # datos simulados de una playa de demostración, en una base local (ADR-024)
```

## Base de datos

PostgreSQL con PostGIS (ADR-002), en SQL estándar: `supabase/migrations/`. Los tests la levantan en memoria con PGlite, sin Docker ni cuentas. En la nube, Supabase: cómo crearla, aplicar las migraciones y leerla, en `docs/nube.md` (ADR-011).

```bash
npm run playa:sql confital alta-confital.sql                   # alta de una playa (sin datos personales)
npm run campana:nueva confital confital-2027 2027-01-15        # campaña nueva en config/playas/confital/campanas/ (un cartel por zona)
npm run campana:sql confital confital-2026 campana.sql         # SQL que crea o pone al día una campaña en la base
npm run campana:encuestadores confital enc.sql https://<web>/  # código secreto y enlace para quienes encuestan (ADR-017)
npm run estudio:sql > datos_privados/estudio-tfm.sql           # estudio del Confital (CON microdatos: nunca se versiona)
npm run datos:exportar                                         # agregados públicos de la base local → datos/ (ADR-008)
npm run datos:nube                                             # lo mismo desde la nube, con la clave pública de .env (ADR-011)
```

- El público (rol `anon`) no escribe en ninguna tabla: responde llamando a `responder()`, que guarda una respuesta cada vez tras comprobarla contra el cuestionario de la campaña, sin texto libre y con un tope diario (ADR-012). Solo **lee vistas** (`v_indicador`, `v_conflictos_publicos`, `v_conflictos_por_zona`, `v_citas_publicas`, `v_conteos`) y la función `cruce`, que solo responde a los cruces que publica la web (`cruce_publico`).
- `v_indicador` no publica grupos con menos de 10 respuestas y junta en «Otro» los lugares de procedencia con menos de 5 personas.
- Los conflictos sensibles solo salen como recuento por zona.
- Un reporte validado no se publica por estarlo: solo las frases que el personal técnico marca como cita (`cita_publica`) salen en `v_citas_publicas`, y nunca las de conflictos sensibles.
- El personal técnico (rol `authenticated`) ve lo de su municipio (`usuario_rol`).
- La web pública no consulta la base: incluye al compilar los agregados de `datos/agregados/`, exportados como el público (ADR-008). Solo se conectan a ella el panel de gestión (`/gestion/`), con la cuenta de cada persona (ADR-019), y las figuras del artículo del Confital, al descargarlas (ADR-025). La encuesta y el aviso de problemas publicados no envían nada hasta validar el texto legal (B-04; `docs/publicar.md`). Si cambian las vistas o los datos, hay que volver a exportar (un test lo comprueba cuando están los datos del piloto).

## Encuesta

Cada playa con una campaña (`config/playas/<id>/campanas/`) tiene su formulario en `playas/<id>/encuesta/` (ADR-013): una pregunta por pantalla, en español y en inglés, que se completa tocando o con el teclado y funciona sin conexión (guarda la respuesta en el dispositivo y la envía al volver la red). Llega con `?canal=<código>`: el QR de un cartel marca su zona y toma la franja y el tipo de día del reloj; un enlace web pregunta los días y la hora habituales; el canal presencial añade lo que apunta quien encuesta.

- Las preguntas, su orden y sus textos salen del cuestionario (`config/cuestionarios/`); las zonas, de la playa; los lugares de procedencia, de `config/lugares/`.
- Envía a la función `responder()` de la base con la clave pública (ADR-012). La dirección y la clave se leen al compilar de `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICA` (`.env`).
- **Borrador:** no se enlaza desde la web ni se indexa hasta que el texto legal esté validado (B-04).

```bash
npm run campana:carteles confital confital-2026 https://<web>/   # carteles con QR en PDF (un A4 por zona) → carteles/ (fuera de git)
```

## Demostración con una segunda playa

`npm run demo` recorre todo el ciclo en local con la playa de ejemplo y una campaña marcada como PRUEBA: crea la base en memoria, abre el formulario en Chrome y lo rellena 36 veces por sus distintos canales, exporta como el público, pasa la revisión de lo exportado y genera el panel, la ficha, el informe del mes y los carteles. La web resultante queda en `dist-demo/` (`npx vite preview --outDir dist-demo --port 4180`). Nada sale del ordenador y los datos de prueba no se quedan en el repositorio.

## Publicación

`docs/publicar.md`: cada cambio en `main` se publica en https://josemtx.github.io/playas-capacidad/ (`desplegar.yml`, ADR-015). La exportación diaria desde la base está apagada hasta que se decida encenderla.

## Informe mensual

`informe/?playa=<id>&mes=AAAA-MM` es el informe del mes en HTML; `npm run informe` lo imprime con Chrome (con sandbox) como PDF etiquetado y le añade los metadatos de PDF/UA (título visible, autor, idioma y `pdfuaid:part` en el XMP). Lleva el periodo, el n, el margen de error, la versión del cuestionario, la huella SHA-256 de los datos, los cambios frente al mes anterior con su intervalo (Newcombe), avisos si hay menos de 30 respuestas o si cambia mucho el reparto presencial / en línea, y un anexo metodológico. El workflow `informe.yml` lo genera el día 1 de cada mes, lo valida con veraPDF y lo guarda como artefacto.

## Estructura

| Ruta | Qué hay |
|---|---|
| `src/nucleo/` | Cálculos sin DOM: capacidad de carga, estadística y validación de la configuración y de los cuestionarios |
| `src/graficos/` | Gráficos SVG (D3) que crean los nodos con la API del DOM |
| `src/paginas/` | Páginas de la web (código y plantillas comunes): la historia o la ficha de cada playa, su panel de datos, su encuesta y el informe mensual |
| `playas/`, `index.html`, `proyecto/`, `gestion/` | **Generadas, fuera de git** (ADR-023): la portada, «El proyecto», el panel de gestión y, de cada playa, su página (`playas/<id>/`), su estudio completo (`estudio/`) y su panel (`datos/`), que `scripts/paginas.ts` crea al arrancar `npm run dev` o `npm run build` desde `config/web/` y `config/playas/` |
| `src/web/` | Utilidades de las páginas: plantillas `html` que escapan los datos, scroll y mapas (MapLibre se carga bajo demanda) |
| `src/datos/` | Forma de los agregados y carga de la configuración y los agregados en la web |
| `datos/agregados/` | Agregados públicos por campaña (solo recuentos con n ≥ 10; se versionan) |
| `datos/playas/` | Conteos y conflictos públicos de cada playa (sin los sensibles; citas sin atribución) |
| `config/cuestionarios/` | Un cuestionario por versión (`estudio-tfm-2025`, `troncal-1.0`): preguntas con id estable, opciones con código estable (lo que se guarda en la base), textos en español e inglés, orden, colores, iconos e indicadores del informe. El panel y el informe leen el de la campaña |
| `config/playas/<id>/` | `playa.json`, `capacidad.json`, `taxonomia.json` y `unidades.geojson` de cada playa; sus campañas de encuesta en `campanas/`; para su web, `historia.html` (el texto de su historia), `historia.json`, `geo/`, `propuesta.json` e `img/` |
| `config/lugares/` | Listas cerradas para el lugar de procedencia: `comun.json` (islas, comunidades y países) y una por isla (municipios y barrios) |
| `scripts/` | Utilidades de Node: páginas de cada playa (con el plano de zonas de la encuesta), validar la configuración, SQL de alta de una playa y de una campaña, carteles con QR, exportación y migración del estudio |
| `supabase/migrations/` | Esquema, seguridad (RLS) y vistas públicas, en SQL estándar |
| `tests/` | Tests de Vitest (`publicado.test.ts` es la última barrera antes de publicar: revisa todo lo exportado) |
| `e2e/` | Pruebas en el navegador (Playwright + axe) |
| `herramientas/verapdf/` | Validador de PDF/UA para la CI (se descarga con Maven) |
| `docs/` | Decisiones de arquitectura y guías |

## Dar de alta una playa (parte de software)

Ver `docs/alta_playa.md`. Copiar `config/playas/ejemplo/`, rellenar con los datos de campo y ejecutar `npm run playa:validar <id>`. No hace falta tocar el código.

## Licencia

Pendiente de decisión. Hasta entonces, todos los derechos reservados por sus autores.
