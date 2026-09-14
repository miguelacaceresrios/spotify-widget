// ============================================================
//  spotify-widget — lib/store.js
//  Dónde vive el refresh token:
//   · Upstash Redis (recomendado): /api/login lo guarda solo
//   · Variable SPOTIFY_REFRESH_TOKEN: hay que pegarlo a mano y redesplegar
// ============================================================

const KEY = 'spotify-widget:auth';

// Vercel → Storage → Upstash for Redis crea estas variables solas
function redisConfig() {
  const url   = (process.env.KV_REST_API_URL   || process.env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  return url && token ? { url, token } : null;
}

export const hasRedis = () => Boolean(redisConfig());

async function redis(...command) {
  const { url, token } = redisConfig();
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`Redis ${command[0]}: ${data.error || res.status}`);
  return data.result;
}

// → { refreshToken, authorizedAt, account, source } o null si no hay cuenta conectada
export async function loadAuth() {
  if (hasRedis()) {
    const raw = await redis('GET', KEY);
    if (raw) return { ...JSON.parse(raw), source: 'redis' };
  }
  const refreshToken = process.env.SPOTIFY_REFRESH_TOKEN?.trim();
  if (refreshToken) {
    return {
      refreshToken,
      authorizedAt: process.env.SPOTIFY_AUTHORIZED_AT?.trim() || null,
      account: null,
      source: 'env',
    };
  }
  return null;
}

export async function saveAuth({ refreshToken, authorizedAt, account = null }) {
  if (!hasRedis()) throw new Error('Redis no está configurado');
  await redis('SET', KEY, JSON.stringify({ refreshToken, authorizedAt, account }));
}
