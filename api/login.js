// ============================================================
//  spotify-widget — api/login.js
//  Te manda a Spotify para conectar (o reconectar) tu cuenta
//  Uso: /api/login?key=TU_WIDGET_ADMIN_KEY
// ============================================================

import crypto from 'node:crypto';
import { getCreds, redirectUri, SCOPES } from '../lib/spotify.js';
import { hasRedis, loadAuth } from '../lib/store.js';
import { safeEqual, sendPage } from '../lib/http.js';

export default async function handler(req, res) {
  const { clientId, clientSecret } = getCreds();
  if (!clientId || !clientSecret) {
    return sendPage(res, 500, 'Faltan variables',
      `<p>Agrega <code>SPOTIFY_CLIENT_ID</code> y <code>SPOTIFY_CLIENT_SECRET</code> en Vercel → Settings → Environment Variables y vuelve a desplegar.</p>`);
  }

  const adminKey = process.env.WIDGET_ADMIN_KEY?.trim();
  const keyOk = Boolean(adminKey) && safeEqual(String(req.query.key ?? ''), adminKey);

  // Sin clave solo se permite la primera conexión en modo manual (sin Redis),
  // porque ahí el token solo se muestra y no se guarda.
  // Con Redis el token se guarda solo, así que nadie más debe poder conectar su cuenta.
  const firstManualSetup = !hasRedis() && !(await loadAuth());

  if (!keyOk && !firstManualSetup) {
    if (!adminKey) {
      return sendPage(res, 403, 'Falta WIDGET_ADMIN_KEY',
        `<p>Crea en Vercel la variable <code>WIDGET_ADMIN_KEY</code> con una contraseña que inventes, redespliega y entra a
         <code>/api/login?key=TU_CLAVE</code>.</p>`);
    }
    return sendPage(res, 403, 'Clave incorrecta',
      `<p>Entra con <code>/api/login?key=TU_CLAVE</code>, usando el valor de <code>WIDGET_ADMIN_KEY</code>.</p>`);
  }

  // "state" evita que alguien te haga llegar a /api/callback con un código ajeno
  const state = crypto.randomBytes(16).toString('hex');
  res.setHeader('Set-Cookie', `sw_state=${state}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  res.setHeader('Cache-Control', 'no-store');

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(req),
    scope: SCOPES,
    state,
    show_dialog: 'true',
  });
  res.redirect(302, `https://accounts.spotify.com/authorize?${params}`);
}
