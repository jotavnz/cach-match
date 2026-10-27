/**
 * Caché Match — el admin en vivo de la tienda.
 *
 * En la tienda el Match esta en tótems, afuera (`/pages/match?totem=entrada`).
 * Adentro, quien atiende tiene esto abierto en una tablet o un celular y ve
 * en vivo quien esta haciendo el Match en cada tótem, en que pregunta va y
 * que perfume le salio. Suena y avisa cuando alguien empieza y cuando le sale
 * su resultado: es el momento de acercarse con el frasco.
 *
 * No hay datos nuevos: cada pregunta y cada resultado ya los escribe track.js
 * al instante. Esto los ESCUCHA con Supabase Realtime, que solo entrega las
 * filas que la RLS deja leer, y eso solo se le deja a la cuenta del admin
 * (supabase/14_en_vivo.sql).
 *
 * Al abrir se pinta la foto de las ultimas horas (cm_admin('envivo')) y desde
 * ahi todo llega solo. Si la conexion se cae y vuelve, se pide la foto otra
 * vez para no perder lo que paso mientras tanto.
 *
 * La sesion de Supabase se queda guardada en el aparato (supabase-js la
 * renueva sola): la tablet de la tienda se deja abierta todo el dia sin
 * volver a poner la contraseña.
 */
import { QUESTIONS } from './questions.js';
import { recurso, SHOPIFY } from './recursos.js';
import { vitrinaDelProducto } from './vitrinas.js';
import { paginar, controlesPagina } from './paginar.js';

const VIVO_URL = 'https://rlutyrmhinpshuevjkqp.supabase.co';
const VIVO_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJsdXR5cm1oaW5wc2h1ZXZqa3FwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNDEyNTMsImV4cCI6MjEwODYxNzI1M30.zZozFUn55YScPdmVTv_9zXO-zOc8x9iqlCxSuTmbtSY';
const VIVO_EMAIL = 'admin@cacheperfume.com';

/*  Cuanto tiempo sin moverse cuenta como "quieto" y cuando se da por ido.
 *  Las preguntas se contestan en segundos; un minuto quieto ya es dudar o
 *  estar hablando con alguien, y cinco es que se fue. */
const ACTIVO_MS = 60 * 1000;
const SE_FUE_MS = 5 * 60 * 1000;
/*  Cuanto se queda arriba, en "Ahora", alguien que ya tiene su perfume: el
 *  rato que tarda en entrar a la tienda. */
const RECIEN_MS = 15 * 60 * 1000;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const sb = window.supabase.createClient(VIVO_URL, VIVO_ANON, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cm-vivo-auth' }
});

/** session_id -> lo que se sabe de esa pasada. */
const sesiones = new Map();
let catalogo = new Map();     // sku -> producto, para la foto
/*  De donde se ven: 'totem' (lo de siempre: los tótems de la tienda), 'web'
 *  o 'todo'. Antes era un interruptor «Web: oculta / se ve» que, encendido,
 *  mezclaba las dos cosas sin poder ver la web sola. */
let origen = 'totem';
let pestana = 'ahora';
/*  Las tarjetas van de 12 en 12 (cuatro filas de tres en la tablet): en un
 *  dia con mucha gente, «Terminaron» eran cientos una debajo de otra. */
const POR_PAGINA = 12;
let pagina = 1;
let busqueda = '';
/** Las tarjetas abiertas: session_id -> 'otras' o 'respuestas'. Una tarjeta
 *  enseña una cosa o la otra, no las dos: abierta ya es el doble de alta. */
const abiertas = new Map();
/*  Sin acentos ni mayusculas: quien atiende escribe "maria" y tiene que salir
 *  "María". */
const sinAcentos = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let sonido = true;
let audio = null;
let canal = null;
let candado = null;
let estadoCanal = null;
/*  Lo que ya sono, para no repetir: el mismo aviso puede llegar por el canal
 *  en vivo y otra vez por la puesta al dia de cada 20 s. `${id}:empezo` y
 *  `${id}:resultado`. */
const avisados = new Set();
let primeraFoto = true;

/*  Cada cuanto se pide la foto aunque el canal diga que esta bien. Realtime
 *  se cae sin avisar cuando la tablet se duerme o la pestaña pasa mucho rato
 *  en segundo plano, y entonces el admin se quedaba congelado mostrando lo
 *  de antes. Asi, como mucho, va 20 s tarde. */
