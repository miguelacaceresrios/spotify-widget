// ============================================================
//  spotify-widget — api/login.js
//  Paso único: te manda a Spotify para autorizar el widget
// ============================================================

import { getCreds, redirectUri, SCOPES, page } from '../lib/spotify.js';

export default function handler(req, res) {
  const { clientId, clientSecret, refreshToken } = getCreds();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (refreshToken) {
    return res.status(403).send(page('El widget ya está configurado',
      `<p>Si quieres generar un token nuevo, borra <code>SPOTIFY_REFRESH_TOKEN</code> en Vercel, vuelve a desplegar y entra otra vez aquí.</p>`));
  }
  if (!clientId || !clientSecret) {
    return res.status(500).send(page('Faltan variables',
      `<p>Agrega <code>SPOTIFY_CLIENT_ID</code> y <code>SPOTIFY_CLIENT_SECRET</code> en Vercel → Settings → Environment Variables y vuelve a desplegar.</p>`));
  }

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(req),
    scope: SCOPES,
  });
  res.redirect(302, `https://accounts.spotify.com/authorize?${params}`);
}
