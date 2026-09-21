/**
 * Caché Match — tarjeta para compartir.
 *
 * Dibuja en canvas una pieza 1080x1920 (formato historia) con el match:
 * wordmark, tarjeta principal con estrellas y razones, y dos alternativas.
 *
 * Nota sobre imagenes: solo 11 de los 824 productos disponibles traen URL
 * de foto propia, asi que el visual por defecto es la firma olfativa
 * generada de los acordes, igual que en la pantalla de resultado. Si la
 * foto existe pero no permite CORS, se cae a la firma en vez de fallar:
 * un canvas contaminado no se puede exportar.
 */

import { cleanName, initials, sigPair } from './format.js';

const W = 1080;
const H = 1920;

/**
 * Geometria medida pixel a pixel sobre assets/compartir.jpg (1080x1920)
 * con scripts/measure-ref.html. No son valores estimados: cada baseline y
 * cada alto sale de escanear las bandas de tinta de la referencia.
 */
const X = 85;              // margen lateral
const CW = 910;            // ancho de la tarjeta principal
const CARD_Y = 290;        // borde superior de la tarjeta
const PHOTO_H = 689;       // alto del visual
const PANEL_H = 419;       // alto del panel claro   (termina en 1398)

const WORDMARK_SIZE = 68,  WORDMARK_BASE = 122;
const PERFUME_SIZE = 18,   PERFUME_BASE = 151;
const HEAD_SIZE = 46,      HEAD_BASE = 233;

const STARS_Y = 1047;
const SCORE_SIZE = 30;
const BRAND_SIZE = 32,     BRAND_BASE = 1140;
const NAME_SIZE = 52,      NAME_BASE = 1203;
const PARA_SIZE = 30,      PARA_BASE = 1268, PARA_PITCH = 38, PARA_W = 710;

const OTHERS_SIZE = 46,    OTHERS_BASE = 1497;
const ALT_Y = 1544, ALT_H = 144, ALT_GAP = 35;   // el segundo cierra en 1867
const ALT_BRAND_SIZE = 29, ALT_NAME_SIZE = 40;

const INK = '#17181a';
const INK_SOFT = '#5c5f5c';
const SURFACE = '#f5f5f5';   // el panel de la referencia es neutro, no calido
const BG = '#e5e2d5';
const BLOOM = '#c6c2af';
const GOLD = '#c9a227';

const SANS = "'Plus Jakarta Sans', system-ui, sans-serif";
const SERIF = "'Cormorant Garamond', Georgia, serif";

/* ------------------------------------------------------------ primitivas -- */

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, rr); return; }
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Texto con espaciado entre letras. ctx.letterSpacing no esta en todos los
 * navegadores, asi que se dibuja caracter por caracter.
 */
function tracked(ctx, text, cx, y, spacing) {
  const chars = [...text];
  const total = chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0)
    + spacing * (chars.length - 1);
  let x = cx - total / 2;
  for (const c of chars) {
    ctx.fillText(c, x, y);
    x += ctx.measureText(c).width + spacing;
  }
}

/** Parte el texto en lineas que caben en `max`. Devuelve las lineas usadas. */
function wrap(ctx, text, max, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > max && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) return lines;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

/** Recorta con puntos suspensivos en vez de cortar la palabra a medias. */
function ellipsize(ctx, text, max) {
  let t = String(text);
  if (ctx.measureText(t).width <= max) return t;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.replace(/[\s,.-]+$/, '') + '…';
}

function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.42 : r;
    const ang = -Math.PI / 2 + i * Math.PI / 5;
    const fn = i ? 'lineTo' : 'moveTo';
    ctx[fn](cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
  }
  ctx.closePath();
}

/** Cinco estrellas con relleno proporcional al score (85% -> 4.25). */
function stars(ctx, x, y, score) {
  const R = 26;
  const GAP = 62;
  const filled = score / 20;

  for (let i = 0; i < 5; i++) {
    const cx = x + R + i * GAP;
    star(ctx, cx, y, R);
    ctx.fillStyle = 'rgba(23,24,26,.13)';
    ctx.fill();

    const part = Math.max(0, Math.min(1, filled - i));
    if (!part) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - R, y - R, R * 2 * part, R * 2);
    ctx.clip();
    star(ctx, cx, y, R);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.restore();
  }
}

/* ---------------------------------------------------------------- fondo --- */

