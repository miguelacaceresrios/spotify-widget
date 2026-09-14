// ============================================================
//  spotify-widget — api/callback.js
//  Spotify vuelve aquí y te mostramos tu refresh token
// ============================================================

import { getCreds, redirectUri, requestToken, page, escapeHtml } from '../lib/spotify.js';

export default async function handler(req, res) {
  const creds = getCreds();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (creds.refreshToken) {
    return res.status(403).send(page('El widget ya está configurado', '<p>No hay nada que hacer aquí 💚</p>'));
  }

  const { code, error } = req.query;
  if (error || !code) {
    return res.status(400).send(page('No se pudo autorizar',
      `<p>Spotify respondió: <code>${escapeHtml(error || 'sin código')}</code></p>
       <p><a href="/api/login" style="color:#1ed760">Intentar de nuevo</a></p>`));
  }

  try {
    const data = await requestToken(creds, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(req),
    });

    res.status(200).send(page('¡Listo! Este es tu refresh token',
      `<textarea readonly onclick="this.select()">${escapeHtml(data.refresh_token)}</textarea>
       <ol>
         <li>Cópialo completo.</li>
         <li>En Vercel → tu proyecto → <b>Settings → Environment Variables</b> crea
             <code>SPOTIFY_REFRESH_TOKEN</code> con ese valor.</li>
         <li>Ve a <b>Deployments</b> → los tres puntitos del último → <b>Redeploy</b>.</li>
       </ol>
       <p>No se lo pases a nadie: con esto se puede ver lo que escuchas.</p>`));
  } catch (err) {
    console.error(err);
    res.status(500).send(page('Error pidiendo el token',
      `<p><code>${escapeHtml(err.message)}</code></p>
       <p>Revisa que la Redirect URI en el dashboard de Spotify sea exactamente
          <code>${escapeHtml(redirectUri(req))}</code></p>`));
  }
}
