// ============================================================
//  spotify-widget — api/now-playing.js
//  Devuelve en JSON lo que estás escuchando ahora mismo
// ============================================================

import { getCreds, getNowPlaying } from '../lib/spotify.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const creds = getCreds();
  if (!creds.clientId || !creds.clientSecret || !creds.refreshToken) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({
      status: 'error',
      error: 'not_configured',
      hint: 'Faltan variables de entorno en Vercel. Revisa el README',
    });
  }

  try {
    const data = await getNowPlaying(creds);
    // La CDN de Vercel comparte esta respuesta entre todas las visitas durante
    // unos segundos: menos llamadas a Spotify y a la función (plan gratis feliz)
    res.setHeader('Cache-Control', 'public, s-maxage=5, stale-while-revalidate=10');
    res.status(200).json(data);
  } catch (err) {
    console.error(err);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ status: 'error', error: 'spotify_error' });
  }
}
