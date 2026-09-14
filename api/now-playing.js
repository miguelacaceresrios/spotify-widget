// ============================================================
//  spotify-widget — api/now-playing.js
//  Devuelve en JSON lo que estás escuchando ahora mismo
// ============================================================

import { getCreds, getNowPlaying } from '../lib/spotify.js';

const AUTH_ERRORS = ['not_connected', 'expired'];

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const creds = getCreds();
  if (!creds.clientId || !creds.clientSecret) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({
      status: 'error',
      error: 'not_configured',
      hint: 'Faltan SPOTIFY_CLIENT_ID o SPOTIFY_CLIENT_SECRET en Vercel. Revisa el README',
    });
  }

  try {
    const data = await getNowPlaying(creds);
    // La CDN de Vercel comparte esta respuesta entre todas las visitas durante
    // unos segundos: menos llamadas a Spotify y a la función (plan gratis feliz)
    res.setHeader('Cache-Control', 'public, s-maxage=5, stale-while-revalidate=10');
    res.status(200).json(data);
  } catch (err) {
    console.error(err.message);
    if (AUTH_ERRORS.includes(err.code)) {
      res.setHeader('Cache-Control', 'public, s-maxage=30');
      return res.status(503).json({
        status: 'error',
        error: err.code,
        hint: 'Conecta tu cuenta en /api/login?key=TU_CLAVE',
      });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ status: 'error', error: 'spotify_error' });
  }
}
