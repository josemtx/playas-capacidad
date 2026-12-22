# La base de datos en la nube (Supabase)

La base guarda la configuración de las playas, los avisos y los conflictos y, cuando se abra la encuesta, las respuestas, en un servidor de la UE (ADR-002). La web pública no se conecta a ella (solo el panel de gestión, §10, y las figuras del artículo del Confital al descargarlas, ADR-025): al publicar, `npm run datos:nube` lee de allí los recuentos públicos como lo haría cualquier visitante y los deja en `datos/` (ADR-008 y ADR-011).

## Qué dato va en cada sitio

| Dato | Qué permite | Dónde va |
|---|---|---|
| Dirección del proyecto (`https://<referencia>.supabase.co`) | Nada por sí sola | `plataforma/.env` |
| Clave pública (`sb_publishable_…`) | Lo mismo que cualquier visitante: leer recuentos con n ≥ 10 y responder en campañas activas | `plataforma/.env` (y, más adelante, el formulario) |
| Contraseña de la base | Todo | Solo en un gestor de contraseñas. La herramienta de Supabase la pide una vez |
| Clave secreta (`sb_secret_…`) | Todo, saltándose las reglas de acceso | No se usa: no se copia a ningún sitio |

`.env` está fuera de git (`.gitignore`) y nadie más que quien lo crea lo abre.

## 1. Cuenta

