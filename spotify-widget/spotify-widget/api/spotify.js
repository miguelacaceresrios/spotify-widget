// ============================================================
//  spotify-widget — api/spotify.js
//  Genera un SVG animado con disco giratorio + espectro radial
// ============================================================

const CLIENT_ID     = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const REFRESH_TOKEN = process.env.SPOTIFY_REFRESH_TOKEN;

// ── Spotify helpers ──────────────────────────────────────────

async function getAccessToken() {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization:
        'Basic ' +
        Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64'),
    },
    body: `grant_type=refresh_token&refresh_token=${REFRESH_TOKEN}`,
  });
  const data = await res.json();
  return data.access_token;
}

async function getCurrentTrack(token) {
  const res = await fetch(
    'https://api.spotify.com/v1/me/player/currently-playing',
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 204 || res.status === 401) return null;
  return res.json();
}

async function fetchImageAsBase64(url) {
  const res  = await fetch(url);
  const buf  = await res.arrayBuffer();
  const mime = res.headers.get('content-type') || 'image/jpeg';
  return { b64: Buffer.from(buf).toString('base64'), mime };
}

// ── SVG builder ──────────────────────────────────────────────

function escX(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max) + '…' : str;
}

function buildSpectrum({ cx, cy, innerR, barCount, maxBarH, minBarH, isPlaying }) {
  let out = '';
  for (let i = 0; i < barCount; i++) {
    const deg     = (i / barCount) * 360;
    // Pseudo-random heights so the static state looks natural
    const seed    = Math.sin(i * 1.618 + 0.5) * 0.5 + 0.5;
    const randH   = Math.round(minBarH + seed * (maxBarH - minBarH));
    const dur     = (0.45 + (i % 9) * 0.07).toFixed(2);
    const delay   = ((i % 13) * 0.055).toFixed(2);

    // Rect coordinates (pointing "up" from circle, rotated around cx/cy)
    const yTop    = cy - innerR - randH;
    const yTopMin = cy - innerR - minBarH;
    const yTopMax = cy - innerR - maxBarH;

    const animateAttrs = isPlaying
      ? `
        <animate attributeName="height"
          values="${minBarH};${maxBarH};${randH};${minBarH}"
          dur="${dur}s" begin="${delay}s" repeatCount="indefinite"/>
        <animate attributeName="y"
          values="${yTopMin};${yTopMax};${yTop};${yTopMin}"
          dur="${dur}s" begin="${delay}s" repeatCount="indefinite"/>`
      : '';

    out += `
    <g transform="rotate(${deg} ${cx} ${cy})">
      <rect x="${cx - 1.5}" y="${yTop}" width="3" height="${randH}"
        fill="#00C853" rx="1.5" opacity="0.85">
        ${animateAttrs}
      </rect>
    </g>`;
  }
  return out;
}

