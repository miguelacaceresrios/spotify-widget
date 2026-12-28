// ============================================================
//  spotify-widget — lib/spotify.js
//  Helpers compartidos para hablar con la API de Spotify
// ============================================================

import { loadAuth, saveAuth } from './store.js';

const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const API_URL   = 'https://api.spotify.com/v1';
const DAY_MS    = 24 * 60 * 60 * 1000;

// La función tiene 10 s en total: si Spotify no contesta, es mejor soltar antes
const TIMEOUT_MS = 4000;

// Spotify: el refresh token dura 6 meses desde que autorizas y refrescarlo NO lo alarga
export const TOKEN_LIFETIME_DAYS = 180;

export const SCOPES = [
  'user-read-currently-playing',
  'user-read-playback-state',
  'user-read-recently-played',
].join(' ');

export class SpotifyError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export function getCreds() {
  return {
    clientId:     process.env.SPOTIFY_CLIENT_ID?.trim(),
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET?.trim(),
  };
}

// Tiene que coincidir EXACTO con la Redirect URI registrada en el dashboard de Spotify
export function redirectUri(req) {
  if (process.env.SPOTIFY_REDIRECT_URI) return process.env.SPOTIFY_REDIRECT_URI.trim();
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers.host}/api/callback`;
}

export function tokenExpiry(authorizedAt) {
  const start = authorizedAt ? new Date(authorizedAt).getTime() : NaN;
  if (Number.isNaN(start)) return { expiresAt: null, daysLeft: null };
  const expires = start + TOKEN_LIFETIME_DAYS * DAY_MS;
  return {
    expiresAt: new Date(expires).toISOString(),
    daysLeft: Math.ceil((expires - Date.now()) / DAY_MS),
  };
}

export async function requestToken({ clientId, clientSecret }, params) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64'),
    },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new SpotifyError(
      `Spotify token ${res.status}: ${data.error_description || data.error || 'error desconocido'}`,
      data.error || 'token_error',
    );
  }
  return data;
}

// ── Access token ─────────────────────────────────────────────
// Dura 1 h. Lo guardamos en memoria mientras la función siga "caliente"
// para no pedir uno nuevo en cada visita.

let tokenCache  = { value: null, expiresAt: 0 };
let authFailure = { code: null, until: 0 };
let pendingToken = null;
let rateLimitedUntil = 0;

export function resetAuthCache() {
  tokenCache  = { value: null, expiresAt: 0 };
  authFailure = { code: null, until: 0 };
  pendingToken = null;
  rateLimitedUntil = 0;
}

function failAuth(code, message) {
  // Si no hay cuenta o el token venció, no tiene sentido reintentar en cada visita
  authFailure = { code, until: Date.now() + 60_000 };
  throw new SpotifyError(message, code);
}

export async function getAccessToken(creds) {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) return tokenCache.value;
  if (Date.now() < authFailure.until) throw new SpotifyError('Esperando reconexión', authFailure.code);

  // Varias visitas a la vez con el token vencido comparten una sola renovación
  pendingToken ??= renewToken(creds).finally(() => { pendingToken = null; });
  return pendingToken;
}

async function renewToken(creds) {
  const auth = await loadAuth();
  if (!auth) failAuth('not_connected', 'No hay cuenta de Spotify conectada');

  let data;
  try {
    data = await requestToken(creds, { grant_type: 'refresh_token', refresh_token: auth.refreshToken });
  } catch (err) {
    // invalid_grant = venció (6 meses) o revocaste el acceso: toca pasar por /api/login
    if (err.code === 'invalid_grant') failAuth('expired', err.message);
    throw err;
  }

  // A veces Spotify entrega un refresh token nuevo: lo guardamos para la próxima
  if (data.refresh_token && data.refresh_token !== auth.refreshToken && auth.source === 'redis') {
    await saveAuth({ ...auth, refreshToken: data.refresh_token })
      .catch(err => console.warn(err.message));
  }

  tokenCache = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in - 60) * 1000,
  };
  return tokenCache.value;
}

async function api(path, token) {
  if (Date.now() < rateLimitedUntil) throw new SpotifyError('Spotify pidió esperar', 'rate_limited');

  const res = await fetch(API_URL + path, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 429) {
    // Insistir antes de tiempo solo alarga el bloqueo
    const seconds = Number(res.headers.get('retry-after')) || 30;
    rateLimitedUntil = Date.now() + seconds * 1000;
    throw new SpotifyError(`Spotify pidió esperar ${seconds} s`, 'rate_limited');
  }
  if (res.status === 204) return null;
  if (res.status === 401) tokenCache.value = null;
  if (!res.ok) throw new SpotifyError(`Spotify ${path} → ${res.status}`, 'spotify_error');
  return res.json();
}

export function getProfile(token) {
  return api('/me', token);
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
    artist:      isEpisode ? item.show?.name : (item.artists ?? []).map(a => a.name).join(', '),
    album:       isEpisode ? item.show?.publisher : item.album?.name,
    cover:       images?.[0]?.url ?? null,
    cover_small: images?.[1]?.url ?? images?.[0]?.url ?? null, // ~300px, para el SVG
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
