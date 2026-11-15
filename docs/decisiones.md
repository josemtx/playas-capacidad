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