function generateSVG({ trackName, artistName, albumB64, albumMime, isPlaying }) {
  const W        = 440;
  const H        = 190;
  const cx       = 105;       // disc center x
  const cy       = 95;        // disc center y
  const albumR   = 58;        // album art radius
  const innerR   = albumR + 7; // spectrum inner radius
  const barCount = 40;
  const maxBarH  = 22;
  const minBarH  = 3;

  const track  = escX(truncate(trackName,  26));
  const artist = escX(truncate(artistName, 30));

  const spectrum = buildSpectrum({ cx, cy, innerR, barCount, maxBarH, minBarH, isPlaying });

  // Rotating dashes ring (CSS animation — works as <img> in GitHub)
  const rotateAnim = isPlaying
    ? `<animateTransform attributeName="transform" type="rotate"
         from="0 ${cx} ${cy}" to="360 ${cx} ${cy}"
         dur="8s" repeatCount="indefinite"/>`
    : '';

  // Pulsing outer glow ring
  const glowAnim = isPlaying
    ? `<animate attributeName="opacity" values="0.2;0.5;0.2" dur="2s" repeatCount="indefinite"/>`
    : '';

  // Progress bar animation
  const progressAnim = isPlaying
    ? `<rect x="218" y="128" width="0" height="3" fill="#00C853" rx="1.5">
         <animate attributeName="width" from="0" to="198" dur="30s" repeatCount="indefinite"/>
       </rect>`
    : '';

  // Status dot blink
  const dotAnim = isPlaying
    ? `<animate attributeName="opacity" values="1;0.2;1" dur="1.4s" repeatCount="indefinite"/>`
    : '';

  const albumImg = albumB64
    ? `<image href="data:${albumMime};base64,${albumB64}"
         x="${cx - albumR}" y="${cy - albumR}"
         width="${albumR * 2}" height="${albumR * 2}"
         clip-path="url(#albumClip)"
         preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${albumR}" fill="#111a11"/>
       <text x="${cx}" y="${cy + 9}" fill="#00C853" font-size="26"
         text-anchor="middle" font-family="monospace">♪</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg"
  xmlns:xlink="http://www.w3.org/1999/xlink"
  width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">

  <defs>
    <clipPath id="albumClip">
      <circle cx="${cx}" cy="${cy}" r="${albumR}"/>
    </clipPath>
    <radialGradient id="bgGrad" cx="30%" cy="50%">
      <stop offset="0%"   stop-color="#0f1a0f"/>
      <stop offset="100%" stop-color="#0a0a0a"/>
    </radialGradient>
    <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <!-- Background -->
  <rect width="${W}" height="${H}" fill="url(#bgGrad)" rx="14"/>

  <!-- Ambient disc glow -->
  <circle cx="${cx}" cy="${cy}" r="${innerR + maxBarH + 18}"
    fill="none" stroke="#00C853" stroke-width="28" opacity="0.03">
    ${glowAnim}
  </circle>

  <!-- ── Spectrum bars ── -->
  ${spectrum}

  <!-- Outer ring (rotating dashes) -->
  <circle cx="${cx}" cy="${cy}" r="${innerR - 1}"
    fill="none" stroke="#00C853" stroke-width="1.2"
    stroke-dasharray="4 6" opacity="0.35">
    ${rotateAnim}
  </circle>

  <!-- Album art -->
  ${albumImg}

  <!-- Vinyl grooves overlay -->
  <circle cx="${cx}" cy="${cy}" r="${albumR * 0.72}" fill="none"
    stroke="rgba(0,0,0,0.25)" stroke-width="1"/>
  <circle cx="${cx}" cy="${cy}" r="${albumR * 0.5}" fill="none"
    stroke="rgba(0,0,0,0.25)" stroke-width="1"/>

  <!-- Center hole -->
  <circle cx="${cx}" cy="${cy}" r="9" fill="#0a0a0a"
    stroke="#00C853" stroke-width="1" opacity="0.5"/>
  <circle cx="${cx}" cy="${cy}" r="3.5" fill="#00C853" opacity="0.7"/>

  <!-- ── Track info (right panel) ── -->

  <!-- Spotify wordmark area -->
  <text x="218" y="36" fill="#00C853" font-family="'Courier New',monospace"
    font-size="9" letter-spacing="3" opacity="0.9">▶ SPOTIFY</text>

  <!-- Track name -->
  <text x="218" y="68" fill="#eef0ee"
    font-family="'Courier New',monospace" font-size="15" font-weight="bold"
    filter="url(#softGlow)">${track}</text>

  <!-- Artist -->
  <text x="218" y="90" fill="#5a8c5a"
    font-family="'Courier New',monospace" font-size="11" letter-spacing="0.5">${artist}</text>

  <!-- Divider -->
  <line x1="218" y1="105" x2="416" y2="105" stroke="#1e2e1e" stroke-width="1"/>

  <!-- Progress bar track -->
  <rect x="218" y="128" width="198" height="3" fill="#162016" rx="1.5"/>
  ${progressAnim}

  <!-- Status indicator -->
  <circle cx="222" cy="152" r="3.5" fill="${isPlaying ? '#00C853' : '#2a3a2a'}">
    ${isPlaying ? dotAnim : ''}
  </circle>
  <text x="232" y="156" fill="${isPlaying ? '#4ab84a' : '#2a4a2a'}"
    font-family="'Courier New',monospace" font-size="8.5" letter-spacing="1.5">
    ${isPlaying ? 'EN REPRODUCCIÓN' : 'SIN ACTIVIDAD'}
  </text>

  <!-- Footer -->
  <line x1="218" y1="172" x2="416" y2="172" stroke="#111e11" stroke-width="1"/>
  <text x="218" y="182" fill="#1e2e1e"
    font-family="'Courier New',monospace" font-size="7" letter-spacing="2">
    ISOMETRICAL.DEV
  </text>

</svg>`;
}

// ── Handler ──────────────────────────────────────────────────

export default async function handler(req, res) {
  // CORS + cache headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
  res.setHeader('Content-Type', 'image/svg+xml');

  try {
    const token    = await getAccessToken();
    const data     = await getCurrentTrack(token);
    const isPlaying = !!(data?.is_playing && data?.item);

    let trackName  = 'Sin reproducción activa';
    let artistName = '—';
    let albumB64   = null;
    let albumMime  = 'image/jpeg';

    if (isPlaying && data.item) {
      trackName  = data.item.name;
      artistName = data.item.artists.map(a => a.name).join(', ');

      const imgUrl = data.item.album.images[1]?.url
                  || data.item.album.images[0]?.url;
      if (imgUrl) {
        const { b64, mime } = await fetchImageAsBase64(imgUrl);
        albumB64  = b64;
        albumMime = mime;
      }
    }

    const svg = generateSVG({ trackName, artistName, albumB64, albumMime, isPlaying });
    res.status(200).send(svg);

  } catch (err) {
    console.error(err);
    // Return a minimal error SVG so the README doesn't break
    res.status(200).send(`<svg xmlns="http://www.w3.org/2000/svg" width="440" height="190" viewBox="0 0 440 190">
      <rect width="440" height="190" fill="#0a0a0a" rx="14"/>
      <text x="220" y="100" fill="#00C853" font-family="monospace" font-size="12"
        text-anchor="middle">Error conectando con Spotify</text>
    </svg>`);
  }
}
