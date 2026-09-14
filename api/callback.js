// ============================================================
//  spotify-widget — api/callback.js
//  Spotify vuelve aquí: guardamos el token (Redis) o te lo mostramos
// ============================================================

import {
  getCreds, redirectUri, requestToken, getProfile, tokenExpiry, resetAuthCache,
} from '../lib/spotify.js';
import { hasRedis, saveAuth } from '../lib/store.js';
import { escapeHtml, parseCookies, safeEqual, sendPage } from '../lib/http.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Evento de todo el día en Google Calendar, 7 días antes de que venza el token
function reminderLink(expiresAt, origin) {
  const remind = new Date(new Date(expiresAt).getTime() - 7 * DAY_MS);
  const ymd = date => date.toISOString().slice(0, 10).replace(/-/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'Reconectar el widget de Spotify',
    dates: `${ymd(remind)}/${ymd(new Date(remind.getTime() + DAY_MS))}`,
    details: `El token de Spotify del widget vence el ${formatDate(expiresAt)}.\n`
           + `Reconéctalo entrando a ${origin}/api/login?key=TU_CLAVE`,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function formatDate(iso) {
  return new Intl.DateTimeFormat('es', { dateStyle: 'long' }).format(new Date(iso));
}

export default async function handler(req, res) {
  // La cookie de "state" solo sirve una vez
  res.setHeader('Set-Cookie', 'sw_state=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0');

  const { code, error, state } = req.query;
  if (error) {
    return sendPage(res, 400, 'No se pudo autorizar',
      `<p>Spotify respondió: <code>${escapeHtml(error)}</code></p>`);
  }

  const expected = parseCookies(req.headers.cookie).sw_state;
  if (!code || !state || !safeEqual(String(state), String(expected ?? ''))) {
    return sendPage(res, 400, 'Sesión de login inválida',
      `<p>El enlace expiró o no empezó en este sitio. Vuelve a entrar a <code>/api/login?key=TU_CLAVE</code>.</p>`);
  }

  const creds = getCreds();
  const redirect = redirectUri(req);
  const origin = new URL(redirect).origin;

  let data;
  try {
    data = await requestToken(creds, { grant_type: 'authorization_code', code, redirect_uri: redirect });
  } catch (err) {
    console.error(err);
    return sendPage(res, 500, 'Error pidiendo el token',
      `<p><code>${escapeHtml(err.message)}</code></p>
       <p>Revisa que la Redirect URI en el dashboard de Spotify sea exactamente
          <code>${escapeHtml(redirect)}</code></p>`);
  }

  const authorizedAt = new Date().toISOString();
  const { expiresAt } = tokenExpiry(authorizedAt);
  const profile = await getProfile(data.access_token).catch(() => null);
  const account = profile?.display_name || profile?.id || null;

  const reminder = `
    <p>Spotify pide volver a conectar cada 6 meses. Este token vence el <b>${formatDate(expiresAt)}</b>.</p>
    <a class="button" href="${escapeHtml(reminderLink(expiresAt, origin))}" target="_blank" rel="noopener">
      📅 Agregar recordatorio a Google Calendar
    </a>`;

  if (hasRedis()) {
    try {
      await saveAuth({ refreshToken: data.refresh_token, authorizedAt, account });
      resetAuthCache();
    } catch (err) {
      console.error(err);
      return sendPage(res, 500, 'No se pudo guardar el token',
        `<p><code>${escapeHtml(err.message)}</code></p><p>Revisa <code>REDIS_URL</code> (o la conexión de Upstash) en Vercel → Storage.</p>`);
    }
    return sendPage(res, 200, '¡Conectado! 🎧',
      `<p>${account ? `Cuenta: <b>${escapeHtml(account)}</b>. ` : ''}El widget ya está mostrando tu música,
         no tienes que tocar nada más en Vercel.</p>
       ${reminder}
       <p><a href="/">Ver el banner</a></p>`);
  }

  // Modo manual: sin Redis hay que pegar el token en Vercel
  sendPage(res, 200, '¡Listo! Este es tu refresh token',
    `<textarea readonly onclick="this.select()">${escapeHtml(data.refresh_token)}</textarea>
     <ol>
       <li>En Vercel → <b>Settings → Environment Variables</b> crea <code>SPOTIFY_REFRESH_TOKEN</code> con ese valor.</li>
       <li>Crea también <code>SPOTIFY_AUTHORIZED_AT</code> = <code>${authorizedAt}</code> para que <code>/api/status</code> sepa cuándo vence.</li>
       <li>Ve a <b>Deployments</b> → los tres puntitos del último → <b>Redeploy</b>.</li>
     </ol>
     <p>No se lo pases a nadie: con esto se puede ver lo que escuchas.</p>
     <p>💡 Si conectas Redis (README), la próxima vez el token se guarda solo.</p>
     ${reminder}`);
}
