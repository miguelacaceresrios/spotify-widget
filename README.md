# spotify-widget

[![CI](https://github.com/miguelacaceresrios/spotify-widget/actions/workflows/ci.yml/badge.svg)](https://github.com/miguelacaceresrios/spotify-widget/actions/workflows/ci.yml)

Banner que muestra lo que estás escuchando en Spotify, para tu **perfil de GitHub** o para tu web.

![Vista previa del banner](docs/preview.png)

- Portada del álbum con el fondo desenfocado con sus colores
- Título, artista y barra de progreso
- Si no suena nada, muestra lo último que escuchaste ("Escuchado hace 2 horas")
- Funciona con podcasts
- **Gratis**: corre en el plan Hobby de Vercel con un Redis gratis; no necesita un servidor propio

## Cómo funciona

```
README de GitHub ──<img>───▶ /api/banner       ─┐
Tu web          ──iframe──▶ public/index.html ─┴─▶ Spotify
                                                    │
                                     Redis (guarda el refresh token)
```

| Archivo | Qué hace |
|---|---|
| `api/banner.js` | El banner como **imagen SVG** para GitHub, con la portada y la fuente incrustadas |
| `api/open.js` | Redirige a la canción que suena (para el enlace del banner en GitHub) |
| `public/index.html` | El banner en HTML para webs: se actualiza solo cada 5 s y la barra avanza en vivo |
| `api/now-playing.js` | Lo que suena, en JSON (lo usa el banner HTML) |
| `api/login.js` · `api/callback.js` | Conectan (o reconectan) tu cuenta de Spotify y guardan el token |
| `api/status.js` | Diagnóstico: qué falta configurar y cuántos días le quedan al token |
| `lib/` | Tokens, almacenamiento, dibujo del SVG y utilidades |

## Instalación

Todo el proceso se hace desde el navegador. No hace falta instalar nada.

### 1. Crear la app en Spotify

1. Entra a https://developer.spotify.com/dashboard y haz clic en **Create app**.
2. En **APIs used** marca **Web API**.
3. En **Redirect URIs** pon por ahora `https://example.com/callback`. La cambias en el paso 4.
4. Guarda el **Client ID** y el **Client Secret**.

### 2. Desplegar en Vercel

1. En https://vercel.com/new importa este repo (o tu fork).
2. Framework Preset: **Other**.
3. En **Environment Variables** agrega:
   ```
   SPOTIFY_CLIENT_ID      = tu client id
   SPOTIFY_CLIENT_SECRET  = tu client secret
   WIDGET_ADMIN_KEY       = una contraseña que inventes
   ```
4. Haz **Deploy**. Vercel te da una URL tipo `https://tu-proyecto.vercel.app`.

### 3. Conectar Redis (gratis)

Aquí se guarda tu token, así no tienes que copiarlo a mano ni redesplegar cada vez que lo renuevas.
Funciona con cualquiera de estas dos opciones:

| Opción | Variables que usa |
|---|---|
| **Redis** (Redis Cloud, plan Free de 30 MB) | `REDIS_URL` |
| **Upstash for Redis** (plan Free) | `KV_REST_API_URL` + `KV_REST_API_TOKEN` |

1. En tu proyecto de Vercel ve a **Storage → Create Database**, elige una de las dos con el plan **Free** y conéctala al proyecto.
2. Revisa en **Settings → Environment Variables** que aparezcan esas variables.
   Si creaste la base de datos fuera de Vercel, agrega `REDIS_URL` a mano, tipo `redis://default:CONTRASEÑA@HOST:PUERTO`.
3. Ve a **Deployments**, abre los tres puntitos del último deploy y dale **Redeploy**.

### 4. Conectar tu cuenta de Spotify

1. En el dashboard de Spotify, abre tu app y ve a **Settings → Redirect URIs**. Pon exactamente:
   ```
   https://tu-proyecto.vercel.app/api/callback
   ```
2. En **User Management**, verifica que esté tu cuenta de Spotify.
3. Abre `https://tu-proyecto.vercel.app/api/login?key=TU_WIDGET_ADMIN_KEY` y acepta los permisos.
4. Listo. Aparece "¡Conectado!" y un botón para agregar el recordatorio de renovación a Google Calendar.

Para revisar que todo esté bien, abre `https://tu-proyecto.vercel.app/api/status`:

```json
{ "configured": true, "storage": "redis", "admin_key": true, "token": "ok", "days_left": 180 }
```

## Renovar cada 6 meses

Desde junio de 2026, Spotify hace que los refresh tokens **venzan 6 meses después de autorizar**,
y refrescarlos no alarga ese plazo. No hay forma de evitarlo, pero renovarlo toma un minuto:

1. Abre `https://tu-proyecto.vercel.app/api/login?key=TU_WIDGET_ADMIN_KEY`.
2. Acepta en Spotify.

Con Redis no hay que tocar nada en Vercel. Para saber cuándo te toca:
- Usa el botón **Agregar recordatorio a Google Calendar** que aparece al conectar. Crea un aviso 7 días antes.
- O revisa `days_left` en `/api/status`.

Si se te pasa la fecha, el banner muestra "Sin conexión con Spotify" hasta que lo renueves.

<details>
<summary>Sin Redis (modo manual)</summary>

Si no conectas Upstash, `/api/callback` te muestra el token para que lo copies:

1. Crea en Vercel `SPOTIFY_REFRESH_TOKEN` con el token y `SPOTIFY_AUTHORIZED_AT` con la fecha que te indica.
2. Dale **Redeploy**.

La primera vez puedes entrar a `/api/login` sin clave. Para renovarlo más adelante necesitas `?key=TU_WIDGET_ADMIN_KEY`,
y después tienes que reemplazar la variable y redesplegar otra vez.
</details>

## Ponerlo en tu perfil de GitHub

En el `README.md` de tu repo especial (`tu-usuario/tu-usuario`), donde quieras que aparezca (por ejemplo al final):

```html
<p align="center">
  <a href="https://tu-proyecto.vercel.app/api/open">
    <img src="https://tu-proyecto.vercel.app/api/banner" width="100%" alt="Lo que estoy escuchando en Spotify">
  </a>
</p>
```

- Al hacer clic se abre la canción que está sonando.
- GitHub no ejecuta JavaScript, así que la imagen se actualiza **cada vez que alguien recarga tu perfil**. Mientras
  la página está abierta, la barra de progreso avanza sola.
- Para ver el diseño sin conectar Spotify: `https://tu-proyecto.vercel.app/api/banner?demo`.

## Ponerlo en una web

Si en vez de GitHub lo quieres en tu propia página, usa la versión HTML, que se actualiza sola sin recargar:

```html
<iframe
  src="https://tu-proyecto.vercel.app/"
  title="Lo que estoy escuchando en Spotify"
  loading="lazy"
  style="display:block; width:100%; max-width:960px; height:140px;
         margin:0 auto; border:0; border-radius:18px; overflow:hidden">
</iframe>
```

Altura recomendada: **120 a 160px**. Si mide menos de ~112px se oculta la barra de progreso.

### Opciones

Funcionan en las dos versiones: `/api/banner?lang=en&rounded=0` o `/?lang=en&rounded=0`.

| Opción | Qué hace |
|---|---|
| `?lang=en` | Textos en inglés |
| `?rounded=0` | Sin esquinas redondeadas |
| `?demo` | Datos de ejemplo, sin conectarse a Spotify |

## Personalización

| Qué | Imagen de GitHub (`lib/svg.js`) | Versión web (`public/index.html`) |
|---|---|---|
| Color verde | `GREEN` | `--green` |
| Textos | objeto `TEXT` | objeto `TEXT` |
| Tamaño | `W` y `H` | alto del iframe |
| Frecuencia de consulta | cada recarga del perfil | `POLL_MS` |

La fuente es [Poppins](https://github.com/itfoundry/Poppins) (licencia OFL, incluida en `assets/fonts/`).

## Problemas comunes

Empieza siempre por `/api/status`: te dice qué falta.

| Síntoma | Solución |
|---|---|
| `"configured": false` | Faltan `SPOTIFY_CLIENT_ID` o `SPOTIFY_CLIENT_SECRET`, o no hiciste **Redeploy** después de agregarlas |
| `"storage": "env"` y quieres usar Redis | Falta `REDIS_URL` (o las variables de Upstash): conéctalo en **Storage** y dale **Redeploy** |
| `storage_error` o "No se pudo guardar el token" | `REDIS_URL` está mal copiada o la base de datos está pausada |
| `"token": "not_connected"` | Entra a `/api/login?key=TU_WIDGET_ADMIN_KEY` |
| `"token": "expired"` | Pasaron los 6 meses o revocaste el acceso: vuelve a entrar a `/api/login?key=…` |
| `INVALID_CLIENT: Invalid redirect URI` | La Redirect URI no coincide exactamente con `https://tu-proyecto.vercel.app/api/callback` |
| `INVALID_CLIENT: Invalid client` | El Client ID está mal copiado (debe tener 32 caracteres) |
| "Clave incorrecta" o "Falta WIDGET_ADMIN_KEY" | Revisa la variable en Vercel y redespliega |
| El banner dice "Sin conexión con Spotify" y `token` es `ok` | Revisa los logs en Vercel. Si ves un 403, tu cuenta no está en **User Management**; en modo desarrollo, Spotify también puede exigir Premium a la cuenta dueña de la app |
| `DEPLOYMENT_NOT_FOUND` | El dominio no apunta a ningún deploy: haz deploy de nuevo desde **Deployments** |

> 🔒 Las claves van **solo** en las variables de entorno de Vercel. Nunca subas un `.env` con valores reales.

## Pruebas

```bash
npm ci
npm test
```

No llaman a Spotify: usan respuestas de mentira para comprobar la renovación del token, la espera cuando Spotify lo pide, el inicio de sesión y que el SVG salga bien formado con cualquier título.
