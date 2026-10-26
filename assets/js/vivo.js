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
import { recurso } from './recursos.js';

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
let verWeb = false;
let pestana = 'ahora';
let busqueda = '';
/** Las tarjetas con las otras opciones abiertas (por session_id). */
const abiertas = new Set();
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
  verWeb = localStorage.getItem('cm_vivo_web') === '1';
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
      } : null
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
    if (!s.persona && f.payload && f.payload.tester) s.persona = f.payload.tester;
    if (s.totem) avisoEmpezo(s);
  }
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
 *  Las otras tres opciones del match no se pierden: la tarjeta es un
 *  acordeon y se abren tocando «Otras opciones». Solo esa crece; las demas
 *  siguen iguales. */
const vitrinaDe = sku => (catalogo.get(sku) || {}).vitrina || '';
const textoVitrina = v => /^\s*(\d+|[a-z])\s*$/i.test(v) ? `Vitrina ${v.trim()}` : v;

function opcion(a) {
  const img = foto(a.sku);
  const v = vitrinaDe(a.sku);
  return `<li>
      <div class="cuadro chico">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}</div>
      <div class="textos"><p class="l1">${esc(a.name || a.model || '')}</p>
        <p class="l2">${v ? `<b>${esc(textoVitrina(v))}</b> · ` : ''}${esc(a.brand || '')}${a.score != null ? ` · ${esc(a.score)}%` : ''}</p></div>
    </li>`;
}

function tarjeta(s, ahora) {
  const e = estado(s, ahora);
  const total = QUESTIONS.length;
  const donde = s.totem ? `Tótem ${esc(s.totem)}` : 'Web';
  let cuadro, l1, l2, mas = '';
  if (s.resultado) {
    const r = s.resultado;
    const img = foto(r.sku);
    const v = vitrinaDe(r.sku);
    cuadro = img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '';
    l1 = esc(r.perfume || '');
    l2 = (v ? `<b>${esc(textoVitrina(v))}</b> · ` : '') + esc(r.marca || '')
       + (r.afinidad != null ? ` · ${esc(r.afinidad)}%` : '');
    const otras = (r.alternativas || []).slice(0, 3);
    if (otras.length) mas = `<ul class="mas">${otras.map(opcion).join('')}</ul>`;
  } else {
    const q = s.paso ? QUESTIONS[s.paso - 1] : null;
    cuadro = s.paso ? `${s.paso}/${total}` : '·';
    l1 = s.paso ? `Pregunta ${s.paso} de ${total}` : 'Acaba de empezar';
    l2 = esc(q ? q.title : '');
  }
  const cuando = (e.clase === 'activo' || e.clase === 'quieto')
    ? hace(ahora - (s.ultimo || ahora))
    : `a las ${hora(s.resultado ? s.resultado.en : s.ultimo)}`;
  const abierta = mas && abiertas.has(s.id);
  return `
    <article class="tarjeta${abierta ? ' abierta' : ''}">
      <div class="cab">
        <p class="quien">${esc(nombre(s))}</p>
        <p class="donde">${donde}</p>
      </div>
      <div class="medio">
        <div class="cuadro">${cuadro}</div>
        <div class="textos"><p class="l1">${l1}</p><p class="l2">${l2}</p></div>
      </div>
      ${abierta ? mas : ''}
      <div class="pie">
        <p class="estado ${e.clase}">${esc(e.texto)} <span>${cuando}</span></p>
        ${mas ? `<button type="button" class="abrir" data-abrir="${esc(s.id)}" aria-expanded="${abierta}">
          ${abierta ? 'Cerrar' : 'Otras opciones'}</button>` : ''}
      </div>
    </article>`;
}

const PESTANAS = {
  ahora:  { vacio: 'Nadie está haciendo el Match ahora mismo.<br>Cuando alguien empiece en un tótem, aparece aquí y suena.' },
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
    .filter(s => (verWeb || s.totem) && (s.persona || s.paso || s.resultado))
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
  const lista = grupos[pestana];
  $('lista').innerHTML = lista.length ? lista.map(s => tarjeta(s, ahora)).join('')
    : `<p class="vacio">${q ? `Nadie con «${esc(busqueda.trim())}» por aquí.` : PESTANAS[pestana].vacio}</p>`;
  const contestando = grupos.ahora.filter(s => !s.resultado).length;
  $('cuenta').textContent = contestando ? `${contestando} haciendo el Match` : '';
}

function conexion(est) {
  const n = $('conexion');
  const ok = est === 'SUBSCRIBED';
  n.className = 'conexion ' + (ok ? 'ok' : est === 'CLOSED' || est === 'CHANNEL_ERROR' ? 'mal' : 'espera');
  n.textContent = ok ? 'En vivo' : est === 'CHANNEL_ERROR' || est === 'CLOSED' ? 'Sin conexión, reintentando' : 'Conectando…';
}

function botones() {
  $('sonidoBtn').textContent = sonido ? 'Sonido: sí' : 'Sonido: no';
  $('webBtn').textContent = verWeb ? 'Web: se ve' : 'Web: oculta';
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
  $('webBtn').addEventListener('click', () => {
    verWeb = !verWeb; guardar('cm_vivo_web', verWeb ? '1' : '0'); botones(); pintar();
  });
  $('permisoBtn').addEventListener('click', pedirPermiso);
  $('buscar').addEventListener('input', e => { busqueda = e.target.value; pintar(); });
  $('lista').addEventListener('click', e => {
    const b = e.target.closest('[data-abrir]');
    if (!b) return;
    const id = b.dataset.abrir;
    if (abiertas.has(id)) abiertas.delete(id); else abiertas.add(id);
    pintar();
  });
  $('pestanas').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    pestana = b.dataset.tab;
    guardar('cm_vivo_pestana', pestana);
    pintar();
  });
  // Cualquier toque despierta el sonido: en iPhone se suspende al bloquear.
  document.addEventListener('pointerdown', prepararSonido, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { noDormir(); pintar(); ponerseAlDia(); }
  });
  // "hace 12 s" no se actualiza solo.
  setInterval(pintar, 5000);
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
