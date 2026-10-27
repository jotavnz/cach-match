/**
 * Caché Match — el plano de la tienda, para el tótem.
 *
 * Al tocar «Vitrina 3» en el resultado se abre el plano visto desde arriba,
 * con un poco de volumen: cada mueble tiene su cara de enfrente, como si se
 * mirara desde la entrada. La vitrina del perfume se ilumina, las demas se
 * apagan, y un haz de luz va del tótem («Estás aquí») hasta ella.
 *
 * ES UN PLANO DE DEMO (oct. 2026): la tienda todavia no tiene vitrinas
 * numeradas ni plano, asi que este es inventado. Tiene las seis vitrinas que
 * reparte el modo demo de vitrinas.js, y depende del mismo interruptor: con
 * VITRINAS_DEMO en false el plano desaparece junto con las vitrinas
 * inventadas. Cuando haya plano de verdad se redibuja MAPA_VITRINAS y lo de
 * alrededor; el resto (abrirlo, iluminar, el camino) sirve igual.
 *
 * Todo es un SVG en un texto: sin imagenes que cargar y nitido en cualquier
 * pantalla. Medidas en unidades del viewBox, NUNCA en rem: dentro de la
 * tienda el rem se reescribe y en un SVG no existe la variable (ver
 * build-shopify.py).
 */
import { VITRINAS_DEMO } from './vitrinas.js';
import { t } from './idioma.js';

/*  Las seis vitrinas: su hueco en el suelo (x, y, ancho, fondo), el punto de
 *  enfrente al que llega el camino y el camino desde el tótem. Numeradas en
 *  el sentido del reloj desde la izquierda de la entrada. Los caminos rodean
 *  la mesa del centro y la caja. */
const MAPA_VITRINAS = {
  1: { x: 96,  y: 392, w: 46,  d: 196, ruta: 'M500 612V490H172' },
  2: { x: 96,  y: 156, w: 46,  d: 196, ruta: 'M500 612V470H300V254H172' },
  3: { x: 196, y: 86,  w: 268, d: 46,  ruta: 'M500 612V470H330V164' },
  4: { x: 536, y: 86,  w: 268, d: 46,  ruta: 'M500 612V470H670V164' },
  5: { x: 858, y: 156, w: 46,  d: 196, ruta: 'M500 612V470H828V254' },
  6: { x: 858, y: 392, w: 46,  d: 196, ruta: 'M500 612V490H828' }
};
const MAPA_ALTO = 20;   // lo que sobresale una vitrina del suelo
const MAPA_FRASCOS = ['#d6a75c', '#e3b3a6', '#9c8f83', '#a9c3ba', '#2e2925', '#cfae6d', '#e8d6b8', '#b97a6a'];

/** Si hay plano para esa vitrina. Solo el de demo, y solo sus seis. */
export function hayMapa(v) {
  return VITRINAS_DEMO && String(v || '').trim() in MAPA_VITRINAS;
}

/*  Un mueble con volumen: la sombra en el suelo, la cara de enfrente y la de
 *  arriba, que sube `h`. Se pinta de atras hacia delante para que lo de
 *  delante tape lo de atras. */
function mapaMueble(x, y, w, d, h, arriba, frente, extra = '') {
  return `
    <rect x="${x + 4}" y="${y + 6}" width="${w}" height="${d}" rx="4" fill="#1c1a18" opacity=".16" filter="url(#cmm-difuso)"/>
    <rect x="${x}" y="${y + d - h}" width="${w}" height="${h}" rx="3" fill="${frente}"/>
    <rect x="${x}" y="${y - h}" width="${w}" height="${d}" rx="3" fill="${arriba}" ${extra}/>`;
}

/** Frascos vistos desde arriba, en fila a lo largo del mueble. */
function mapaFila(x, y, w, d, semilla) {
  const largo = w >= d;
  const n = Math.floor(((largo ? w : d) - 18) / 22);
  const ini = (largo ? x + w / 2 : y + d / 2) - (n - 1) * 11;
  let s = '';
  for (let i = 0; i < n; i++) {
    const cx = largo ? ini + i * 22 : x + w / 2;
    const cy = largo ? y + d / 2 : ini + i * 22;
    const c = MAPA_FRASCOS[(i * 3 + semilla) % MAPA_FRASCOS.length];
    s += `<rect x="${cx - 5}" y="${cy - 6}" width="10" height="13" rx="2.5" fill="${c}"/>
          <rect x="${cx - 2.5}" y="${cy - 9.5}" width="5" height="4" rx="1" fill="#1c1a18" opacity=".55"/>`;
  }
  return s;
}

