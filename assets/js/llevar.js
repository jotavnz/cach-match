/**
 * Caché Match — el mapa para llevar.
 *
 * En el tótem, el plano de la tienda trae un QR: el cliente lo escanea y se
 * lleva su perfume, su vitrina y el plano en el celular mientras camina hacia
 * ella. El enlace dura LLEVAR_MIN minutos.
 *
 * El enlace no lleva los datos, lleva un token. Lo que se pinta vive en
 * Supabase con su hora de vencimiento (supabase/15_mapa_para_llevar.sql), asi
 * que vencido es vencido: cambiar la URL no lo revive. Y queda medido cuantos
 * se llevan el mapa y cuantos lo abren.
 *
 * Aqui esta lo que comparten las dos puntas: el tótem (ui.js) crea el token y
 * dibuja el QR; la pagina del celular (movil.js) lo abre.
 *
 * Si Supabase no contesta o el SQL todavia no se corrio, crearLlevar() falla
 * y el tótem simplemente no enseña el QR: el plano sigue funcionando igual.
 */
import { SHOPIFY } from './recursos.js';

export const LLEVAR_MIN = 15;

const LLEVAR_URL = (SHOPIFY && SHOPIFY.supabaseUrl) || 'https://rlutyrmhinpshuevjkqp.supabase.co';
const LLEVAR_ANON = (SHOPIFY && SHOPIFY.supabaseAnon) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJsdXR5cm1oaW5wc2h1ZXZqa3FwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNDEyNTMsImV4cCI6MjEwODYxNzI1M30.zZozFUn55YScPdmVTv_9zXO-zOc8x9iqlCxSuTmbtSY';
/*  La libreria del QR (qrcode-generator, MIT) no va en el armado: pesa 55 KB
 *  y solo hace falta al abrir el plano en el tótem. Se pide entonces. En la
 *  tienda es cm-qr.js (build-shopify.py la copia con ese nombre). */
const LLEVAR_QR_JS = 'assets/vendor/qrcode-generator-1.4.4.js';
/*  La pagina del celular. En la tienda, la del Match con la plantilla
 *  alternativa `page.mapa` (?view=mapa): no hace falta crear otra pagina en
 *  Shopify. En local, mapa.html junto a index.html. */
const LLEVAR_PAGINA = '/pages/match';

function llevarRpc(nombre, cuerpo) {
  return fetch(`${LLEVAR_URL}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: {
      apikey: LLEVAR_ANON,
      Authorization: 'Bearer ' + LLEVAR_ANON,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(cuerpo)
  }).then(r => r.ok ? r.json() : Promise.reject(new Error(`${nombre}: ${r.status}`)));
}

/** El token nuevo para este perfume y esta vitrina.
 *
 *  `datos` es lo que la pagina del celular enseña ademas del plano: la foto,
 *  el enlace a la ficha y las otras opciones del match (ver
 *  supabase/16_mapa_con_perfumes.sql). */
export function crearLlevar({ sesion, totem, vitrina, sku, perfume, marca, agotado, datos }) {
  return llevarRpc('cm_mapa_crear', {
    p_session: sesion || null, p_totem: totem || null, p_vitrina: String(vitrina),
    p_sku: sku || null, p_perfume: perfume || null, p_marca: marca || null, p_agotado: !!agotado,
    p_datos: datos || null
  }).then(t => {
    if (typeof t !== 'string' || !t) throw new Error('cm_mapa_crear: sin token');
    return t;
  });
}

/** Lo de un token: {vitrina, perfume, ...} o {vencido: true}. */
export function abrirLlevar(token) {
  return llevarRpc('cm_mapa_abrir', { p_token: String(token || '') });
}

/** Toco «Consíguelo en cacheperfumes.com»: se cuenta para la telemetria de
 *  los tótems (supabase/17). Con `keepalive`, porque la pagina se va a la
 *  ficha en ese mismo momento; si falla, da igual, la persona sigue. */
export function clicLlevar(token) {
  try {
    fetch(`${LLEVAR_URL}/rest/v1/rpc/cm_mapa_clic`, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: LLEVAR_ANON, Authorization: 'Bearer ' + LLEVAR_ANON, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: String(token || '') })
    }).catch(() => {});
  } catch { /* nada */ }
}

/** A donde lleva el QR. */
export function enlaceLlevar(token) {
  const m = encodeURIComponent(token);
  if (!SHOPIFY) return new URL(`mapa.html?m=${m}`, location.href).href;
  let url = `${location.origin}${LLEVAR_PAGINA}?view=mapa&m=${m}`;
  /*  Probando con un theme que no es el publicado (theme dev, vista previa),
   *  el celular abriria el publicado, que puede no tener la plantilla. */
  const th = window.Shopify && window.Shopify.theme;
  if (th && th.role && th.role !== 'main' && th.id) url += `&preview_theme_id=${th.id}`;
  return url;
}

let llevarQrListo = null;
function cargarQr() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (!llevarQrListo) {
    llevarQrListo = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = SHOPIFY ? SHOPIFY.base + 'cm-qr.js' : LLEVAR_QR_JS;
      s.onload = () => window.qrcode ? ok(window.qrcode) : mal(new Error('qr: sin libreria'));
      s.onerror = () => { llevarQrListo = null; mal(new Error('qr: no cargo')); };
      document.head.appendChild(s);
    });
  }
  return llevarQrListo;
}

/** El QR de `texto`, como SVG que escala a su caja. */
export async function qrSvg(texto) {
  const qrcode = await cargarQr();
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
