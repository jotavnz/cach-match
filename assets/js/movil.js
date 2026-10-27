/**
 * Caché Match — la pagina del celular a la que lleva el QR del tótem.
 *
 * En la tienda es /pages/match?view=mapa&m=<token> (sections/cache-mapa,
 * layout propio, sin el header de la tienda); en local, mapa.html?m=<token>.
 *
 * Pide el token a Supabase (llevar.js) y pinta el perfume, su vitrina, como
 * llegar y el plano grande, con una cuenta atras. Vencido o inventado, lo
 * dice y manda a hacer el Match otra vez. Sin conexion, ofrece reintentar.
 */
import { t } from './idioma.js';
import { hayMapa, mapaTienda, mapaAsesor } from './mapa.js';
import { abrirLlevar, clicLlevar, LLEVAR_MIN } from './llevar.js';

const movilEsc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ICO_RELOJ = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICO_SIN_RED = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0"/><path d="M12 20h.01"/></svg>';

let movilReloj = null;

function movilPintar(html, estado) {
  const n = document.getElementById('llevar');
  n.dataset.estado = estado;
  n.querySelector('.llevar-cuerpo').innerHTML = html;
}

function movilAviso(ico, titulo, texto, boton) {
  movilPintar(`
    <section class="llevar-aviso">
      ${ico}
      <h1>${movilEsc(titulo)}</h1>
      <p>${movilEsc(texto)}</p>
      ${boton ? `<button type="button" class="llevar-btn" data-act="otra-vez">${movilEsc(boton)}</button>` : ''}
    </section>`, 'aviso');
}

function movilVencido() {
  clearInterval(movilReloj);
  document.getElementById('llevarReloj').textContent = '';
  movilAviso(ICO_RELOJ, t('llevarVencido'), t('llevarVencidoAyuda', { min: LLEVAR_MIN }));
}