function mapaVitrina(n, v, elegida, k) {
  const h = MAPA_ALTO;
  const top = v.y - h;
  const cx = v.x + v.w / 2, cy = top + v.d / 2;
  const clase = elegida ? 'mapa-v es-la' : 'mapa-v';
  return `
    <g class="${clase}"${elegida ? ' filter="url(#cmm-brillo)"' : ''}>
      ${mapaMueble(v.x, v.y, v.w, v.d, h, 'url(#cmm-vitrina)', '#d6ccbc', 'stroke="#d9cdb9"')}
      <rect x="${v.x + 5}" y="${top + 5}" width="${v.w - 10}" height="${v.d - 10}" rx="3"
            fill="#fffaf0" stroke="#cfb27a" stroke-opacity=".7" stroke-width="1.2"/>
      ${mapaFila(v.x, top, v.w, v.d, n)}
    </g>
    ${elegida ? `<rect class="mapa-aro" x="${v.x - 5}" y="${top - 5}" width="${v.w + 10}" height="${v.d + 10}"
                       rx="7" fill="none" stroke="#c9a24f" stroke-width="3"/>` : ''}
    <g class="mapa-num${elegida ? ' es-la' : ''}">
      ${elegida ? `<circle class="mapa-onda" cx="${cx}" cy="${cy}" r="${18 * k}" fill="none" stroke="#c9a24f" stroke-width="2"/>` : ''}
      <circle cx="${cx}" cy="${cy}" r="${(elegida ? 18 : 13) * k}" fill="${elegida ? '#1c1a18' : '#fffdf9'}"
              stroke="${elegida ? '#c9a24f' : 'rgba(28,26,24,.18)'}" stroke-width="${elegida ? 3 : 1}"/>
      <text x="${cx}" y="${cy}" dy=".35em" text-anchor="middle" font-size="${(elegida ? 17 : 13) * k}"
            font-weight="700" fill="${elegida ? '#fffdf9' : '#1c1a18'}">${n}</text>
    </g>`;
}

/** Una planta en una maceta, vista desde arriba. */
function mapaPlanta(cx, cy) {
  const hojas = [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) =>
    `<ellipse cx="${cx}" cy="${cy - 11}" rx="6" ry="13" fill="${i % 2 ? '#6f8a62' : '#56704b'}"
              transform="rotate(${a} ${cx} ${cy})"/>`).join('');
  return `
    <circle cx="${cx + 3}" cy="${cy + 5}" r="21" fill="#1c1a18" opacity=".14" filter="url(#cmm-difuso)"/>
    <circle cx="${cx}" cy="${cy}" r="19" fill="#cbbfae"/>
    ${hojas}
    <circle cx="${cx}" cy="${cy}" r="5" fill="#7d9a6e"/>`;
}

/** El plano entero, con la vitrina `v` encendida.
 *
 *  `grande`: para el celular (movil.js). Ahi el plano cabe a lo ancho de la
 *  pantalla, sin deslizarlo de lado: se recorta el margen de la base
 *  (viewBox) y los numeros y rotulos van al doble, que a 360px es lo que se
 *  lee. El «Estás aquí» baja a la puerta: al doble se montaba en la caja. */