const PONERSE_AL_DIA_MS = 20 * 1000;

/* ------------------------------------------------------------ preferencias */

try {
  const o = localStorage.getItem('cm_vivo_origen');
  if (o === 'totem' || o === 'web' || o === 'todo') origen = o;
  // quien tenia el interruptor viejo encendido veia las dos cosas
  else if (localStorage.getItem('cm_vivo_web') === '1') origen = 'todo';
  sonido = localStorage.getItem('cm_vivo_sonido') !== '0';
  const p = localStorage.getItem('cm_vivo_pestana');
  if (p === 'ahora' || p === 'listos' || p === 'medias') pestana = p;
} catch { /* modo privado */ }

function guardar(k, v) { try { localStorage.setItem(k, v); } catch { /* nada */ } }

/* ------------------------------------------------------------- entrada */

async function entrar(password) {
  const { data, error } = await sb.auth.signInWithPassword({ email: VIVO_EMAIL, password });
  if (error || !data.session) throw new Error(error?.message || 'No entró');
}

async function salir() {
  if (canal) { await sb.removeChannel(canal); canal = null; }
  await sb.auth.signOut();
  sesiones.clear();
  for (const t of vistas.values()) t.remove();
  vistas.clear();
  $('vivo').hidden = true;
  $('gate').hidden = false;
  $('pass').value = '';
}

/* ---------------------------------------------------------------- datos */

async function cargarCatalogo() {
  try {
    const d = await (await fetch(recurso('data/catalog.json'))).json();
    catalogo = new Map(d.products.map(p => [p.sku, p]));
  } catch { /* sin fotos se sigue igual */ }
}

/**
 * La foto: las pasadas de las ultimas 12 horas.
 *
 * Al abrir es el arranque. Despues se vuelve a pedir cada 20 s y al volver a
 * la pestaña, por si el canal en vivo se perdio algo; y lo que entre por
 * aqui que no haya sonado, suena. La primera vez no suena nada: es lo que ya
 * habia antes de abrir.
 */
async function cargarFoto() {
  const { data, error } = await sb.rpc('cm_admin', { vista: 'envivo' });
  if (error) throw error;
  const ahora = Date.now();
  for (const f of data || []) {
    const previa = sesiones.get(f.session_id);
    const s = {
      id: f.session_id,
      persona: f.persona,
      totem: f.totem,
      creada: Date.parse(f.created_at),
      ultimo: Date.parse(f.ultimo),
      paso: f.paso,
      pregunta: f.pregunta,
      resultado: f.perfume ? {
        sku: f.sku, perfume: f.perfume, marca: f.marca, afinidad: f.afinidad,
        alternativas: f.alternativas || [], en: Date.parse(f.resultado_en)
      } : null,
      // la foto no trae las respuestas: se piden al abrirlas y se guardan
      respuestas: previa?.respuestas
    };
    sesiones.set(f.session_id, s);
    if (primeraFoto) {
      avisados.add(s.id + ':empezo');
      if (s.resultado) avisados.add(s.id + ':resultado');
    } else if (s.totem) {
      // Solo lo reciente: un aviso de hace una hora ya no sirve de nada.
      if (s.persona && ahora - (s.creada || 0) < 2 * 60 * 1000) avisoEmpezo(s);
      if (s.resultado && ahora - s.resultado.en < 5 * 60 * 1000) avisoResultado(s);
    }
  }
  primeraFoto = false;
  pintar();
  // Si al canal se le escapo algo, lo abierto tambien se pone al dia.
  for (const [id, que] of abiertas) if (que === 'respuestas') cargarRespuestas(id);
}

/**
 * Lo que contesto cada quien, para el resumen de la tarjeta.
 *
 * Si ya le salio su perfume, son las del ultimo resultado (cm_matches las
 * guarda enteras; si edito una respuesta en el resultado, ya va cambiada).
 * Si va a medias, se rehacen con sus eventos `answer`, en orden: la ultima de
 * cada pregunta es la que vale, y en la multiple, su `seleccion`.
 */