function background(ctx) {
  // La referencia va de rgb(225,222,207) arriba a rgb(207,202,183) abajo:
  // un oscurecimiento vertical, no manchas radiales sueltas.
  const v = ctx.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, '#e9e6da');
  v.addColorStop(0.55, BG);
  v.addColorStop(1, '#cfcab7');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);

  // Una sola mancha suave abajo a la derecha, como la pantalla de resultado.
  const g = ctx.createRadialGradient(W * 1.02, H * 0.98, 0, W * 1.02, H * 0.98, W);
  g.addColorStop(0, BLOOM + 'cc');
  g.addColorStop(1, BLOOM + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/* -------------------------------------------------------------- imagenes -- */

/** Carga una imagen apta para exportar, o null si no se puede. */
function loadImage(src) {
  return new Promise(resolve => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
    setTimeout(() => resolve(null), 4000);   // no bloquear el compartir
  });
}

/**
 * Rellena un rect con la foto del producto o, cuando no hay (el caso de 813
 * de los 824 disponibles), con la firma olfativa.
 *
 * La firma no es un cuadro vacio con una inicial gigante: lleva el monograma
 * a tamaño contenido y debajo los acordes del perfume, que es informacion
 * real y llena el espacio como lo llenaria una fotografia.
 */
function fillVisual(ctx, p, img, x, y, w, h, opts = {}) {
  if (img) {
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return;
  }

  const [a, b] = sigPair(p);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  // Halo suave para que el degradado plano tenga algo de volumen.
  const halo = ctx.createRadialGradient(
    x + w * 0.34, y + h * 0.3, 0, x + w * 0.34, y + h * 0.3, w * 0.78);
  halo.addColorStop(0, 'rgba(255,255,255,.34)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x, y, w, h);

  const { mark = 0, accords = false } = opts;
  if (!mark) return;

  const cx = x + w / 2;
  const cy = y + h / 2;
  const prev = ctx.textAlign;
  ctx.textAlign = 'center';

  ctx.fillStyle = 'rgba(255,255,255,.62)';
  ctx.font = `800 ${mark}px ${SANS}`;
  ctx.fillText(initials(p), cx, cy + mark * 0.34 - (accords ? 30 : 0));

  if (accords) {
    const list = (p.accords || []).slice(0, 3).join('   ·   ').toUpperCase();
    if (list) {
      ctx.fillStyle = 'rgba(255,255,255,.72)';
      ctx.font = `600 22px ${SANS}`;
      tracked(ctx, list, cx, cy + 62, 4);
    }
  }
  ctx.textAlign = prev;
}

/* ----------------------------------------------------------------- pieza -- */

/**
 * @param {object} opts
 * @param {object} opts.top     producto principal
 * @param {object[]} opts.alts  alternativas (se usan 2)
 * @param {string[]} opts.why   razones del match
 * @returns {Promise<Blob>}
 */
export async function buildShareCard({ top, alts = [], why = [] }) {
  await ensureFonts();

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';

  const images = await Promise.all(
    [top, ...alts.slice(0, 2)].map(p => loadImage(p && p.image))
  );

  background(ctx);

  /* --- wordmark --- */
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = `600 ${WORDMARK_SIZE}px ${SERIF}`;
  tracked(ctx, 'CACHÉ', W / 2, WORDMARK_BASE, 7);
  ctx.font = `500 ${PERFUME_SIZE}px ${SANS}`;
  tracked(ctx, 'PERFUME', W / 2, PERFUME_BASE, 9);

  /* --- titular: "Tu match" normal + "perfecto" en negra --- */
  ctx.textAlign = 'left';
  ctx.font = `400 ${HEAD_SIZE}px ${SANS}`;
  const lead = 'Tu match ';
  ctx.fillText(lead, X, HEAD_BASE);
  const leadW = ctx.measureText(lead).width;
  ctx.font = `800 ${HEAD_SIZE}px ${SANS}`;
  ctx.fillText('perfecto', X + leadW, HEAD_BASE);

  /* --- tarjeta principal --- */
  ctx.save();
  roundRect(ctx, X, CARD_Y, CW, PHOTO_H + PANEL_H, 34);
  ctx.clip();
  fillVisual(ctx, top, images[0], X, CARD_Y, CW, PHOTO_H, { mark: 116, accords: true });
  ctx.fillStyle = SURFACE;
  ctx.fillRect(X, CARD_Y + PHOTO_H, CW, PANEL_H);
  ctx.restore();

  const mid = X + CW / 2;

  /* --- estrellas + afinidad, como un solo grupo centrado --- */
  const scoreText = `${top.score}% de afinidad`;
  ctx.font = `400 ${SCORE_SIZE}px ${SANS}`;
  const scoreW = ctx.measureText(scoreText).width;
  const starsW = 4 * 62 + 52;
  const groupX = mid - (starsW + 26 + scoreW) / 2;
  stars(ctx, groupX, STARS_Y, top.score);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(scoreText, groupX + starsW + 26, STARS_Y + 11);

  /* --- marca --- */
  ctx.textAlign = 'center';
  ctx.fillStyle = INK_SOFT;
  ctx.font = `400 ${BRAND_SIZE}px ${SANS}`;
  ctx.fillText(ellipsize(ctx, top.brand, CW - 120), mid, BRAND_BASE);

  /* --- nombre: una linea como en la referencia; si no cabe, dos mas chicas
         y el parrafo baja, siempre dentro del panel --- */
  const name = cleanName(top);
  let nameSize = NAME_SIZE;
  ctx.font = `800 ${nameSize}px ${SANS}`;
  let nameLines = [name];
  if (ctx.measureText(name).width > CW - 90) {
    nameSize = 42;
    ctx.font = `800 ${nameSize}px ${SANS}`;
    nameLines = wrap(ctx, name, CW - 90, 2);
  }
  ctx.fillStyle = INK;
  let ny = NAME_BASE;
  for (const line of nameLines) {
    ctx.fillText(line, mid, ny);
    ny += nameSize * 1.08;
  }

  /* --- razones --- */
  const paraBase = nameLines.length > 1 ? PARA_BASE + 44 : PARA_BASE;
  const maxLines = nameLines.length > 1 ? 2 : 3;
  ctx.font = `400 ${PARA_SIZE}px ${SANS}`;
  ctx.fillStyle = INK_SOFT;
  let py = paraBase;
  /*  Las clausulas vienen del motor en minuscula, porque en pantalla se
   *  cosen en un parrafo con "y". Aqui se separan con punto, asi que hay que
   *  levantar la inicial de cada una: sin esto salia "abre cuero sobre un
   *  fondo amaderado. esta pensado para las horas...". */
  const mayus = t => t.charAt(0).toUpperCase() + t.slice(1);
  const prose = why.map(mayus).join('. ') + (why.length ? '.' : '');
  for (const line of wrap(ctx, prose, PARA_W, maxLines)) {
    ctx.fillText(line, mid, py);
    py += PARA_PITCH;
  }

  /* --- alternativas --- */
  const pick = alts.slice(0, 2);
  if (pick.length) {
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = `400 ${OTHERS_SIZE}px ${SANS}`;
    ctx.fillText('Otros que también te van', X, OTHERS_BASE);

    let ay = ALT_Y;
    pick.forEach((p, i) => {
      ctx.save();
      roundRect(ctx, X, ay, CW, ALT_H, 28);
      ctx.fillStyle = SURFACE;
      ctx.fill();
      ctx.restore();

      const pad = 14;
      const thumb = ALT_H - pad * 2;
      ctx.save();
      roundRect(ctx, X + pad, ay + pad, thumb, thumb, 20);
      ctx.clip();
      fillVisual(ctx, p, images[i + 1], X + pad, ay + pad, thumb, thumb, { mark: 40 });
      ctx.restore();

      const tx = X + pad + thumb + 26;
      const room = CW - (pad + thumb + 26) - 34;
      ctx.fillStyle = INK_SOFT;
      ctx.font = `400 ${ALT_BRAND_SIZE}px ${SANS}`;
      ctx.fillText(ellipsize(ctx, p.brand, room), tx, ay + 51);
      ctx.fillStyle = INK;
      ctx.font = `800 ${ALT_NAME_SIZE}px ${SANS}`;
      ctx.fillText(ellipsize(ctx, cleanName(p), room), tx, ay + 97);

      ay += ALT_H + ALT_GAP;
    });
  }

  return toBlob(canvas);
}

/** toBlob promisificado, con aviso claro si el canvas quedo contaminado. */
function toBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('canvas vacio')), 'image/png');
    } catch (err) {
      reject(err);   // SecurityError: alguna imagen no permitio CORS
    }
  });
}

/** Las fuentes tienen que estar listas antes de medir y dibujar texto. */
async function ensureFonts() {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`800 60px ${SANS}`),
      document.fonts.load(`400 32px ${SANS}`),
      document.fonts.load(`500 78px ${SERIF}`)
    ]);
    await document.fonts.ready;
  } catch { /* se dibuja con la fuente de sistema */ }
}