export function mapaTienda(v, { grande = false } = {}) {
  const elegida = String(v || '').trim();
  const k = grande ? 2 : 1;
  const luces = [];
  for (const y of [150, 260, 370, 480, 590]) {
    for (const x of [150, 266, 383, 500, 616, 733, 850]) {
      luces.push(`<circle cx="${x}" cy="${y}" r="46" fill="url(#cmm-luz)"/>
                  <circle cx="${x}" cy="${y}" r="3" fill="#fff" stroke="rgba(28,26,24,.10)"/>`);
    }
  }
  const sel = MAPA_VITRINAS[elegida];
  const [fx, fy] = sel ? fin(sel.ruta) : [0, 0];
  const foco = sel ? `<ellipse class="mapa-foco" cx="${sel.x + sel.w / 2}" cy="${sel.y + sel.d / 2}"
                               rx="190" ry="150" fill="url(#cmm-foco)"/>` : '';
  const ruta = sel ? `
    <path d="${sel.ruta}" fill="none" stroke="#e8c77a" stroke-width="14" stroke-opacity=".22"
          stroke-linecap="round" stroke-linejoin="round" filter="url(#cmm-difuso)"/>
    <path d="${sel.ruta}" fill="none" stroke="#c9a24f" stroke-width="4" stroke-opacity=".55"
          stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 11"/>
    <path class="mapa-haz" d="${sel.ruta}" pathLength="1000" fill="none" stroke="#b8873b" stroke-width="5"
          stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="150 1000"/>
    <circle cx="${fx}" cy="${fy}" r="7"
            fill="#c9a24f" stroke="#fffdf9" stroke-width="3"/>` : '';

  const vitrinas = Object.entries(MAPA_VITRINAS)
    .map(([n, vit]) => mapaVitrina(n, vit, n === elegida, k)).join('');

  return `
  <svg class="mapa-svg${grande ? ' grande' : ''}" viewBox="${grande ? '64 30 872 702' : '0 0 1000 740'}" role="img"
       aria-label="${t('mapaAlt', { v: t('vitrina', { v: elegida }) })}">
    <defs>
      <pattern id="cmm-piso" width="56" height="56" patternUnits="userSpaceOnUse">
        <rect width="56" height="56" fill="#f1ebe1"/>
        <path d="M56 0H0V56" fill="none" stroke="rgba(28,26,24,.06)"/>
        <circle cx="14" cy="20" r="1" fill="rgba(28,26,24,.06)"/>
        <circle cx="40" cy="38" r="1.2" fill="rgba(28,26,24,.05)"/>
        <circle cx="30" cy="9" r=".8" fill="rgba(28,26,24,.06)"/>
      </pattern>
      <radialGradient id="cmm-luz">
        <stop offset="0" stop-color="#fff" stop-opacity=".95"/>
        <stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="cmm-foco">
        <stop offset="0" stop-color="#f6d98e" stop-opacity=".75"/>
        <stop offset=".55" stop-color="#f6d98e" stop-opacity=".25"/>
        <stop offset="1" stop-color="#f6d98e" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="cmm-vitrina" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffefb"/>
        <stop offset="1" stop-color="#f3ede2"/>
      </linearGradient>
      <linearGradient id="cmm-vidrio" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#d9e7e9"/>
        <stop offset=".5" stop-color="#eef5f6"/>
        <stop offset="1" stop-color="#d9e7e9"/>
      </linearGradient>
      <filter id="cmm-difuso" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="5"/>
      </filter>
      <filter id="cmm-brillo" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="0" stdDeviation="9" flood-color="#e2b75c" flood-opacity=".9"/>
      </filter>
    </defs>

    <!-- la base y el pasillo de afuera -->
    <rect x="24" y="16" width="952" height="712" rx="28" fill="#e9e3d8"/>
    ${grande ? '' : `<text class="mapa-rotulo" x="500" y="708" text-anchor="middle" font-size="15">${t('mapaEntrada')}</text>
    <path d="M500 690v-18m-7 7 7-7 7 7" fill="none" stroke="#6f6a63" stroke-width="2" stroke-linecap="round"
          stroke-linejoin="round"/>`}

    <!-- el suelo, las luces del techo y el foco de la vitrina -->
    <rect x="90" y="80" width="820" height="560" fill="url(#cmm-piso)"/>
    <g opacity=".85">${luces.join('')}</g>
    ${foco}

    <!-- la mesa del centro, con su alfombra y sus bancas -->
    <rect x="350" y="282" width="300" height="160" rx="14" fill="#e2d8c8" stroke="#d4c7b3" stroke-width="2"/>
    ${mapaMueble(352, 324, 34, 72, 14, '#b98a5a', '#8f6943', 'rx="9"')}
    ${mapaMueble(614, 324, 34, 72, 14, '#b98a5a', '#8f6943', 'rx="9"')}
    ${mapaMueble(400, 312, 200, 96, 22, '#fbf8f3', '#cfc5b6', 'stroke="#e4ddd2"')}
    <path d="M412 300c40 10 70-8 110 4s60 14 70 6M420 350c30-8 60 6 100-2" fill="none"
          stroke="#e6dfd4" stroke-width="1.5"/>
    ${mapaFila(410, 296, 180, 30, 2)}
    ${mapaFila(410, 330, 180, 30, 5)}

    <!-- una peana redonda con lo nuevo -->
    <ellipse cx="254" cy="572" rx="34" ry="30" fill="#1c1a18" opacity=".15" filter="url(#cmm-difuso)"/>
    <rect x="222" y="548" width="64" height="18" fill="#d6ccbc"/>
    <circle cx="254" cy="566" r="32" fill="#d6ccbc"/>
    <circle cx="254" cy="548" r="32" fill="#fbf8f3" stroke="#e4ddd2"/>
    <circle cx="254" cy="548" r="22" fill="none" stroke="#cfb27a" stroke-opacity=".7"/>
    ${mapaFila(232, 538, 44, 20, 1)}

    <!-- las paredes -->
    ${mapaMueble(74, 64, 852, 16, 26, '#2a2521', '#3d3631')}
    ${mapaMueble(74, 64, 16, 592, 26, '#2a2521', '#3d3631')}
    ${mapaMueble(910, 64, 16, 592, 26, '#2a2521', '#3d3631')}

    ${mapaPlanta(140, 116)}
    ${mapaPlanta(860, 116)}

    <!-- las vitrinas -->
    ${vitrinas}

    <!-- la caja -->
    ${mapaMueble(688, 576, 156, 40, 24, '#3b342e', '#2a2420')}
    <rect x="700" y="560" width="34" height="22" rx="3" fill="#f3efe8" opacity=".9"/>
    <text class="mapa-rotulo claro" x="790" y="575" text-anchor="middle" font-size="${13 * k}">${t('mapaCaja')}</text>

    <!-- la entrada: vidrio con la puerta abierta en medio -->
    ${mapaMueble(74, 640, 366, 12, 8, 'url(#cmm-vidrio)', '#b7cdd1')}
    ${mapaMueble(560, 640, 366, 12, 8, 'url(#cmm-vidrio)', '#b7cdd1')}
    <path d="M440 640l40 44M560 640l-40 44" stroke="#9fb6ba" stroke-width="3" stroke-linecap="round"/>
    <path d="M440 640a60 60 0 0 0 40 44M560 640a60 60 0 0 1-40 44" fill="none" stroke="#9fb6ba"
          stroke-dasharray="3 5"/>

    <!-- el camino -->
    ${ruta}

    <!-- el tótem y quien lo esta usando -->
    ${mapaMueble(448, 584, 26, 18, 34, '#1c1a18', '#2e2925')}
    <rect x="452" y="553" width="18" height="12" rx="2" fill="#fff6dc" opacity=".9"/>
    <g class="mapa-yo">
      <circle class="mapa-onda" cx="500" cy="612" r="10" fill="none" stroke="#1c1a18" stroke-width="2"/>
      <circle cx="500" cy="612" r="9" fill="#1c1a18" stroke="#fffdf9" stroke-width="3"/>
    </g>
    ${grande
      ? `<rect x="${500 - 56 * k}" y="${690 - 15 * k}" width="${112 * k}" height="${30 * k}" rx="${15 * k}" fill="#1c1a18"/>
         <text class="mapa-rotulo claro" x="500" y="690" dy=".35em" text-anchor="middle" font-size="${13 * k}">`
      : `<rect x="518" y="597" width="112" height="30" rx="15" fill="#1c1a18"/>
         <text class="mapa-rotulo claro" x="574" y="612" dy=".35em" text-anchor="middle" font-size="13">`}${t('mapaEstasAqui')}</text>
  </svg>`;
}

