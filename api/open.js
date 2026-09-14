// ============================================================
//  spotify-widget — api/open.js
//  Redirige a la canción que suena. En un README los enlaces no pueden
//  cambiar solos, así que el <img> del banner apunta aquí.
// ============================================================

import { getCreds, getNowPlaying } from '../lib/spotify.js';

export default async function handler(req, res) {
  let url = 'https://open.spotify.com';
  const creds = getCreds();
  if (creds.clientId && creds.clientSecret) {
    try {
      const data = await getNowPlaying(creds);
      if (data.url) url = data.url;
    } catch (err) {
      console.warn(err.message);
    }
  }
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(302, url);
}
