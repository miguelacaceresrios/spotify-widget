// ============================================================
//  spotify-widget — lib/http.js
//  Utilidades web: páginas simples, cookies y comparación segura
// ============================================================

import crypto from 'node:crypto';

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function parseCookies(header = '') {
  return Object.fromEntries(
    header.split(';')
      .map(part => part.trim().split('='))
      .filter(([name, value]) => name && value !== undefined)
      .map(([name, ...rest]) => [name, decode(rest.join('='))])
  );
}

// Una cookie mal formada no debe tumbar la página: se deja como vino
function decode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Compara sin filtrar por tiempo cuántos caracteres coinciden
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function page(title, body) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="icon" href="data:,">
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
         box-sizing: border-box; background: #121212; color: #eee;
         font: 15px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 560px; width: 100%; }
  h1 { font-size: 22px; margin: 0 0 12px; color: #fff; }
  a { color: #1ed760; }
  code, textarea { font-family: ui-monospace, Consolas, monospace; }
  code { background: #2a2a2a; padding: 1px 6px; border-radius: 4px; word-break: break-all; }
  textarea { width: 100%; box-sizing: border-box; height: 110px; padding: 12px; border-radius: 8px;
             border: 1px solid #1ed760; background: #000; color: #1ed760; font-size: 13px; resize: none; }
  ol { padding-left: 20px; }
  .button { display: inline-block; margin-top: 8px; padding: 10px 18px; border-radius: 6px;
            background: #1ed760; color: #000; font-weight: 600; text-decoration: none; }
</style>
</head>
<body><main><h1>${escapeHtml(title)}</h1>${body}</main></body>
</html>`;
}

export function sendPage(res, status, title, body) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).send(page(title, body));
}