/** Donde acaba un camino: el ultimo punto de su `d`. */
function fin(d) {
  let x = 0, y = 0;
  for (const [, letra, n] of d.matchAll(/([MHV])([\d ]+)/g)) {
    const v = n.trim().split(/\s+/).map(Number);
    if (letra === 'M') [x, y] = v;
    if (letra === 'H') x = v[0];
    if (letra === 'V') y = v[0];
  }
  return [x, y];
}

const mapaEsc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Lo de dentro del panel: el titulo, como llegar, el plano y que hacer al
 *  llegar (cogerlo o hablar con un asesor). Con `llevar`, el hueco del QR
 *  (llevar.js), que ui.js rellena cuando Supabase le da el enlace. */
export function mapaPanel(v, perfume, agotado, { llevar = false } = {}) {
  const n = String(v).trim();
  return `
    <header class="mapa-cab">
      <p class="mapa-eyebrow">${perfume ? mapaEsc(t('mapaEyebrowDe', { p: perfume })) : t('mapaEyebrow')}</p>
      <h2 class="mapa-titulo">${t('vitrina', { v: n })}</h2>
      <p class="mapa-como">${t('mapaDir' + n)}</p>
    </header>
    <div class="mapa-escena">${mapaTienda(n)}</div>
    <div class="mapa-pie">
      ${mapaAsesor(agotado)}
      ${llevar ? '<div class="mapa-llevar" hidden></div>' : ''}
    </div>`;
}

/** La nota de que hacer al llegar: cogerlo o hablar con un asesor. */
export function mapaAsesor(agotado) {
  return `
    <p class="mapa-asesor">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
      <span>${t(agotado ? 'mapaAsesorAgotado' : 'mapaAsesor')}</span>
    </p>`;
}
