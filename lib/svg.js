// ============================================================
//  spotify-widget — lib/svg.js
//  Dibuja el banner como SVG para el README de GitHub
//  (GitHub no permite iframes ni JavaScript, solo imágenes)
// ============================================================

import { readFileSync } from 'node:fs';
import { CHARS, WIDTHS } from './font-metrics.js';

const W = 840;
const H = 150;
const PAD = 16;
const COVER = H - PAD * 2;
const TEXT_X = PAD + COVER + 22;
const RIGHT = W - 24;

const GREEN = '#1ed760';
const LOGO = 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z';

const TEXT = {
  es: { playing: 'Sonando ahora', paused: 'En pausa', recent: 'Escuchado', offline: 'Sin actividad',
        nothing: 'Nada sonando ahora', silence: 'Spotify está en silencio',
        error: 'Sin conexión con Spotify', setup: 'Falta configurar el widget' },
  en: { playing: 'Now Playing', paused: 'Paused', recent: 'Played', offline: 'Offline',
        nothing: 'Nothing playing', silence: 'Spotify is quiet right now',
        error: 'Can’t reach Spotify', setup: 'Widget not configured yet' },
};

// ── Fuentes ──────────────────────────────────────────────────
// Dentro de un <img> el SVG no puede cargar nada de afuera, así que van incrustadas

function loadFont(weight) {
  try {
    return readFileSync(new URL(`../assets/fonts/poppins-${weight}.woff2`, import.meta.url)).toString('base64');
  } catch {
    return null;
  }
}

const FONT_CSS = [400, 600, 700]
  .map(weight => [weight, loadFont(weight)])
  .filter(([, b64]) => b64)
  .map(([weight, b64]) => `@font-face{font-family:P;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format("woff2")}`)
  .join('');

const FAMILY = `P,'Segoe UI',Helvetica,Arial,sans-serif`;

// ── Medir y cortar texto ─────────────────────────────────────

const charIndex = new Map([...CHARS].map((ch, i) => [ch, i]));

export function textWidth(text, size, weight = 400) {
  const table = WIDTHS[weight];
  let units = 0;
  for (const ch of text) {
    const i = charIndex.get(ch);
    units += i === undefined ? 1000 : table[i]; // emojis, kanji, etc.: se asume ancho completo
  }
  return (units / 1000) * size;
}

