// ============================================================
//  spotify-widget — lib/spotify.js
//  Helpers compartidos para hablar con la API de Spotify
// ============================================================

const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const API_URL   = 'https://api.spotify.com/v1';

export const SCOPES = [
  'user-read-currently-playing',
  'user-read-playback-state',
  'user-read-recently-played',
].join(' ');

export function getCreds() {
  return {
    clientId:     process.env.SPOTIFY_CLIENT_ID?.trim(),
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET?.trim(),
    refreshToken: process.env.SPOTIFY_REFRESH_TOKEN?.trim(),
  };
}

// Tiene que coincidir EXACTO con la Redirect URI registrada en el dashboard de Spotify
export function redirectUri(req) {
  if (process.env.SPOTIFY_REDIRECT_URI) return process.env.SPOTIFY_REDIRECT_URI.trim();
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers.host}/api/callback`;
}

export async function requestToken({ clientId, clientSecret }, params) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),
    },
    body: new URLSearchParams(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Spotify token ${res.status}: ${data.error_description || data.error || 'error desconocido'}`);
  }
  return data;
}

// ── Access token ─────────────────────────────────────────────
// Dura 1 h. Lo guardamos en memoria mientras la función siga "caliente"
// para no pedir uno nuevo en cada visita.

let tokenCache = { value: null, expiresAt: 0 };

async function getAccessToken(creds) {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) return tokenCache.value;
  const data = await requestToken(creds, {
    grant_type: 'refresh_token',
    refresh_token: creds.refreshToken,
  });
  tokenCache = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  return tokenCache.value;
}

async function api(path, token) {
  const res = await fetch(API_URL + path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 204) return null;
  if (res.status === 401) tokenCache.value = null;
  if (!res.ok) throw new Error(`Spotify ${path} → ${res.status}`);
  return res.json();
}

// ── Now playing ──────────────────────────────────────────────

function describe(item) {
  if (!item) return null;
  const isEpisode = item.type === 'episode';
  const images = isEpisode
    ? (item.images?.length ? item.images : item.show?.images)
    : item.album?.images;

  return {
    title:       item.name,
    artist:      isEpisode ? item.show?.name : item.artists.map(a => a.name).join(', '),
    album:       isEpisode ? item.show?.publisher : item.album?.name,
    cover:       images?.[0]?.url ?? null,
    url:         item.external_urls?.spotify ?? null,
    duration_ms: item.duration_ms,
  };
}

export async function getNowPlaying(creds) {
  const token = await getAccessToken(creds);

  const current = await api('/me/player/currently-playing?additional_types=track,episode', token);
  const item = describe(current?.item);
  if (item) {
    return {
      status: current.is_playing ? 'playing' : 'paused',
      progress_ms: current.progress_ms ?? 0,
      ...item,
    };
  }

  // No hay nada sonando: mostramos lo último que escuchaste
  try {
    const recent = await api('/me/player/recently-played?limit=1', token);
    const last = recent?.items?.[0];
    if (last) {
      return { status: 'recent', played_at: last.played_at, progress_ms: 0, ...describe(last.track) };
    }
  } catch (err) {
    console.warn(err.message);
  }

  return { status: 'offline' };
}

// ── Página simple para /api/login y /api/callback ────────────

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function page(title, body) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
         box-sizing: border-box; background: #121212; color: #eee;
         font: 15px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 560px; width: 100%; }
  h1 { font-size: 22px; margin: 0 0 12px; color: #fff; }
  code, textarea { font-family: ui-monospace, Consolas, monospace; }
  code { background: #2a2a2a; padding: 1px 6px; border-radius: 4px; }
  textarea { width: 100%; box-sizing: border-box; height: 110px; padding: 12px; border-radius: 8px;
             border: 1px solid #1ed760; background: #000; color: #1ed760; font-size: 13px; resize: none; }
  ol { padding-left: 20px; }
</style>
</head>
<body><main><h1>${escapeHtml(title)}</h1>${body}</main></body>
</html>`;
}
