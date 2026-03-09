# 🎧 Spotify Widget — Guía de instalación

Widget personalizado que genera un SVG animado con:
- Disco/CD giratorio con el arte del álbum en el centro
- Barras de espectro radiales animadas alrededor del disco
- Información de la canción en tiempo real
- Estética oscura con acentos verdes (#00C853)

---

## Paso 1 — Crear una app en Spotify Developer

1. Entra a https://developer.spotify.com/dashboard
2. Haz clic en **"Create app"**
3. Rellena:
   - **App name:** `spotify-readme-widget` (o lo que quieras)
   - **Redirect URI:** `http://localhost:3000/callback`
4. Guarda el **Client ID** y el **Client Secret**

---

## Paso 2 — Obtener el Refresh Token

Abre esta URL en el navegador (reemplaza `TU_CLIENT_ID`):

```
https://accounts.spotify.com/authorize?client_id=TU_CLIENT_ID&response_type=code&redirect_uri=http://localhost:3000/callback&scope=user-read-currently-playing,user-read-playback-state
```

Autoriza la app → te redirige a una URL tipo:
```
http://localhost:3000/callback?code=XXXXXXXXXXXXXXX
```

Copia ese `code` y ejecuta en la terminal (reemplaza los valores):

```bash
curl -X POST https://accounts.spotify.com/api/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=authorization_code" \
  -d "code=TU_CODE_AQUI" \
  -d "redirect_uri=http://localhost:3000/callback" \
  -u "TU_CLIENT_ID:TU_CLIENT_SECRET"
```

La respuesta incluye `refresh_token` — **guárdalo**, lo necesitas para siempre.

---

## Paso 3 — Subir a Vercel

### Opción A — GitHub + Vercel (recomendado)

1. Sube esta carpeta a un repo de GitHub (puede ser privado)
2. Ve a https://vercel.com → **"Add New Project"** → importa el repo
3. En **Environment Variables** agrega:
   ```
   SPOTIFY_CLIENT_ID      = tu_client_id
   SPOTIFY_CLIENT_SECRET  = tu_client_secret
   SPOTIFY_REFRESH_TOKEN  = tu_refresh_token
   ```
4. Deploy → Vercel te da una URL tipo `https://tu-proyecto.vercel.app`

### Opción B — Vercel CLI

```bash
npm i -g vercel
cd spotify-widget
vercel
# Sigue los pasos del CLI
# Agrega las env vars con:
vercel env add SPOTIFY_CLIENT_ID
vercel env add SPOTIFY_CLIENT_SECRET
vercel env add SPOTIFY_REFRESH_TOKEN
vercel --prod
```

---

## Paso 4 — Agregar al README

Reemplaza la sección de Spotify en tu README con:

```html
<td align="center" width="300">
  <a href="https://open.spotify.com" target="_blank">
    <img src="https://TU-PROYECTO.vercel.app/api/spotify" 
         width="440" alt="Spotify Now Playing">
  </a>
</td>
```

> ⚠️ GitHub cachea imágenes ~5 min. El widget siempre mostrará datos frescos cuando alguien recargue la página.

---

## Estructura del proyecto

```
spotify-widget/
├── api/
│   └── spotify.js     ← El endpoint que genera el SVG
├── package.json
├── vercel.json
└── SETUP.md           ← Esta guía
```

---

## Personalización (en api/spotify.js)

| Variable    | Qué cambia                          |
|-------------|--------------------------------------|
| `barCount`  | Cantidad de barras del espectro      |
| `maxBarH`   | Altura máxima de las barras          |
| `albumR`    | Tamaño del disco                     |
| `#00C853`   | Color acento verde (buscar/reemplazar)|
| `W`, `H`    | Dimensiones del SVG                  |