export function fitText(text, size, weight, maxWidth) {
  if (textWidth(text, size, weight) <= maxWidth) return text;
  const chars = [...text];
  while (chars.length && textWidth(chars.join('').trimEnd() + '…', size, weight) > maxWidth) chars.pop();
  return chars.join('').trimEnd() + '…';
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function ago(iso, lang) {
  const diff = (new Date(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  for (const [unit, secs] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
  }
  return rtf.format(0, 'minute');
}

// ── Demo ─────────────────────────────────────────────────────

const DEMO_COVER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2d3a6b"/><stop offset=".55" stop-color="#c9637a"/><stop offset="1" stop-color="#f3b36b"/>
  </linearGradient></defs>
  <rect width="300" height="300" fill="url(#s)"/>
  <circle cx="150" cy="190" r="62" fill="#ffd9a0" opacity=".9"/>
  <rect y="200" width="300" height="100" fill="#1b2140"/>
  <path d="M0 214h300M30 232h240M70 250h160M110 268h80" stroke="#f3b36b" stroke-width="4" opacity=".55"/>
</svg>`;

export const DEMO_COVER = { b64: Buffer.from(DEMO_COVER_SVG).toString('base64'), mime: 'image/svg+xml' };

export function demoData(lang) {
  return {
    status: 'playing',
    title: lang === 'en' ? 'Sunset Boulevard' : 'Atardecer en la costa',
    artist: 'Los Ejemplos',
    duration_ms: 183000,
    progress_ms: 67000,
  };
}

// ── Banner ───────────────────────────────────────────────────

export function renderBanner({ data, lang = 'es', rounded = true, cover = null }) {
  const T = TEXT[lang] ?? TEXT.es;
  const status = data?.status ?? 'offline';
  const hasTrack = ['playing', 'paused', 'recent'].includes(status) && data.title;
  const playing = status === 'playing';

  const title = hasTrack ? data.title : T.nothing;
  const subtitle = hasTrack
    ? data.artist ?? ''
    : data?.error
      ? (['not_configured', 'not_connected'].includes(data.error) ? T.setup : T.error)
      : T.silence;
  const pillText = status === 'recent' && data.played_at
    ? `${T.recent} ${ago(data.played_at, lang)}`
    : (T[status] ?? T.offline);

  const art = hasTrack && cover ? `data:${cover.mime};base64,${cover.b64}` : null;

  // Fila de arriba: logo · "Spotify" · pill de estado
  const brandW = textWidth('Spotify', 13, 600);
  const pillX = TEXT_X + 24 + brandW + 10;
  const pillPadL = playing ? 25 : 10;
  const pillW = textWidth(pillText, 11, 600) + pillPadL + 10;

  // Barra de progreso
  const barW = RIGHT - TEXT_X - 46;
  const duration = data?.duration_ms || 0;
  const showProgress = hasTrack && status !== 'recent' && duration > 0;
  const progress = Math.min(data?.progress_ms || 0, duration);
  const fillW = showProgress ? (barW * progress) / duration : 0;
  const remaining = (duration - progress) / 1000;

  const label = hasTrack ? `${pillText}: ${title} · ${subtitle}` : `${title} · ${subtitle}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
<style>
${FONT_CSS}
text{font-family:${FAMILY}}
.eq rect{transform-box:fill-box;transform-origin:50% 100%;animation:eq .9s ease-in-out infinite}
.eq rect:nth-child(2){animation-delay:-.3s}
.eq rect:nth-child(3){animation-delay:-.6s}
@keyframes eq{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}
@media (prefers-reduced-motion:reduce){.eq rect{animation:none}}
</style>
<defs>
  <clipPath id="card"><rect width="${W}" height="${H}" rx="${rounded ? 18 : 0}"/></clipPath>
  <clipPath id="coverClip"><rect x="${PAD}" y="${PAD}" width="${COVER}" height="${COVER}" rx="10"/></clipPath>
  <filter id="blur" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
    <feGaussianBlur stdDeviation="40"/>
    <feColorMatrix type="saturate" values="1.4"/>
  </filter>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
    <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity=".5"/>
  </filter>
  <linearGradient id="shade" x1="0" x2="1">
    <stop offset="0" stop-color="#000" stop-opacity=".62"/>
    <stop offset=".55" stop-color="#000" stop-opacity=".42"/>
    <stop offset="1" stop-color="#000" stop-opacity=".6"/>
  </linearGradient>
  ${art ? `<image id="art" width="300" height="300" preserveAspectRatio="xMidYMid slice" href="${art}"/>` : ''}
</defs>

<g clip-path="url(#card)">
  <rect width="${W}" height="${H}" fill="#181818"/>
  ${art ? `<g filter="url(#blur)"><use href="#art" transform="translate(-105 -450) scale(3.5)"/></g>` : ''}
  <rect width="${W}" height="${H}" fill="url(#shade)"/>

  <rect x="${PAD}" y="${PAD}" width="${COVER}" height="${COVER}" rx="10" fill="#282828" filter="url(#shadow)"/>
  ${art
    ? `<g clip-path="url(#coverClip)"><use href="#art" transform="translate(${PAD} ${PAD}) scale(${COVER / 300})"/></g>`
    : `<path d="${LOGO}" fill="${GREEN}" transform="translate(${PAD + COVER / 2 - 25} ${PAD + COVER / 2 - 25}) scale(${50 / 24})"/>`}

  <path d="${LOGO}" fill="${GREEN}" transform="translate(${TEXT_X} 26) scale(.75)"/>
  <text x="${TEXT_X + 24}" y="40" fill="#fff" font-size="13" font-weight="600">Spotify</text>

  <rect x="${pillX}" y="25" width="${pillW}" height="20" rx="10" fill="${playing ? GREEN : 'rgba(255,255,255,.18)'}"/>
  ${playing ? `<g class="eq" fill="#000">
    <rect x="${pillX + 9}" y="30" width="2" height="10" rx="1"/>
    <rect x="${pillX + 13}" y="30" width="2" height="10" rx="1"/>
    <rect x="${pillX + 17}" y="30" width="2" height="10" rx="1"/>
  </g>` : ''}
  <text x="${pillX + pillPadL}" y="39" fill="${playing ? '#000' : '#fff'}" font-size="11" font-weight="600">${esc(pillText)}</text>

  <text x="${TEXT_X}" y="86" fill="#fff" font-size="30" font-weight="700" letter-spacing="-.3">${esc(fitText(title, 30, 700, RIGHT - TEXT_X))}</text>
  <text x="${TEXT_X}" y="110" fill="#fff" fill-opacity=".72" font-size="15">${esc(fitText(subtitle, 15, 400, RIGHT - TEXT_X))}</text>

  ${showProgress ? `
  <rect x="${TEXT_X}" y="124" width="${barW}" height="4" rx="2" fill="#fff" fill-opacity=".25"/>
  <rect x="${TEXT_X}" y="124" width="${fillW.toFixed(1)}" height="4" rx="2" fill="#fff">
    ${playing && remaining > 0 ? `<animate attributeName="width" from="${fillW.toFixed(1)}" to="${barW}" dur="${remaining.toFixed(1)}s" fill="freeze"/>` : ''}
  </rect>
  <text x="${RIGHT}" y="130" fill="#fff" fill-opacity=".72" font-size="11" text-anchor="end">${fmt(duration)}</text>` : ''}
</g>
</svg>`;
}
