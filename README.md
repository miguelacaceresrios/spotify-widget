# 🎧 spotify-widget

Banner para el footer de tu web que muestra **en tiempo real** lo que estás escuchando en Spotify.

![Vista previa del banner](docs/preview.png)

- Portada del álbum con el fondo desenfocado con sus colores
- Título, artista y barra de progreso que avanza en vivo
- Si no suena nada, muestra lo último que escuchaste ("Escuchado hace 2 horas")
- Funciona con podcasts
- Se adapta al ancho de pantalla, incluso en celular
- **Gratis**: corre en el plan Hobby de Vercel y no necesita un servidor propio

---

## Cómo funciona

```
Tu web ──iframe──▶ public/index.html ──cada 5 s──▶ /api/now-playing ──▶ Spotify
```

| Archivo | Qué hace |
|---|---|
| `public/index.html` | El banner. Solo consulta mientras se ve en pantalla y la barra avanza sola entre consultas |
| `api/now-playing.js` | Pregunta a Spotify qué suena y responde en JSON. La CDN de Vercel guarda la respuesta 5 s y la comparte entre todas las visitas |
| `api/login.js` · `api/callback.js` | Sirven para sacar tu refresh token la primera vez. Después se desactivan solos |
| `lib/spotify.js` | Tokens y llamadas a la API de Spotify |

---

## Instalación

Todo el proceso se hace desde el navegador. No hace falta instalar nada.

### 1. Crear la app en Spotify

1. Entra a https://developer.spotify.com/dashboard y haz clic en **Create app**.
2. En **APIs used** marca **Web API**.
3. En **Redirect URIs** pon por ahora `https://example.com/callback`. La cambias en el paso 3.
4. Guarda el **Client ID** y el **Client Secret**.

### 2. Desplegar en Vercel

1. En https://vercel.com/new importa este repo (o tu fork).
2. Framework Preset: **Other**. No toques nada más.
3. En **Environment Variables** agrega:
   ```
   SPOTIFY_CLIENT_ID      = tu client id
   SPOTIFY_CLIENT_SECRET  = tu client secret
   ```
4. Haz **Deploy**. Vercel te da una URL tipo `https://tu-proyecto.vercel.app`.

Ya puedes ver el diseño con datos de ejemplo en `https://tu-proyecto.vercel.app/?demo`.

### 3. Conectar tu cuenta

1. En el dashboard de Spotify, abre tu app y ve a **Settings → Redirect URIs**. Pon exactamente:
   ```
   https://tu-proyecto.vercel.app/api/callback
   ```
2. En **User Management**, verifica que esté tu cuenta de Spotify.
3. Abre `https://tu-proyecto.vercel.app/api/login` y acepta los permisos.
4. Copia el **refresh token** que aparece.
5. En Vercel, ve a **Settings → Environment Variables** y agrega `SPOTIFY_REFRESH_TOKEN` con ese valor.
6. En **Deployments**, abre los tres puntitos del último deploy y dale **Redeploy**.

Abre `https://tu-proyecto.vercel.app` y deberías ver tu música 🎶

> Spotify ya no acepta `http://localhost` como redirect. Por eso el login se hace desde la URL de Vercel.

---

## Ponerlo en tu web

```html
<iframe
  src="https://tu-proyecto.vercel.app/"
  title="Lo que estoy escuchando en Spotify"
  loading="lazy"
  style="display:block; width:100%; max-width:960px; height:140px;
         margin:0 auto; border:0; border-radius:18px; overflow:hidden">
</iframe>
```

### Opciones

Se agregan a la URL del iframe, por ejemplo `https://tu-proyecto.vercel.app/?lang=en&rounded=0`.

| Opción | Qué hace |
|---|---|
| `?lang=en` | Textos en inglés |
| `?rounded=0` | Sin esquinas redondeadas (para un footer de lado a lado) |
| `?demo` | Datos de ejemplo, sin conectarse a Spotify |

Altura recomendada: **120 a 160px**. Si mide menos de ~112px se oculta la barra de progreso.
En pantallas angostas (menos de 640px) se oculta la columna del reloj.

---

## Personalización

Todo está en `public/index.html`:

| Qué | Dónde |
|---|---|
| Color verde | `--green` |
| Redondeo | `--radius` |
| Textos | objeto `TEXT` |
| Frecuencia de consulta | `POLL_MS` |

---

## Problemas comunes

| Síntoma | Solución |
|---|---|
| `INVALID_CLIENT: Invalid redirect URI` | La Redirect URI no coincide exactamente con `https://tu-proyecto.vercel.app/api/callback` |
| `INVALID_CLIENT: Invalid client` | El `SPOTIFY_CLIENT_ID` está mal copiado (debe tener 32 caracteres) |
| El banner dice "Falta configurar el widget" | Falta una variable de entorno, o no hiciste **Redeploy** después de agregarla |
| El banner dice "Sin conexión con Spotify" | Revisa los logs en Vercel (**Deployments → Functions**). Si ves un error 403, tu cuenta no está en **User Management**; en modo desarrollo, Spotify también puede exigir Premium a la cuenta dueña de la app |
| Quiero generar otro token | Borra `SPOTIFY_REFRESH_TOKEN` en Vercel, haz Redeploy y vuelve a entrar a `/api/login` |

> 🔒 Las claves van **solo** en las variables de entorno de Vercel. Nunca subas un `.env` con valores reales.
