// ============================================================
//  spotify-widget — lib/store.js
//  Dónde vive el refresh token:
//   · Redis (recomendado): /api/login lo guarda solo
//       - Redis Cloud u otro Redis normal → REDIS_URL
//       - Upstash                          → KV_REST_API_URL + KV_REST_API_TOKEN
//   · Variable SPOTIFY_REFRESH_TOKEN: hay que pegarlo a mano y redesplegar
// ============================================================

const KEY = 'spotify-widget:auth';

function redisConfig() {
  const restUrl   = (process.env.KV_REST_API_URL   || process.env.UPSTASH_REDIS_REST_URL)?.trim();
  const restToken = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (restUrl && restToken) return { kind: 'rest', url: restUrl, token: restToken };

  const url = process.env.REDIS_URL?.trim();
  if (url) return { kind: 'tcp', url };

  return null;
}

export const hasRedis = () => Boolean(redisConfig());

// ── Upstash (HTTP) ───────────────────────────────────────────

async function restCommand({ url, token }, command) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(4000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`Redis ${command[0]}: ${data.error || res.status}`);
  return data.result;
}

// ── Redis normal (TCP) ───────────────────────────────────────
// La conexión se reutiliza mientras la función siga "caliente"

let client = null;

async function tcpCommand({ url }, command) {
  if (!client?.isReady) {
    client?.destroy();
    const { createClient } = await import('redis');
    client = createClient({
      url,
      socket: {
        connectTimeout: 5000,
        reconnectStrategy: retries => (retries > 2 ? false : 200),
      },
    });
    client.on('error', err => console.warn('Redis:', err.message));
    try {
      await client.connect();
    } catch (err) {
      client = null;
      throw new Error(`Redis: no se pudo conectar (${err.message})`);
    }
  }
  return client.sendCommand(command);
}

function redis(...command) {
  const config = redisConfig();
  return config.kind === 'rest' ? restCommand(config, command) : tcpCommand(config, command);
}

// ── API ──────────────────────────────────────────────────────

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