async function cargarRespuestas(id) {
  const s = sesiones.get(id);
  if (!s) return;
  let r = null;
  if (s.resultado) {
    const { data } = await sb.from('cm_matches').select('answers')
      .eq('session_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (data) r = data.answers || {};
  } else {
    const { data } = await sb.from('cm_events').select('question_key, option_value, payload')
      .eq('session_id', id).eq('event_type', 'answer').order('seq');
    if (data) {
      r = {};
      for (const f of data) aplicarRespuesta(r, f);
    }
  }
  if (r) { s.respuestas = r; pintar(); }
}

function aplicarRespuesta(r, f) {
  if (!f.question_key) return;
  r[f.question_key] = f.payload && f.payload.multi ? (f.payload.seleccion || []) : f.option_value;
}

function ponerseAlDia() {
  if (document.hidden) return;
  cargarFoto().catch(() => {});
  // El canal dice que esta caido (o nunca llego a conectar): otro intento.
  if (estadoCanal !== 'SUBSCRIBED') escuchar();
}

/** Una sesion que llega por un evento antes que por su propia fila. */
async function traerSesion(id) {
  const { data } = await sb.from('cm_sessions').select('id, tester, totem, created_at').eq('id', id).maybeSingle();
  const s = sesiones.get(id) || { id, creada: Date.now(), ultimo: Date.now() };
  if (data) { s.persona = data.tester; s.totem = data.totem; s.creada = Date.parse(data.created_at); }
  sesiones.set(id, s);
  return s;
}

/* ------------------------------------------------------------ en vivo */

function escuchar() {
  if (canal) sb.removeChannel(canal);
  let antes = null;
  canal = sb.channel('tienda-en-vivo')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'cm_sessions' }, p => llegaSesion(p.new))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'cm_events' }, p => llegaEvento(p.new))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'cm_matches' }, p => llegaMatch(p.new))
    .subscribe(estado => {
      estadoCanal = estado;
      conexion(estado);
      // Al volver despues de un corte, la foto otra vez: lo que paso
      // mientras tanto no llego por el canal.
      if (estado === 'SUBSCRIBED' && antes && antes !== 'SUBSCRIBED') cargarFoto().catch(() => {});
      antes = estado;
    });
}

function llegaSesion(f) {
  const s = sesiones.get(f.id) || { id: f.id, ultimo: Date.parse(f.created_at) };
  s.persona = f.tester;
  s.totem = f.totem;
  s.creada = Date.parse(f.created_at);
  sesiones.set(f.id, s);
  pintar();
}

async function llegaEvento(f) {
  const s = sesiones.get(f.session_id) || await traerSesion(f.session_id);
  s.ultimo = Date.parse(f.created_at) || Date.now();
  if (f.event_type === 'question_view' && f.step) {
    s.paso = f.step;
    s.pregunta = f.question_key;
  }
  if (f.event_type === 'quiz_start') {
    s.paso = null;
    s.resultado = null;
    s.respuestas = {};
    if (!s.persona && f.payload && f.payload.tester) s.persona = f.payload.tester;
    if (s.totem) avisoEmpezo(s);
  }
  if (f.event_type === 'answer' && s.respuestas) aplicarRespuesta(s.respuestas, f);
  pintar();
}

async function llegaMatch(f) {
  const s = sesiones.get(f.session_id) || await traerSesion(f.session_id);
  // El primero es "le salio"; subir una alternativa o editar una respuesta
  // cambia el perfume en pantalla, y se refleja sin volver a sonar.
  s.resultado = {
    sku: f.top_sku, perfume: f.top_name, marca: f.top_brand, afinidad: f.top_score,
    alternativas: f.alternatives || [], en: Date.parse(f.created_at) || Date.now()
  };
  s.ultimo = s.resultado.en;
  if (f.answers) s.respuestas = f.answers;
  if (f.trigger === 'initial' && s.totem) avisoResultado(s);
  pintar();
}

function avisoEmpezo(s) {
  if (avisados.has(s.id + ':empezo')) return;
  avisados.add(s.id + ':empezo');
  avisar(`${nombre(s)} empezó el Match`, `En el tótem ${s.totem}`, s.id);
}

function avisoResultado(s) {
  if (avisados.has(s.id + ':resultado')) return;
  avisados.add(s.id + ':resultado');
  const r = s.resultado;
  avisar(`A ${nombre(s)} le salió ${r.perfume || 'su perfume'}`,
         `${r.marca ? r.marca + ' · ' : ''}tótem ${s.totem}`, s.id);
}

/* ------------------------------------------------------------- avisos */

/*  Dos notas cortas hechas con WebAudio: no hace falta un archivo de sonido.
 *  El navegador solo deja sonar despues de un toque, por eso el contexto se
 *  crea al entrar (que es un toque) y no al cargar. */
function prepararSonido() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
}

