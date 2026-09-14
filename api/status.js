// ============================================================
//  spotify-widget — api/status.js
//  Diagnóstico: ¿está todo configurado? ¿cuántos días le quedan al token?
// ============================================================

import { getCreds, getAccessToken, tokenExpiry } from '../lib/spotify.js';
import { hasRedis, loadAuth } from '../lib/store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  const creds = getCreds();
  const configured = Boolean(creds.clientId && creds.clientSecret);

  let auth = null;
  let storageError = null;
  try {
    auth = await loadAuth();
  } catch (err) {
    storageError = err.message;
  }

  let token = 'not_connected';
  if (configured && auth) {
    try {
      await getAccessToken(creds);
      token = 'ok';
    } catch (err) {
      token = err.code || 'error';
    }
  }

  const { expiresAt, daysLeft } = tokenExpiry(auth?.authorizedAt);

  res.status(200).json({
    configured,
    storage: hasRedis() ? 'redis' : 'env',
    admin_key: Boolean(process.env.WIDGET_ADMIN_KEY?.trim()),
    token,
    token_source: auth?.source ?? null,
    authorized_at: auth?.authorizedAt ?? null,
    expires_at: expiresAt,
    days_left: daysLeft,
    ...(storageError && { storage_error: storageError }),
  });
}