1. En [supabase.com](https://supabase.com), «Start your project». Se puede entrar con GitHub o con correo y contraseña.
2. Doble factor: avatar (abajo a la izquierda) → *Account preferences* → *Security* → *Multi-factor authentication* → añadir una app de autenticación. Guardar los códigos de recuperación.
3. Organización: nombre (`GeoLab`), el tipo que encaje y plan **Free**. No pide tarjeta.

## 2. Proyecto

*New project*:

- **Name:** `playas-capacidad`.
- **Database password:** *Generate a password* y guardarla en el gestor de contraseñas.
- **Region:** *Central EU (Frankfurt)* o *West EU (Paris)*. Si solo ofrece «Europe», comprobar después en *Project Settings → General* que es Fráncfort o París (Londres no está en la UE).
- Si aparecen opciones de seguridad: la *Data API* activada y **sin marcar** *Default privileges for new entities* (es lo que viene). Lo demás, como venga.

Tarda un par de minutos en estar listo.

## 3. Los dos datos para `.env`

- **Referencia del proyecto:** la parte final de la dirección del panel (`supabase.com/dashboard/project/<referencia>`); también en *Project Settings → General*.
- **Clave pública:** *Project Settings → API Keys → Publishable key* (empieza por `sb_publishable_`).

En `plataforma/`, crear el archivo `.env` con:

```
SUPABASE_URL=https://<referencia>.supabase.co
SUPABASE_CLAVE_PUBLICA=sb_publishable_...
```

## 4. Crear las tablas (terminal de VS Code, en `plataforma/`)

La herramienta oficial de Supabase, en una versión fija y sin instalarla en el proyecto (la primera vez, `npx` pregunta si la descarga: `y`).

```
npx supabase@2.122.0 login
npx supabase@2.122.0 link --project-ref <referencia>
npx supabase@2.122.0 db push
```

- `login` abre el navegador para autorizar este ordenador (se retira con `npx supabase@2.122.0 logout`).
- `link` pide la contraseña de la base (no se ve al escribirla).
- `db push` enseña las migraciones de `supabase/migrations/` que faltan y pregunta antes de aplicarlas.

Las migraciones ya aplicadas no se tocan nunca: los cambios van en una migración nueva.

## 5. Dar de alta una playa (configuración, sin datos personales)

```
npm run playa:sql confital alta-confital.sql
```

Abrir `alta-confital.sql`, copiarlo entero y, en el panel de Supabase, *SQL Editor → New query*, pegar y *Run* (debe decir *Success*). Después, borrar el archivo.

## 6. Comprobar y exportar

```
npm run datos:nube
```

```
Leyendo de la nube: https://<referencia>.supabase.co
Permisos correctos. Playas: confital.
Todavía no hay campañas.
```

«Permisos correctos» quiere decir que, con la clave pública, la base se niega a enseñar respuestas, reportes, conflictos sin publicar y roles. Si no, el script se para sin escribir nada.

Solo escribe las campañas y playas que tienen datos en la nube: los agregados del estudio del TFM, que siguen en la base local hasta validar el texto legal (B-04), no se tocan.

## 7. Poner al día la base cuando hay migraciones nuevas

```
npx supabase@2.122.0 db push
```

Enseña solo las que faltan (por ejemplo, `20261116000008_responder.sql`) y pregunta antes de aplicarlas.

## 8. Desactivar el registro de cuentas

Las cuentas del panel de gestión las crea el equipo (§10): nadie se registra solo. En el panel de Supabase: *Authentication → Sign In / Providers* → desactivar *Allow new users to sign up* → *Save*. Aunque estuviera activo, una cuenta nueva no es de ningún municipio y no ve nada (hay un test), pero así no se acumulan cuentas.

## 9. Crear o cambiar una campaña de encuesta

La campaña se define en `config/playas/<id>/campanas/<campaña>.json` (fechas, cuestionario y canales; `npm run campana:nueva` crea una con un cartel por zona). Para llevarla a la base:

```
npm run campana:sql confital confital-2026 campana-confital.sql
```

Como en el paso 5: abrir el archivo, copiarlo entero, pegarlo en *SQL Editor → New query* y *Run*. Después, borrarlo. Se puede repetir tras cambiar la configuración (cerrarla con `"activa": false`, ponerle fecha de fin, añadir un cartel…): actualiza lo que ya existe.

**Enlace para quienes encuestan** (responden en modo presencial):

```
npm run campana:encuestadores confital encuestadores-confital.sql https://<web>/
```

Escribe el SQL (pegarlo en el editor SQL, como antes, y borrarlo) y enseña el enlace que hay que dar a quienes encuestan. **No se publica:** con él se responde como encuestador. Si se filtra, se vuelve a ejecutar: el código anterior deja de valer.

Desde ese momento, el formulario de la playa (`/playas/<id>/encuesta/`) puede enviar respuestas, y solo dentro de las fechas de la campaña. **No abrir una campaña al público hasta que el texto legal esté validado (B-04).**

## 10. Dar acceso al panel de gestión

El panel está en `/gestion/` de la web. Para cada persona del personal técnico:

1. En el panel de Supabase, *Authentication → Users → Add user → Create new user*: su correo y una contraseña provisional (12 caracteres o más), con *Auto Confirm User* marcado. Dásela por un canal privado; la cambia ella en el panel («Cambiar tu contraseña»).
2. En *SQL Editor → New query*, dale las playas de su municipio (cambia el correo y el municipio, que es el id de `municipio`, p. ej. `las-palmas-de-gran-canaria`):

   ```sql
   insert into usuario_rol (usuario, municipio_id, rol)
   select id, 'las-palmas-de-gran-canaria', 'tecnico' from auth.users where email = 'persona@ejemplo.org';
   ```

Para quitarle el acceso: borrar su fila de `usuario_rol` (o la cuenta entera en *Authentication → Users*).

**Quien encuesta en la playa** (ADR-021): igual, con el rol `'encuestador'` en lugar de `'tecnico'`. Esa cuenta no ve ni modera nada: entra en el panel, elige «Encuesta presencial» de su playa y responde desde ese mismo móvil. Al terminar, «Salir».

## Avisos

- **Registros de acceso:** como cualquier servidor, Supabase anota durante un tiempo corto la dirección IP de cada petición en sus registros (no en la base de datos). El texto legal tiene que decirlo.

- **Plan gratuito:** Supabase pausa el proyecto tras una semana sin actividad (avisa antes por correo). Se reactiva desde el panel sin perder nada. Para que no pase, GitHub la consulta cuatro veces al día (`mantener-base.yml`; ver `publicar.md`).
- **Security Advisor** del panel: avisa de que las vistas usan los permisos de su dueño (*Security Definer View*). Es a propósito: así aplican las reglas de publicación sin dar acceso a las tablas (ADR-004).