function campana() {
  if (!sonido || !audio) return;
  const t = audio.currentTime;
  [[880, 0], [1320, 0.14]].forEach(([hz, d]) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5);
    o.connect(g).connect(audio.destination);
    o.start(t + d); o.stop(t + d + 0.55);
  });
}

function avisar(titulo, cuerpo, id) {
  campana();
  const aviso = document.createElement('div');
  aviso.className = 'aviso';
  aviso.innerHTML = `<b>${esc(titulo)}</b><span>${esc(cuerpo)}</span>`;
  $('avisos').prepend(aviso);
  setTimeout(() => aviso.classList.add('se-va'), 7000);
  setTimeout(() => aviso.remove(), 7600);
  // Con la pestaña en segundo plano, el aviso del sistema. En iPhone solo
  // funciona si el admin esta instalado en la pantalla de inicio.
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try { new Notification(titulo, { body: cuerpo, tag: id, icon: $('vivo').dataset.icono || undefined }); } catch { /* nada */ }
  }
}

async function pedirPermiso() {
  if (!('Notification' in window)) return;
  await Notification.requestPermission();
  botones();
}

/* Que la tablet no se apague mientras esta abierto. */
async function noDormir() {
  try {
    if ('wakeLock' in navigator && !document.hidden) candado = await navigator.wakeLock.request('screen');
  } catch { candado = null; }
}

/* ------------------------------------------------------------ pintar */

const nombre = s => (s.persona || '').trim() || 'Alguien';

function hace(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  return `hace ${Math.round(m / 60)} h`;
}

const hora = t => new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

function estado(s, ahora) {
  if (s.resultado) return { clase: 'listo', texto: 'Terminó' };
  const quieto = ahora - (s.ultimo || 0);
  if (quieto < ACTIVO_MS) return { clase: 'activo', texto: 'Activo' };
  if (quieto < SE_FUE_MS) return { clase: 'quieto', texto: 'Quieto' };
  return { clase: 'fue', texto: 'Lo dejó a medias' };
}

function foto(sku) {
  const p = catalogo.get(sku);
  return p && p.image ? recurso(p.image) : '';
}

/*  Todas las tarjetas iguales: mismo ancho, mismo alto y la misma forma.
 *  Un cuadro a la izquierda —la foto del perfume si ya termino, «5/8» si va
 *  contestando— y dos lineas a su lado. Antes la del resultado crecia con la
 *  foto y la lista de alternativas, y una fila de tarjetas no cuadraba.
 *
 *  Lo demas va en un acordeon, como el de shadcn: «Respuestas» y «Opciones»
 *  (las otras tres del match) se despliegan deslizando y solo crece esa
 *  tarjeta. Una sola abierta por tarjeta. */
const vitrinaDe = sku => vitrinaDelProducto(catalogo.get(sku));
const textoVitrina = v => /^\s*(\d+|[a-z])\s*$/i.test(v) ? `Vitrina ${v.trim()}` : v;
/*  La misma pildora rellena del resultado del tótem: es adonde hay que ir. */
const pildora = sku => { const v = vitrinaDe(sku); return v ? `<span class="vitrina">${esc(textoVitrina(v))}</span>` : ''; };
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

/** El resumen: cada pregunta con lo que eligio, en el orden del Match. */
function resumen(s) {
  // Mientras llegan, unas barras que brillan en vez de un «Cargando…».
  if (!s.respuestas) return '<div class="esqueleto" aria-label="Cargando"><i></i><i></i><i></i></div>';
  const filas = QUESTIONS.filter(q => q.key in s.respuestas).map(q => {
    const v = s.respuestas[q.key];
    const etiqueta = x => (q.options.find(o => o.value === x) || {}).label || x;
    const texto = Array.isArray(v) ? (v.length ? v.map(etiqueta).join(', ') : 'Ninguno') : etiqueta(v);
    // "Lo que no" en rojo: lo que NO hay que ofrecerle salta a la vista.
    return `<div${q.key === 'avoid' ? ' class="no"' : ''}><dt>${esc(q.eyebrow || q.title)}</dt><dd>${esc(texto)}</dd></div>`;
  });
  return filas.length ? `<dl class="resp">${filas.join('')}</dl>`
    : '<p class="resp-nada">Todavía no ha contestado nada.</p>';
}

