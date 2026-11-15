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
npm test                   # tests (Vitest): cálculos, estadística y configuración
npm run playa:validar      # valida config/playas/* (o: npm run playa:validar confital)
npm run dev                # desarrollo
npm run build              # tipos + build
```

## Estructura

| Ruta | Qué hay |
|---|---|
| `src/nucleo/` | Cálculos sin DOM: capacidad de carga, estadística y validación de la configuración |
| `src/graficos/` | Gráficos SVG (D3) que crean los nodos con la API del DOM |
| `config/playas/<id>/` | `playa.json`, `capacidad.json`, `taxonomia.json` y `unidades.geojson` de cada playa |
| `scripts/` | Utilidades de Node (validar la configuración; después, migraciones) |
| `tests/` | Tests de Vitest |
| `docs/` | Decisiones de arquitectura y guías |

## Dar de alta una playa (parte de software)

Ver `docs/alta_playa.md`. Copiar `config/playas/ejemplo/`, rellenar con los datos de campo y ejecutar `npm run playa:validar <id>`. No hace falta tocar el código.

## Licencia

Pendiente de decisión. Hasta entonces, todos los derechos reservados por sus autores.
