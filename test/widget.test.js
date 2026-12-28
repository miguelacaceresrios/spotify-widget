import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import banner from '../api/banner.js';
import callback from '../api/callback.js';
import login from '../api/login.js';
import nowPlaying from '../api/now-playing.js';
import { parseCookies } from '../lib/http.js';
import { getAccessToken, getNowPlaying, resetAuthCache, tokenExpiry } from '../lib/spotify.js';
import { renderBanner } from '../lib/svg.js';

const creds = { clientId: 'id', clientSecret: 'secreto' };
const realFetch = globalThis.fetch;
let calls;

const track = {
  type: 'track', name: 'Canción', artists: [{ name: 'Uno' }, { name: 'Dos' }], duration_ms: 1000,
  album: { name: 'Disco', images: [] }, external_urls: { spotify: 'https://open.spotify.com/track/1' },
};

/** Cada ruta responde con [estado, cuerpo, cabeceras] o con una función. */
function fakeSpotify(routes) {
  calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    const [, answer] = Object.entries(routes).find(([part]) => String(url).includes(part)) ?? [];
    assert.ok(answer, `llamada inesperada: ${url}`);
    const [status, body, headers] = typeof answer === 'function' ? answer() : answer;
    return new Response(body === null ? null : JSON.stringify(body), { status, headers });
  };
}

const tokenOk = [200, { access_token: 'a', expires_in: 3600 }];

function response() {
  const res = { headers: {}, statusCode: 200 };
  res.setHeader = (name, value) => { res.headers[name.toLowerCase()] = value; };
  res.status = (code) => { res.statusCode = code; return res; };
  res.send = res.json = (body) => { res.body = body; return res; };
  res.redirect = (code, url) => { res.statusCode = code; res.location = url; };
  return res;
}

beforeEach(() => {
  resetAuthCache();
  Object.assign(process.env, {
    SPOTIFY_CLIENT_ID: 'id', SPOTIFY_CLIENT_SECRET: 'secreto',
    SPOTIFY_REFRESH_TOKEN: 'r', WIDGET_ADMIN_KEY: 'clave',
  });
  for (const name of ['REDIS_URL', 'KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL']) delete process.env[name];
});

afterEach(() => { globalThis.fetch = realFetch; });

test('diez visitas a la vez piden un solo token', async () => {
  fakeSpotify({ '/api/token': tokenOk });
  await Promise.all(Array.from({ length: 10 }, () => getAccessToken(creds)));
  assert.equal(calls.length, 1);
});

test('si Spotify pide esperar, no se le insiste', async () => {
  fakeSpotify({ '/api/token': tokenOk, 'currently-playing': [429, {}, { 'retry-after': '20' }] });
  await assert.rejects(getNowPlaying(creds), { code: 'rate_limited' });
  const before = calls.length;
  await assert.rejects(getNowPlaying(creds), { code: 'rate_limited' });
  assert.equal(calls.length, before);
});

test('un token vencido no se reintenta en cada visita', async () => {
  fakeSpotify({ '/api/token': [400, { error: 'invalid_grant' }] });
  await assert.rejects(getAccessToken(creds), { code: 'expired' });
  await assert.rejects(getAccessToken(creds), { code: 'expired' });
  assert.equal(calls.length, 1);
});

test('si no suena nada muestra lo último que se escuchó', async () => {
  fakeSpotify({
    '/api/token': tokenOk,
    'currently-playing': [204, null],
    'recently-played': [200, { items: [{ played_at: '2026-12-28T10:00:00Z', track }] }],
  });
  const data = await getNowPlaying(creds);
  assert.equal(data.status, 'recent');
  assert.equal(data.artist, 'Uno, Dos');
});

test('sin cuenta conectada el JSON lo dice y no sale un error 500', async () => {
  delete process.env.SPOTIFY_REFRESH_TOKEN;
  const res = response();
  await nowPlaying({ query: {} }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error, 'not_connected');
});

test('el banner es SVG también cuando Spotify falla', async () => {
  fakeSpotify({ '/api/token': [500, {}] });
  const res = response();
  await banner({ query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /^<svg/);
});

test('un título con HTML no se cuela en el SVG', () => {
  const svg = renderBanner({
    data: { status: 'playing', title: '<script>x</script> & "y"', artist: 'A', progress_ms: 1, duration_ms: 2 },
    lang: 'es', rounded: true, cover: null,
  });
  assert.doesNotMatch(svg, /<script/);
  assert.match(svg, /&lt;script/);
});

test('conectar la cuenta exige la clave', async () => {
  const denied = response();
  await login({ query: { key: 'otra' }, headers: { host: 'x.test' } }, denied);
  assert.equal(denied.statusCode, 403);

  const allowed = response();
  await login({ query: { key: 'clave' }, headers: { host: 'x.test' } }, allowed);
  const target = new URL(allowed.location);
  assert.equal(target.host, 'accounts.spotify.com');
  assert.match(allowed.headers['set-cookie'], new RegExp(`sw_state=${target.searchParams.get('state')};`));
});

test('el regreso de Spotify se rechaza si no empezó aquí', async () => {
  fakeSpotify({});
  for (const cookie of [undefined, 'sw_state=otro', 'sw_state=%E0%A4%A']) {
    const res = response();
    await callback({ query: { code: 'c', state: 's' }, headers: { host: 'x.test', cookie } }, res);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(calls.length, 0);
});

test('una cookie mal formada se deja como vino', () => {
  assert.deepEqual(parseCookies('a=1; b=%E0%A4%A; c=x%20y'), { a: '1', b: '%E0%A4%A', c: 'x y' });
});

test('el token vence 180 días después de autorizar', () => {
  assert.equal(tokenExpiry('2026-01-01T00:00:00Z').expiresAt, '2026-06-30T00:00:00.000Z');
  assert.deepEqual(tokenExpiry('no es fecha'), { expiresAt: null, daysLeft: null });
});