function opcion(a) {
  const img = foto(a.sku);
  return `<li>
      <div class="cuadro chico">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}</div>
      <div class="textos"><p class="l1">${esc(a.name || a.model || '')}</p>
        <p class="l2">${pildora(a.sku)}${esc(a.brand || '')}${a.score != null ? ` · ${esc(a.score)}%` : ''}</p></div>
    </li>`;
}

/** Lo que lleva cada parte de la tarjeta, en texto. */
function partes(s, ahora) {
  const e = estado(s, ahora);
  const total = QUESTIONS.length;
  let cuadro, l1, l2, otras = '';
  if (s.resultado) {
    const r = s.resultado;
    const img = foto(r.sku);
    cuadro = img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '';
    l1 = esc(r.perfume || '');
    l2 = pildora(r.sku) + esc(r.marca || '')
       + (r.afinidad != null ? ` · ${esc(r.afinidad)}%` : '');
    const alt = (r.alternativas || []).slice(0, 3);
    if (alt.length) otras = `<ul class="mas">${alt.map(opcion).join('')}</ul>`;
  } else {
    const q = s.paso ? QUESTIONS[s.paso - 1] : null;
    cuadro = s.paso ? `${s.paso}/${total}` : '·';
    l1 = s.paso ? `Pregunta ${s.paso} de ${total}` : 'Acaba de empezar';
    l2 = esc(q ? q.title : '');
  }
  const cuando = (e.clase === 'activo' || e.clase === 'quieto')
    ? hace(ahora - (s.ultimo || ahora))
    : s.resultado ? hora(s.resultado.en) : `a las ${hora(s.ultimo)}`;
  // Las respuestas, en cuanto haya algo que resumir; las otras opciones, si hay.
  const hay = { respuestas: !!(s.paso || s.resultado), otras: !!otras };
  const abierta = hay[abiertas.get(s.id)] ? abiertas.get(s.id) : '';
  const boton = (que, texto) => hay[que] ? `<button type="button" class="abrir" data-abrir="${esc(s.id)}"
          data-que="${que}" aria-expanded="${abierta === que}">${texto}${CHEVRON}</button>` : '';
  return {
    abierta,
    cab: `<p class="quien">${esc(nombre(s))}</p><p class="donde">${s.totem ? `Tótem ${esc(s.totem)}` : 'Web'}</p>`,
    medio: `<div class="cuadro">${cuadro}</div><div class="textos"><p class="l1">${l1}</p><p class="l2">${l2}</p></div>`,
    // cerradas no se arman: el resumen lee lo que haya y no hace falta
    respuestas: abierta === 'respuestas' ? resumen(s) : '',
    otras: abierta === 'otras' ? otras : '',
    /*  Terminada: una palomita y la hora. La foto del perfume ya dice que
     *  termino, y con «Terminó a las 16:40» y dos botones no cabia. */
    pie: `<p class="estado ${e.clase}">${e.clase === 'listo'
            ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span class="sr">${esc(e.texto)}</span>`
            : esc(e.texto)} <span>${cuando}</span></p>
          <div class="botones">${boton('respuestas', 'Respuestas')}${boton('otras', 'Opciones')}</div>`
  };
}

/*  Las tarjetas NO se vuelven a escribir enteras en cada pintada (cada 5 s y
 *  con cada evento): asi se cortaba cualquier animacion a la mitad. Cada una
 *  se queda en la pagina y solo se cambia la parte que cambio; abrir el
 *  acordeon es cambiarle una clase, y la transicion se ve entera. Y como solo
 *  las nuevas se crean, solo ellas entran con su animacion. */
const vistas = new Map();   // session_id -> <article>

function crearTarjeta(id) {
  const a = document.createElement('article');
  a.className = 'tarjeta';
  a.dataset.id = id;
  a.innerHTML = `<div class="cab"></div><div class="medio"></div>
    <div class="panel" data-panel="respuestas"><div class="panel-in"></div></div>
    <div class="panel" data-panel="otras"><div class="panel-in"></div></div>
    <div class="pie"></div>`;
  a._hecho = {};
  return a;
}

function ponerTarjeta(a, p) {
  for (const k of ['cab', 'medio', 'pie']) {
    if (a._hecho[k] !== p[k]) { a.querySelector('.' + k).innerHTML = p[k]; a._hecho[k] = p[k]; }
  }
  for (const k of ['respuestas', 'otras']) {
    const panel = a.querySelector(`[data-panel="${k}"]`);
    // al cerrar se deja lo que habia: si no, se vaciaria antes de plegarse
    if (p[k] && a._hecho[k] !== p[k]) { panel.firstChild.innerHTML = p[k]; a._hecho[k] = p[k]; }
    panel.classList.toggle('abierto', p.abierta === k);
  }
  a.classList.toggle('abierta', !!p.abierta);
}

const ICO_NADIE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></svg>';
const ICO_BUSCAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

const PESTANAS = {
  ahora:  { vacio: 'Nadie está haciendo el Match ahora mismo.<br>Cuando alguien empiece en un tótem, aparece aquí y suena.',
            web: 'Nadie está haciendo el Match en la web ahora mismo.' },
  listos: { vacio: 'Todavía nadie ha terminado hoy.' },
  medias: { vacio: 'Nadie lo ha dejado a medias.' }
};

function pintar() {
  const ahora = Date.now();
  /*  Solo quien ya puso su nombre o empezo a contestar. El Match abre una
   *  sesion en cuanto alguien MIRA la portada, y en un tótem eso es cada
   *  persona que pasa por delante: salian tarjetas de "Alguien" sin nada. */
  const q = sinAcentos(busqueda.trim());
  const todas = [...sesiones.values()]
    .filter(s => (origen === 'todo' || (origen === 'web' ? !s.totem : !!s.totem))
              && (s.persona || s.paso || s.resultado))
    // el buscador mira el nombre, y de paso el perfume que le salio
    .filter(s => !q || sinAcentos(s.persona).includes(q) || sinAcentos(s.resultado?.perfume).includes(q))
    .sort((a, b) => (b.ultimo || 0) - (a.ultimo || 0));
  const enCurso = s => s.resultado ? ahora - s.resultado.en < RECIEN_MS : ahora - (s.ultimo || 0) < SE_FUE_MS;
  const grupos = {
    ahora:  todas.filter(enCurso),
    listos: todas.filter(s => s.resultado).sort((a, b) => b.resultado.en - a.resultado.en),
    medias: todas.filter(s => !s.resultado && ahora - (s.ultimo || 0) >= SE_FUE_MS)
  };

  for (const b of document.querySelectorAll('#pestanas [data-tab]')) {
    const k = b.dataset.tab;
    b.setAttribute('aria-selected', String(k === pestana));
    b.querySelector('.n').textContent = grupos[k].length || '';
  }
  moverRaya();

  const caja = $('lista');
  const info = paginar(grupos[pestana], pagina, POR_PAGINA);
  pagina = info.pagina;   // si la lista encogio, la ultima que exista
  const lista = info.items;
  $('paginas').innerHTML = controlesPagina('tarjetas', info);
  const ids = new Set(lista.map(s => s.id));
  for (const [id, a] of vistas) if (!ids.has(id)) { a.remove(); vistas.delete(id); }
  let vacio = caja.querySelector('.vacio');
  if (!lista.length) {
    if (!vacio) { vacio = document.createElement('div'); vacio.className = 'vacio'; caja.appendChild(vacio); }
    // en la web no suena nada: el aviso del tótem no aplica
    const texto = origen === 'web' && PESTANAS[pestana].web || PESTANAS[pestana].vacio;
    vacio.innerHTML = `${q ? ICO_BUSCAR : ICO_NADIE}
      <p>${q ? `Nadie con «${esc(busqueda.trim())}» por aquí.` : texto}</p>`;
  } else if (vacio) vacio.remove();

  let nuevas = 0;
  lista.forEach((s, i) => {
    let a = vistas.get(s.id);
    if (!a) {
      a = crearTarjeta(s.id);
      // las que entran a la vez, en cascada; mas de 8 ya no espera
      a.style.setProperty('--i', Math.min(nuevas++, 8));
      vistas.set(s.id, a);
    }
    ponerTarjeta(a, partes(s, ahora));
    // moverla solo si no esta en su sitio: moverla corta su transicion
    if (caja.children[i] !== a) caja.insertBefore(a, caja.children[i] || null);
  });

  const contestando = grupos.ahora.filter(s => !s.resultado).length;
  $('cuenta').textContent = contestando ? `${contestando} haciendo el Match` : '';
}

/*  La raya de las pestañas se desliza a la elegida, como en HeroUI. */
function moverRaya() {
  const b = document.querySelector(`#pestanas [data-tab="${pestana}"]`);
  const raya = $('raya');
  if (!b || !raya || !b.offsetWidth) return;
  raya.style.width = b.offsetWidth + 'px';
  raya.style.transform = `translateX(${b.offsetLeft}px)`;
}