/** mm:ss que quedan, contando con la hora de Supabase y no la del celular. */
function movilCuenta(venceEn, desfase) {
  const reloj = document.getElementById('llevarReloj');
  const tic = () => {
    const ms = venceEn - (Date.now() + desfase);
    if (ms <= 0) return movilVencido();
    const s = Math.ceil(ms / 1000);
    reloj.textContent = t('llevarVence', { t: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` });
    reloj.classList.toggle('ya-casi', s <= 120);
  };
  tic();
  movilReloj = setInterval(tic, 1000);
}

/*  Las fichas de la tienda, con el origen marcado: asi se sabe en las
 *  estadisticas de Shopify cuanto se vende desde el QR del tótem. */
function movilFicha(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', 'totem');
    u.searchParams.set('utm_medium', 'qr');
    u.searchParams.set('utm_campaign', 'cache-match');
    return u.href;
  } catch { return null; }
}

const movilFoto = (src, clase) => `<div class="${clase}">${src
  ? `<img src="${movilEsc(src)}" alt="" loading="lazy">` : ''}</div>`;
const movilVitrina = v => v ? `<span class="vitrina">${movilEsc(t('vitrina', { v }))}</span>` : '';

/*  Las opciones de la lista son botones, no enlaces: tocar una enseña ESE
 *  perfume arriba, con su vitrina en el plano. A la ficha se va con el boton
 *  de comprar del que este arriba. */
function movilOtra(o, i) {
  return `<li><button type="button" class="llevar-otra" data-ver="${i}">
      ${movilFoto(o.imagen, 'llevar-otra-foto')}
      <div class="llevar-otra-txt">
        <p class="llevar-otra-marca">${movilEsc(o.marca || '')}</p>
        <p class="llevar-otra-nombre">${movilEsc(o.nombre || '')}</p>
        <p class="llevar-otra-donde">${i === 0 ? `<span class="llevar-tu-match">${movilEsc(t('tuMatch'))}</span>` : ''}${movilVitrina(o.vitrina)}${o.agotado
          ? `<span class="agotado">${movilEsc(t('llevarAgotado'))}</span>` : ''}</p>
      </div>
      <svg class="llevar-flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
    </button></li>`;
}

/*  El match y sus otras opciones, en una lista: el 0 es el match. */
let movilTodos = [];

/** Pinta el perfume `i` arriba (su foto, vitrina, plano y ficha) y los demas
 *  en la lista, en su orden de siempre. */
function movilVer(i) {
  const o = movilTodos[i];
  const v = o.vitrina ? String(o.vitrina) : '';
  const ficha = movilFicha(o.url);
  const resto = movilTodos.map((x, k) => [x, k]).filter(([, k]) => k !== i);
  movilPintar(`
    <section class="llevar-hero">
      ${movilFoto(o.imagen, 'llevar-foto')}
      <div class="llevar-hero-txt">
        <p class="mapa-eyebrow">${movilEsc(t(i === 0 ? 'tuMatch' : 'llevarTambien'))}${o.marca ? ` · ${movilEsc(o.marca)}` : ''}</p>
        <h1 class="llevar-perfume">${movilEsc(o.nombre || t('vitrina', { v }))}</h1>
        <p class="llevar-donde">${movilVitrina(v)}${o.agotado ? `<span class="agotado">${movilEsc(t('agotado'))}</span>` : ''}</p>
      </div>
    </section>

    ${hayMapa(v) ? `
    <section class="llevar-bloque">
      <p class="llevar-como">${movilEsc(t('mapaDir' + v))}</p>
      <div class="llevar-plano">${mapaTienda(v, { grande: true })}</div>
    </section>` : ''}

    ${mapaAsesor(o.agotado)}

    ${ficha ? `<a class="llevar-btn llevar-comprar" href="${movilEsc(ficha)}">
      ${movilEsc(t(o.agotado ? 'llevarVerWeb' : 'llevarComprar'))}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>` : ''}

    ${resto.length ? `
    <section class="llevar-bloque">
      <h2 class="llevar-h2">${movilEsc(t(i === 0 ? 'tambienTeQuedan' : 'llevarMasOpciones'))}</h2>
      <ul class="llevar-otras">${resto.map(([x, k]) => movilOtra(x, k)).join('')}</ul>
    </section>` : ''}`, 'mapa');
}

function movilMapa(d) {
  const extra = d.datos || {};
  movilTodos = [
    { nombre: d.perfume, marca: d.marca, imagen: extra.imagen, url: extra.url,
      vitrina: d.vitrina, agotado: d.agotado },
    ...(extra.otras || []).filter(o => o && o.nombre)
  ];
  movilVer(0);
  const desfase = d.ahora ? Date.parse(d.ahora) - Date.now() : 0;
  movilCuenta(Date.parse(d.vence_en), desfase);
}

async function movilAbrir() {
  const token = new URLSearchParams(location.search).get('m');
  if (!token) return movilVencido();
  movilPintar(`<div class="llevar-cargando" aria-label="${movilEsc(t('llevarCargando'))}"><i></i><i></i><i></i></div>`, 'cargando');
  try {
    const d = await abrirLlevar(token);
    if (!d || d.vencido) return movilVencido();
    movilMapa(d);
  } catch {
    movilAviso(ICO_SIN_RED, t('llevarSinRed'), t('llevarSinRedAyuda'), t('llevarReintentar'));
  }
}

document.getElementById('llevar').addEventListener('click', e => {
  if (e.target.closest('[data-act="otra-vez"]')) movilAbrir();
  if (e.target.closest('.llevar-comprar')) clicLlevar(new URLSearchParams(location.search).get('m'));
  const ver = e.target.closest('[data-ver]');
  if (ver) {
    movilVer(Number(ver.dataset.ver));
    // arriba, donde ahora esta ese perfume
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
});
document.documentElement.lang = t('llevarLang');
movilAbrir();
