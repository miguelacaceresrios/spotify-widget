// ============================================================
//  spotify-widget — api/banner.js
//  El banner como imagen SVG, para el README de tu perfil de GitHub
//  Uso: <img src="https://TU-URL/api/banner">   (?lang=en  ?rounded=0  ?demo)
// ============================================================

import { getCreds, getNowPlaying } from '../lib/spotify.js';
import { renderBanner, demoData, DEMO_COVER } from '../lib/svg.js';

// La portada va incrustada: GitHub no deja que un SVG cargue imágenes externas
async function fetchCover(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const mime = res.headers.get('content-type') || 'image/jpeg';
    return { b64: Buffer.from(await res.arrayBuffer()).toString('base64'), mime };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const lang = req.query.lang === 'en' ? 'en' : 'es';
  const rounded = req.query.rounded !== '0';

  let data;
  let cover = null;
  let cdnSeconds = 10;

  if ('demo' in req.query) {
    data = demoData(lang);
    cover = DEMO_COVER;
  } else {
    const creds = getCreds();
    try {
      if (!creds.clientId || !creds.clientSecret) throw Object.assign(new Error('not_configured'), { code: 'not_configured' });
      data = await getNowPlaying(creds);
      const coverUrl = data.cover_small || data.cover;
      if (coverUrl) cover = await fetchCover(coverUrl);
    } catch (err) {
      console.error(err.message);
      const code = ['not_configured', 'not_connected', 'expired'].includes(err.code) ? err.code : 'spotify_error';
      data = { status: 'offline', error: code };
      cdnSeconds = code === 'spotify_error' ? 0 : 30;
    }
  }

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  // GitHub guarda copia de las imágenes: "no-cache" le dice que la vuelva a pedir.
  // La CDN de Vercel sí la guarda unos segundos para no llamar a Spotify en cada vista.
  res.setHeader('Cache-Control', 'no-cache, max-age=0');
  if (cdnSeconds) res.setHeader('Vercel-CDN-Cache-Control', `max-age=${cdnSeconds}`);
  res.status(200).send(renderBanner({ data, lang, rounded, cover }));
}