function conexion(est) {
  const n = $('conexion');
  const ok = est === 'SUBSCRIBED';
  n.className = 'conexion ' + (ok ? 'ok' : est === 'CLOSED' || est === 'CHANNEL_ERROR' ? 'mal' : 'espera');
  n.textContent = ok ? 'En vivo' : est === 'CHANNEL_ERROR' || est === 'CLOSED' ? 'Sin conexión, reintentando' : 'Conectando…';
}

function botones() {
  $('sonidoBtn').textContent = sonido ? 'Sonido: sí' : 'Sonido: no';
  for (const b of document.querySelectorAll('#origen [data-origen]')) {
    b.setAttribute('aria-pressed', String(b.dataset.origen === origen));
  }
  const puede = 'Notification' in window;
  $('permisoBtn').hidden = !puede || Notification.permission === 'granted';
}

/* --------------------------------------------------------------- arranque */

async function aVivo() {
  $('gate').hidden = true;
  $('vivo').hidden = false;
  botones();
  prepararSonido();
  noDormir();
  await cargarCatalogo();
  await cargarFoto();
  escuchar();
}

function enlazar() {
  // en la tienda, la telemetria de los tótems es la plantilla alternativa
  if (SHOPIFY) $('aNumeros').href = '/pages/telemetria?view=totems';
  $('gateForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('gateBtn');
    btn.disabled = true;
    $('gateErr').hidden = true;
    try {
      await entrar($('pass').value);
      await aVivo();
    } catch (err) {
      $('gateErr').textContent = /invalid/i.test(err.message) ? 'Contraseña incorrecta.' : 'No se pudo entrar: ' + err.message;
      $('gateErr').hidden = false;
    } finally { btn.disabled = false; }
  });
  $('outBtn').addEventListener('click', salir);
  $('sonidoBtn').addEventListener('click', () => {
    sonido = !sonido; guardar('cm_vivo_sonido', sonido ? '1' : '0'); prepararSonido(); botones();
    if (sonido) campana();
  });
  $('origen').addEventListener('click', e => {
    const b = e.target.closest('[data-origen]');
    if (!b || b.dataset.origen === origen) return;
    origen = b.dataset.origen;
    pagina = 1;
    guardar('cm_vivo_origen', origen);
    // otras tarjetas: que entren de nuevo, como al cambiar de pestaña
    for (const t of vistas.values()) t.remove();
    vistas.clear();
    botones(); pintar();
  });
  $('permisoBtn').addEventListener('click', pedirPermiso);
  $('buscar').addEventListener('input', e => { busqueda = e.target.value; pagina = 1; pintar(); });
  $('paginas').addEventListener('click', e => {
    const b = e.target.closest('[data-pag]');
    if (!b || b.disabled) return;
    pagina = Number(b.dataset.pag);
    // otra pagina, otras tarjetas: que entren de nuevo
    for (const t of vistas.values()) t.remove();
    vistas.clear();
    pintar();
    $('pestanas').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  $('lista').addEventListener('click', e => {
    const b = e.target.closest('[data-abrir]');
    if (!b) return;
    const id = b.dataset.abrir, que = b.dataset.que;
    if (abiertas.get(id) === que) abiertas.delete(id);
    else {
      abiertas.set(id, que);
      if (que === 'respuestas') cargarRespuestas(id);
    }
    pintar();
  });
  $('pestanas').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    pestana = b.dataset.tab;
    pagina = 1;
    guardar('cm_vivo_pestana', pestana);
    // otra pestaña, otras tarjetas: se vacia para que entren de nuevo
    for (const t of vistas.values()) t.remove();
    vistas.clear();
    pintar();
  });
  // Cualquier toque despierta el sonido: en iPhone se suspende al bloquear.
  document.addEventListener('pointerdown', prepararSonido, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { noDormir(); pintar(); ponerseAlDia(); }
  });
  // "hace 12 s" no se actualiza solo.
  setInterval(pintar, 5000);
  addEventListener('resize', moverRaya);
  setInterval(ponerseAlDia, PONERSE_AL_DIA_MS);
}

async function boot() {
  enlazar();
  const { data } = await sb.auth.getSession();
  if (data.session && data.session.user?.email === VIVO_EMAIL) {
    try { await aVivo(); } catch { await salir(); }
  }
}

boot();
