/**
 * Caché Match — telemetría (hasta oct. 2026 se llamaba «el panel de admin»).
 *
 * Lo que hace la gente en el test: sesiones, respuestas, matches, votos y
 * comentarios. El nombre «admin» queda libre para un administrador aparte.
 *
 * Por que hay contraseña de verdad y no un `if (pass === 'admin123')`:
 *
 * La llave anon viaja dentro de este archivo, asi que cualquiera que abra la
 * pagina la tiene. Un candado en JavaScript se salta abriendo las herramientas
 * de desarrollo, y con esa llave se leerian los datos igual.
 *
 * Asi que la contraseña no abre una pantalla: abre una SESION de Supabase, y
 * todo lo que lee el panel pasa por la funcion cm_admin, que comprueba el
 * correo de quien pregunta antes de devolver nada.
 *
 * Esa comprobacion por correo no es de mas. Este proyecto tiene el registro
 * publico abierto, asi que cualquiera con la llave anon —que esta aqui mismo—
 * puede crearse una cuenta y llegar como `authenticated`. Si el permiso
 * dependiera solo del rol, ese alguien leeria lo mismo que el admin;
 * dependiendo del correo, no lee ni una fila.
 *
 * Quien cambie la contraseña: se cambia en Supabase (Authentication → Users),
 * no aqui. Aqui no hay ninguna contraseña escrita.
 */

import { crearTabla, esc } from './tabla.js';
import { crearTotems, TOT_INICIO } from './totems.js';
import { crearExcel } from './excel.js';
import { PREGUNTAS_ES } from './questions.js';

const SUPABASE_URL = 'https://rlutyrmhinpshuevjkqp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJsdXR5cm1oaW5wc2h1ZXZqa3FwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNDEyNTMsImV4cCI6MjEwODYxNzI1M30.zZozFUn55YScPdmVTv_9zXO-zOc8x9iqlCxSuTmbtSY';
const ADMIN_EMAIL = 'admin@cacheperfume.com';

const $ = id => document.getElementById(id);

let token = null;
let datos = {};
const tablas = {};
let filtroPersona = null;

/* --------------------------------------------------------------- entrada */

async function entrar(password) {
  const r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password })
  });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Error(d.msg || d.error_description || 'No entró');
  token = d.access_token;
  try { sessionStorage.setItem('cm_admin_token', token); } catch { /* privado */ }
}

function salir() {
  token = null;
  try { sessionStorage.removeItem('cm_admin_token'); } catch { /* privado */ }
  $('panel').hidden = true;
  $('gate').hidden = false;
  $('pass').value = '';
}

/* ----------------------------------------------------------------- datos */

/**
 * Lee una vista del panel a traves de la funcion cm_admin.
 *
 * No se leen las vistas directamente por dos motivos que salieron probando:
 * se ejecutan con los permisos de quien consulta (habria que abrir tambien las
 * tablas crudas), y el registro publico del proyecto esta abierto. La funcion
 * corre con los permisos de su dueño y comprueba el correo, asi que
 * registrarse no sirve de nada. De paso devuelve la vista entera: el tope de
 * 1.000 filas por peticion no aplica a una llamada de funcion.
 */
async function leer(vista) {
  try { return await rpc('cm_admin', { vista }); }
  catch (e) { throw new Error(vista + ': ' + e.message); }
}

/** Una funcion de Supabase con la sesion del panel (tambien la de los tótems). */
async function rpc(funcion, argumentos) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${funcion}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(argumentos)
  });
  if (r.status === 401 || r.status === 403) { salir(); throw new Error('sesión caducada'); }
  if (!r.ok) throw new Error(r.status + ' ' + await r.text());
  return r.json();
}

/*  La seccion «Tótems» (totems.js): pide sus numeros a Supabase ella sola,
 *  cuando se abre o cambia el rango, con esta misma sesion. */
const totems = crearTotems(rpc);

/**
 * Igual que leer(), pero una vista que todavia no existe no tumba el panel
 * entero: esa seccion lo dice y las demas se pintan.
 *
 * Devolver [] en silencio seria peor que el error: la seccion de comentarios
 * diria "nadie ha escrito nada" cuando lo que pasa es que falta correr el SQL,
 * y eso es una respuesta equivocada disfrazada de dato.
 */
const faltan = new Set();

async function leerOpcional(vista) {
  try {
    const filas = await leer(vista);
    faltan.delete(vista);
    return filas;
  } catch (e) {
    if (/22023|PGRST20[45]|does not exist|desconocida|schema cache/i.test(e.message)) {
      faltan.add(vista);
      return [];
    }
    throw e;
  }
}

async function cargar() {
  const [resumen, embudo, personas, perfumes, respuestas, flojos, matches,
         sesiones, abandono, comentarios, visitas, recomendados] = await Promise.all([
    leer('resumen'),
    leer('embudo'),
    leer('personas'),
    leer('perfumes'),
    leer('respuestas'),
    leer('flojos'),
    leer('matches'),
    leer('sesiones'),
    leer('abandono'),
    leerOpcional('comentarios'),
    leerOpcional('visitas'),
    leerOpcional('recomendados')
  ]);
  datos = {
    resumen: resumen[0] || {}, embudo: embudo[0] || {},
    personas, perfumes, respuestas, flojos, matches, sesiones, abandono,
    comentarios, visitas, recomendados
  };
  pintar();
}

/* ------------------------------------------------------------- utilidades */

const n0 = v => (v === null || v === undefined) ? '—' : Number(v).toLocaleString('es-VE');
const n1 = v => (v === null || v === undefined) ? '—' : Number(v).toFixed(1).replace('.', ',');

const fecha = v => v ? new Date(v).toLocaleString('es-VE',
  { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

function estrellas(n) {
  if (n === null || n === undefined) return '<span class="muted">sin voto</span>';
  const llenas = Math.round(n);
  return `<span class="stars-txt" title="${n} de 5">`
    + '★'.repeat(llenas) + `<i>${'★'.repeat(5 - llenas)}</i></span>`;
}

/** Barra de satisfacción. En rojo por debajo del 60%: ahí hay que mirar. */
function medidor(pct, votos) {
  if (pct === null || pct === undefined || !votos) {
    return '<span class="muted">sin votos</span>';
  }
  const p = Math.max(0, Math.min(100, Number(pct)));
  return `<span class="meter">
    <span class="meter-track"><span class="meter-fill${p < 60 ? ' bajo' : ''}"
      style="width:${p}%"></span></span>
    <span class="meter-n">${p}%</span></span>`;
}

function chips(respuestas) {
  if (!respuestas || typeof respuestas !== 'object') return '';
  return Object.values(respuestas)
    .map(v => `<span class="chip">${esc(Array.isArray(v) ? v.join(', ') : v)}</span>`)
    .join('');
}

const DIM_ES = {
  person: 'Para quién', occasion: 'Momento', climate: 'Clima', style: 'Familia',
  sillage: 'Presencia', school: 'Escuela', risk: 'La elección', concentration: 'Duración',
  avoid: 'Lo que no soporta'
};
const dimEs = k => DIM_ES[k] || k || '—';

const ESTADOS = {
  completo: 'Terminó',
  abandono: 'Lo dejó a medias',
  'sin empezar': 'No empezó'
};

/* --------------------------------------------------------- rango de fechas */

/*  El rango manda sobre todo el panel a la vez. Vacio = todo, que es lo que
 *  hay al entrar: mas vale enseñar de mas y que lo acoten, que arrancar
 *  filtrado por una fecha que nadie eligio y que se lea como "no hay datos". */
const rango = { desde: null, hasta: null };

/** ¿Cae esta fecha dentro del rango? Sin rango, todo cae dentro. */
function enRango(iso) {
  if (!rango.desde && !rango.hasta) return true;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (rango.desde && t < rango.desde) return false;
  if (rango.hasta && t > rango.hasta) return false;
  return true;
}

/*  Las vistas que son un agregado del total —resumen, perfumes, respuestas,
 *  embudo— NO se pueden filtrar por fecha aqui: vienen ya sumadas de la base y
 *  recortarlas en el navegador daria un numero que no significa nada. Las que
 *  se filtran son las que traen una fila por hecho, con su fecha. */
function filtrarPorFecha(f) {
  return {
    ...f,
    matches:     (f.matches || []).filter(m => enRango(m.created_at)),
    sesiones:    (f.sesiones || []).filter(s => enRango(s.created_at)),
    comentarios: (f.comentarios || []).filter(c => enRango(c.created_at)),
    flojos:      (f.flojos || []).filter(v => enRango(v.created_at)),
    visitas:     (f.visitas || []).filter(v => enRango(v.ultima)),
    recomendados:(f.recomendados || []).filter(r => enRango(r.created_at))
  };
}

const ATAJOS = [
  { id: 'todo', txt: 'Todo',    dias: null },
  { id: 'hoy',  txt: 'Hoy',     dias: 0 },
  { id: '7',    txt: '7 días',  dias: 7 },
  { id: '30',   txt: '30 días', dias: 30 }
];

function montarAtajos() {
  $('atajos').innerHTML = ATAJOS.map(a =>
    `<button class="atajo${a.id === 'todo' ? ' is-on' : ''}" data-atajo="${a.id}" type="button">${a.txt}</button>`
  ).join('');
  $('atajos').querySelectorAll('[data-atajo]').forEach(b => {
    b.addEventListener('click', () => {
      const a = ATAJOS.find(x => x.id === b.dataset.atajo);
      if (a.dias === null) { $('desde').value = ''; $('hasta').value = ''; }
      else {
        const hoy = new Date();
        const ini = new Date(hoy);
        ini.setDate(hoy.getDate() - a.dias);
        $('desde').value = iso(ini);
        $('hasta').value = iso(hoy);
      }
      aplicarRango(b.dataset.atajo);
    });
  });
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function aplicarRango(atajo) {
  const d = $('desde').value, h = $('hasta').value;
  // El "hasta" incluye el dia entero: si no, elegir hoy y hoy no devolveria
  // nada de lo de esta tarde.
  rango.desde = d ? new Date(d + 'T00:00:00').getTime() : null;
  rango.hasta = h ? new Date(h + 'T23:59:59.999').getTime() : null;
  totems.fechas(rango.desde, rango.hasta);
  $('atajos').querySelectorAll('.atajo').forEach(b =>
    b.classList.toggle('is-on', atajo ? b.dataset.atajo === atajo
                                      : (!d && !h && b.dataset.atajo === 'todo')));
  pintar();
}

/* ------------------------------------------------------------- secciones */

const SECCIONES = [
  { id: 'resumen',     txt: 'Resumen' },
  { id: 'totems',      txt: 'Tótems' },
  { id: 'personas',    txt: 'Personas',    n: () => datos.personas?.length },
  { id: 'comentarios', txt: 'Comentarios', n: () => mostrado.comentarios?.length },
  { id: 'perfumes',    txt: 'Perfumes',    n: () => datos.perfumes?.length },
  { id: 'respuestas',  txt: 'Respuestas' },
  { id: 'matches',     txt: 'Matches',     n: () => mostrado.matches?.length },
  { id: 'visitas',     txt: 'Visitas e IP', n: () => mostrado.visitas?.length }
];

let seccion = 'resumen';

function montarNav() {
  $('nav').innerHTML = SECCIONES.map(s =>
    `<button class="nav-item${s.id === seccion ? ' is-on' : ''}" data-sec="${s.id}" type="button">
       <span>${esc(s.txt)}</span><span class="nav-n" data-n-de="${s.id}"></span>
     </button>`).join('');
  $('nav').querySelectorAll('[data-sec]').forEach(b => {
    b.addEventListener('click', () => irA(b.dataset.sec));
  });
}

function irA(id) {
  seccion = id;
  const s = SECCIONES.find(x => x.id === id);
  $('tituloSec').textContent = s ? s.txt : id;
  document.querySelectorAll('.sec').forEach(n => { n.hidden = n.dataset.sec !== id; });
  totems.ver(id === 'totems');
  $('nav').querySelectorAll('.nav-item').forEach(b =>
    b.classList.toggle('is-on', b.dataset.sec === id));
  $('lado').classList.remove('abierta');
  location.hash = '#' + id;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function contadoresNav() {
  SECCIONES.forEach(s => {
    const n = $('nav').querySelector(`[data-n-de="${s.id}"]`);
    if (n) n.textContent = s.n ? n0(s.n() ?? 0) : '';
  });
}

/* ----------------------------------------------------------- las tablas */

const TOTAL_PASOS = 8;

function montarTablas() {
  tablas.personas = crearTabla($('personasWrap'), {
    buscarTxt: 'Buscar persona…',
    orden: { col: 'Última vez', dir: 'desc' },
    vacio: 'Nadie ha puesto su nombre todavía.',
    buscarEn: f => f.persona,
    filtros: [
      { id: 'voto', label: 'Con votos',
        opciones: [{ v: 'si', txt: 'Sí' }, { v: 'no', txt: 'No' }],
        test: (f, v) => (v === 'si') === (f.votos > 0) }
    ],
    sel: f => f.persona === filtroPersona,
    onClick: f => {
      filtroPersona = filtroPersona === f.persona ? null : f.persona;
      tablas.personas.repintar();
      tablas.matches.buscar(filtroPersona || '');
      tablas.comentarios.buscar(filtroPersona || '');
      tablas.sesiones.buscar(filtroPersona || '');
    },
    cols: [
      { k: 'Persona', cls: 'strong', sort: f => f.persona, v: f => esc(f.persona) },
      { k: 'Tests', num: true, sort: f => f.tests, v: f => n0(f.tests) },
      { k: 'Votos', num: true, sort: f => f.votos, v: f => n0(f.votos) },
      { k: 'Estrellas', sort: f => f.estrellas_promedio, v: f => estrellas(f.estrellas_promedio) },
      { k: 'Satisfacción', sort: f => f.satisfaccion_pct, v: f => medidor(f.satisfaccion_pct, f.votos) },
      { k: 'Última vez', cls: 'muted', sort: f => new Date(f.ultima_vez).getTime(),
        v: f => fecha(f.ultima_vez) }
    ]
  });

  tablas.sesiones = crearTabla($('sesionesWrap'), {
    buscarTxt: 'Buscar por nombre o perfume…',
    orden: { col: 'Cuándo', dir: 'desc' },
    vacio: 'Todavía no ha pasado nadie.',
    buscarEn: f => [f.persona, f.perfume, f.estado, dimEs(f.ultima_pregunta)].join(' '),
    filtros: [
      { id: 'estado', label: '¿Terminó?',
        opciones: Object.entries(ESTADOS).map(([v, txt]) => ({ v, txt })),
        test: (f, v) => f.estado === v },
      { id: 'voto', label: 'Votó',
        opciones: [{ v: 'si', txt: 'Sí' }, { v: 'no', txt: 'No' }],
        test: (f, v) => (v === 'si') === !!f.voto },
      { id: 'paso', label: 'Se quedó en',
        opciones: Object.keys(DIM_ES).map((k, i) => ({ v: String(i + 1), txt: `${i + 1}. ${DIM_ES[k]}` })),
        test: (f, v) => String(f.paso_alcanzado) === v }
    ],
    cols: [
      { k: 'Cuándo', cls: 'muted', sort: f => new Date(f.created_at).getTime(), v: f => fecha(f.created_at) },
      { k: 'Persona', cls: 'strong', sort: f => f.persona,
        v: f => f.persona ? esc(f.persona) : '<span class="muted">sin nombre</span>' },
      { k: 'Estado', sort: f => f.estado, v: f =>
        `<span class="tag tag-${String(f.estado).replace(' ', '-')}">${esc(ESTADOS[f.estado] || f.estado)}</span>` },
      { k: 'Llegó hasta', sort: f => f.paso_alcanzado, v: f =>
        f.estado === 'completo'
          ? '<span class="muted">el final</span>'
          : f.paso_alcanzado
            ? `<b>${f.paso_alcanzado}</b> <span class="muted">de ${TOTAL_PASOS} · ${esc(dimEs(f.ultima_pregunta))}</span>`
            : '<span class="muted">la portada</span>' },
      { k: 'Perfume', sort: f => f.perfume, v: f => esc(f.perfume || '') },
      { k: 'Estrellas', sort: f => f.estrellas, v: f => estrellas(f.estrellas) }
    ]
  });

  tablas.comentarios = crearTabla($('comentariosWrap'), {
    buscarTxt: 'Buscar en los comentarios…',
    orden: { col: 'Cuándo', dir: 'desc' },
    vacio: 'Todavía no ha escrito nadie.',
    buscarEn: f => [f.persona, f.texto, f.perfume, f.marca, f.pais, f.ip].join(' '),
    filtros: [
      { id: 'estrellas', label: 'Estrellas',
        opciones: [
          { v: 'alta', txt: '4 o 5' }, { v: 'media', txt: '3' },
          { v: 'baja', txt: '1 o 2' }, { v: 'sin', txt: 'Sin voto' }
        ],
        test: (f, v) => {
          const s = f.estrellas;
          if (v === 'sin') return s === null || s === undefined;
          if (s === null || s === undefined) return false;
          return v === 'alta' ? s >= 4 : v === 'media' ? s === 3 : s <= 2;
        } }
    ],
    cols: [
      { k: 'Cuándo', cls: 'muted', sort: f => new Date(f.created_at).getTime(), v: f => fecha(f.created_at) },
      { k: 'Persona', cls: 'strong', sort: f => f.persona,
        v: f => f.persona ? esc(f.persona) : '<span class="muted">sin nombre</span>' },
      { k: 'Comentario', cls: 'ancho cita', sort: f => f.texto, v: f => esc(f.texto) },
      { k: 'Sobre', sort: f => f.perfume, v: f => esc(f.perfume || '') },
      { k: 'Estrellas', sort: f => f.estrellas, v: f => estrellas(f.estrellas) },
      { k: 'País', cls: 'muted', sort: f => f.pais, v: f => esc(f.pais || '—') },
      { k: 'IP', cls: 'muted', sort: f => f.ip, v: f => esc(f.ip || '—') }
    ]
  });

  tablas.perfumes = crearTabla($('perfumesWrap'), {
    buscarTxt: 'Buscar perfume o marca…',
    orden: { col: 'Veces', dir: 'desc' },
    vacio: 'Todavía no se ha recomendado nada.',
    buscarEn: f => [f.perfume, f.marca, f.sku].join(' '),
    filtros: [
      { id: 'votos', label: 'Votado',
        opciones: [{ v: 'si', txt: 'Sí' }, { v: 'no', txt: 'Todavía no' }],
        test: (f, v) => (v === 'si') === (f.votos > 0) },
      { id: 'sat', label: 'Satisfacción',
        opciones: [
          { v: 'alta', txt: '80% o más' },
          { v: 'media', txt: 'entre 50 y 80%' },
          { v: 'baja', txt: 'menos del 50%' }
        ],
        test: (f, v) => {
          if (!f.votos) return false;
          const p = Number(f.satisfaccion_pct);
          return v === 'alta' ? p >= 80 : v === 'media' ? (p >= 50 && p < 80) : p < 50;
        } }
    ],
    cols: [
      { k: 'Perfume', cls: 'strong', sort: f => f.perfume, v: f => esc(f.perfume) },
      { k: 'Marca', cls: 'muted', sort: f => f.marca, v: f => esc(f.marca || '') },
      { k: 'Veces', num: true, sort: f => f.veces_recomendado, v: f => n0(f.veces_recomendado) },
      { k: 'Afinidad', num: true, cls: 'muted', sort: f => f.afinidad_media,
        v: f => f.afinidad_media ? n0(f.afinidad_media) + '%' : '—' },
      { k: 'Votos', num: true, sort: f => f.votos, v: f => n0(f.votos) },
      { k: 'Estrellas', sort: f => f.estrellas_promedio, v: f => estrellas(f.estrellas_promedio) },
          { k: 'En el top 4', num: true, sort: f => f.veces_en_top4,
        v: f => f.veces_en_top4 === null || f.veces_en_top4 === undefined
          ? '—' : n0(f.veces_en_top4) },
  { k: 'Satisfacción', sort: f => f.satisfaccion_pct, v: f => medidor(f.satisfaccion_pct, f.votos) }
    ]
  });

  tablas.respuestas = crearTabla($('respuestasWrap'), {
    buscarTxt: 'Buscar opción…',
    orden: { col: 'Veces', dir: 'desc' },
    porPagina: 25,
    vacio: 'Todavía no hay respuestas.',
    buscarEn: f => [dimEs(f.dimension), f.opcion].join(' '),
    filtros: [
      { id: 'dim', label: 'Pregunta',
        opciones: Object.entries(DIM_ES).map(([v, txt]) => ({ v, txt })),
        test: (f, v) => f.dimension === v }
    ],
    cols: [
      { k: 'Pregunta', cls: 'muted', sort: f => dimEs(f.dimension), v: f => esc(dimEs(f.dimension)) },
      { k: 'Opción', cls: 'strong', sort: f => f.opcion, v: f => esc(f.opcion) },
      { k: 'Veces', num: true, sort: f => f.veces, v: f => n0(f.veces) },
      { k: 'Reparto', sort: f => f.pct, v: f => `<span class="meter">
          <span class="meter-track"><span class="meter-fill" style="width:${f.pct}%"></span></span>
          <span class="meter-n">${n0(f.pct)}%</span></span>` }
    ]
  });

  tablas.recomendados = crearTabla($('recomendadosWrap'), {
    buscarTxt: 'Buscar perfume, marca o persona…',
    orden: { col: 'Cuándo', dir: 'desc' },
    porPagina: 20,
    vacio: 'Todavía no hay propuestas. Si acabas de correr el SQL, recarga.',
    buscarEn: f => [f.persona, f.perfume, f.marca].join(' '),
    filtros: [
      { id: 'pos', label: 'Puesto',
        opciones: [
          { v: '1', txt: '1º (el titular)' }, { v: '2', txt: '2º' },
          { v: '3', txt: '3º' }, { v: '4', txt: '4º' }
        ],
        test: (f, v) => String(f.posicion) === v },
      { id: 'voto', label: 'Con voto',
        opciones: [{ v: 'si', txt: 'Sí' }, { v: 'no', txt: 'No' }],
        test: (f, v) => (v === 'si') === (f.estrellas !== null && f.estrellas !== undefined) }
    ],
    cols: [
      { k: 'Cuándo', cls: 'muted', sort: f => new Date(f.created_at).getTime(),
        v: f => fecha(f.created_at) },
      { k: 'Persona', cls: 'strong', sort: f => f.persona,
        v: f => f.persona ? esc(f.persona) : '<span class="muted">sin nombre</span>' },
      { k: 'Puesto', num: true, sort: f => f.posicion,
        v: f => f.posicion === 1
          ? '<span class="tag tag-completo">1º</span>'
          : `<span class="muted">${f.posicion}º</span>` },
      { k: 'Perfume', cls: 'strong', sort: f => f.perfume, v: f => esc(f.perfume || '') },
      { k: 'Marca', cls: 'muted', sort: f => f.marca, v: f => esc(f.marca || '') },
      { k: 'Afinidad', num: true, sort: f => f.afinidad,
        v: f => f.afinidad ? f.afinidad + '%' : '—' },
      { k: 'Precio', num: true, cls: 'muted', sort: f => f.precio,
        v: f => f.precio ? '$' + f.precio : '—' },
      /*  El voto solo se enseña en el titular. En los otros tres se pone una
       *  raya y no las estrellas del match: la persona valoro lo que tenia
       *  arriba, y repetir ese voto en los acompañantes seria inventarselo. */
      { k: 'Estrellas', sort: f => f.estrellas,
        v: f => f.posicion === 1 ? estrellas(f.estrellas) : '<span class="muted">—</span>' },
      { k: 'Motivo', cls: 'muted', sort: f => f.motivo, v: f => esc(f.motivo || '') }
    ]
  });

  tablas.flojos = crearTabla($('flojosWrap'), {
    buscarTxt: 'Buscar perfume o persona…',
    orden: { col: 'Cuándo', dir: 'desc' },
    vacio: 'Ningún match por debajo de 4 estrellas. Bien.',
    buscarEn: f => [f.persona, f.perfume, f.marca].join(' '),
    filtros: [
      { id: 'estrellas', label: 'Estrellas',
        opciones: [1, 2, 3].map(n => ({ v: String(n), txt: `${n} ★` })),
        test: (f, v) => String(f.estrellas) === v }
    ],
    cols: [
      { k: 'Cuándo', cls: 'muted', sort: f => new Date(f.created_at).getTime(), v: f => fecha(f.created_at) },
      { k: 'Estrellas', sort: f => f.estrellas, v: f => estrellas(f.estrellas) },
      { k: 'Perfume', cls: 'strong', sort: f => f.perfume, v: f => esc(f.perfume || '') },
      { k: 'Marca', cls: 'muted', sort: f => f.marca, v: f => esc(f.marca || '') },
      { k: 'Afinidad', num: true, cls: 'muted', sort: f => f.afinidad,
        v: f => f.afinidad ? f.afinidad + '%' : '—' },
      { k: 'Persona', sort: f => f.persona, v: f => esc(f.persona || '') },
      { k: 'Pidió', v: f => chips(f.respuestas) }
    ]
  });

  tablas.matches = crearTabla($('matchesWrap'), {
    buscarTxt: 'Buscar persona, perfume o marca…',
    orden: { col: 'Cuándo', dir: 'desc' },
    vacio: 'Todavía no hay matches.',
    buscarEn: f => [f.persona, f.perfume, f.marca, f.motivo].join(' '),
    filtros: [
      { id: 'motivo', label: 'Motivo',
        opciones: [
          { v: 'initial', txt: 'Terminó el test' },
          { v: 'promote', txt: 'Subió otra opción' },
          { v: 'edit', txt: 'Cambió una respuesta' },
          { v: 'shared_link', txt: 'Enlace compartido' }
        ],
        test: (f, v) => f.motivo === v },
      { id: 'voto', label: 'Votado',
        opciones: [{ v: 'si', txt: 'Sí' }, { v: 'no', txt: 'No' }],
        test: (f, v) => (v === 'si') === (f.estrellas !== null && f.estrellas !== undefined) }
    ],
    cols: [
      { k: 'Cuándo', cls: 'muted', sort: f => new Date(f.created_at).getTime(), v: f => fecha(f.created_at) },
      { k: 'Persona', cls: 'strong', sort: f => f.persona, v: f => esc(f.persona || '') },
      { k: 'Perfume', cls: 'strong', sort: f => f.perfume, v: f => esc(f.perfume || '') },
      { k: 'Marca', cls: 'muted', sort: f => f.marca, v: f => esc(f.marca || '') },
      { k: 'Afinidad', num: true, sort: f => f.afinidad, v: f => f.afinidad ? f.afinidad + '%' : '—' },
      { k: 'Estrellas', sort: f => f.estrellas, v: f => estrellas(f.estrellas) },
      { k: 'Motivo', cls: 'muted', sort: f => f.motivo, v: f => esc(f.motivo || '') },
      { k: 'Seg.', num: true, cls: 'muted', sort: f => f.segundos, v: f => f.segundos ?? '—' },
      { k: 'Contestó', v: f => chips(f.respuestas) }
    ]
  });

  tablas.visitas = crearTabla($('visitasWrap'), {
    buscarTxt: 'Buscar IP, país o nombre…',
    orden: { col: 'Última', dir: 'desc' },
    vacio: 'Todavía no hay visitas registradas. Si acabas de correr el SQL, '
         + 'las IP se guardan desde la siguiente pasada: las de antes no las teníamos.',
    buscarEn: f => [f.ip, f.pais, f.nombres].join(' '),
    filtros: [
      { id: 'coment', label: 'Con comentarios',
        opciones: [{ v: 'si', txt: 'Sí' }, { v: 'no', txt: 'No' }],
        test: (f, v) => (v === 'si') === (f.comentarios > 0) }
    ],
    cols: [
      { k: 'IP', cls: 'strong', sort: f => f.ip, v: f => esc(f.ip) },
      { k: 'País', cls: 'muted', sort: f => f.pais, v: f => esc(f.pais) },
      { k: 'Pasadas', num: true, sort: f => f.pasadas, v: f => n0(f.pasadas) },
      { k: 'Personas', num: true, sort: f => f.personas, v: f => n0(f.personas) },
      { k: 'Quiénes', cls: 'ancho', sort: f => f.nombres,
        v: f => f.nombres ? esc(f.nombres) : '<span class="muted">sin nombre</span>' },
      { k: 'Dispositivo', cls: 'muted', sort: f => f.dispositivo, v: f => esc(f.dispositivo || '—') },
      { k: 'Comentarios', num: true, sort: f => f.comentarios, v: f => n0(f.comentarios) },
      { k: 'Última', cls: 'muted', sort: f => new Date(f.ultima).getTime(), v: f => fecha(f.ultima) }
    ]
  });
}

/* ----------------------------------------------------------------- pintar */

/** Lo que se pinta: los datos crudos recortados al rango elegido. */
let mostrado = {};

function pintar() {
  mostrado = filtrarPorFecha(datos);
  pintarKpis();
  pintarEmbudo();
  pintarAbandono();
  tablas.personas.datos(datos.personas);
  tablas.sesiones.datos(mostrado.sesiones);
  tablas.comentarios.datos(mostrado.comentarios);
  tablas.perfumes.datos(datos.perfumes);
  tablas.respuestas.datos(datos.respuestas);
  tablas.recomendados.datos(mostrado.recomendados);
  tablas.flojos.datos(mostrado.flojos);
  tablas.matches.datos(mostrado.matches);
  tablas.visitas.datos(mostrado.visitas);
  contadoresNav();

  /*  Con el rango puesto, "todavia no hay X" seria falso: los hay, pero fuera
   *  de esas fechas. Se cambia el mensaje en las tablas que el rango recorta. */
  const acotadoTxt = 'Nada en ese rango de fechas.';
  [['sesiones', 'Todavía no ha pasado nadie.'],
   ['comentarios', 'Todavía no ha escrito nadie.'],
   ['matches', 'Todavía no hay matches.'],
   ['flojos', 'Ningún match por debajo de 4 estrellas. Bien.'],
   ['visitas', 'Todavía no hay visitas registradas.']]
    .forEach(([k, original]) =>
      tablas[k].vacioEs((rango.desde || rango.hasta) ? acotadoTxt : original));

  /*  Se dice en voz alta que hay dos clases de cifra en pantalla. Callarlo
   *  seria peor: alguien pondria "7 dias" y leeria el 53% de satisfaccion
   *  como si fuera el de esa semana. */
  const acotado = rango.desde || rango.hasta;
  $('rangoEco').textContent = acotado
    ? `${n0(mostrado.matches.length)} matches en el rango. Personas, perfumes y `
      + `respuestas siguen siendo el total: vienen ya sumados de la base.`
    : 'Sin acotar: se ve todo.';

  const t = datos.resumen.ultima_actividad;
  $('stamp').textContent = t ? 'última actividad ' + fecha(t) : 'sin actividad';

  document.querySelectorAll('.falta').forEach(n => n.remove());
  if (faltan.size) {
    const aviso = `<p class="falta">Falta esto en la base
      (${[...faltan].join(', ')}). Hay que correr
      <b>supabase/12_comentarios.sql</b> en el SQL Editor.</p>`;
    if (faltan.has('comentarios')) $('comentariosWrap').insertAdjacentHTML('beforebegin', aviso);
    if (faltan.has('visitas')) $('visitasWrap').insertAdjacentHTML('beforebegin', aviso);
    if (faltan.has('recomendados')) $('recomendadosWrap').insertAdjacentHTML('beforebegin',
      '<p class="falta">Falta la vista de las cuatro propuestas. Hay que correr '
      + '<b>supabase/13_los_cuatro.sql</b> en el SQL Editor.</p>');
  }
}

function pintarKpis() {
  const r = datos.resumen;
  const terminados = (mostrado.sesiones || []).filter(s => s.estado === 'completo').length;
  const dejados = (mostrado.sesiones || []).filter(s => s.estado === 'abandono').length;
  const k = [
    ['Personas', n0(r.nombres_distintos)],
    ['Tests terminados', n0(terminados)],
    ['Lo dejaron a medias', n0(dejados)],
    ['Votos', n0(r.votos)],
    ['Comentarios', n0((mostrado.comentarios || []).length)],
    ['Estrellas', r.estrellas_promedio ? n1(r.estrellas_promedio) + ' <small>de 5</small>' : '—'],
    ['Satisfacción', r.satisfaccion_pct !== null && r.satisfaccion_pct !== undefined
      ? n0(r.satisfaccion_pct) + '<small>%</small>' : '—'],
    ['Duración media', r.segundos_promedio ? n1(r.segundos_promedio) + '<small>s</small>' : '—']
  ];
  $('kpis').innerHTML = k.map(([kk, vv]) =>
    `<div class="kpi"><span class="kpi-k">${esc(kk)}</span><span class="kpi-v">${vv}</span></div>`).join('');
}

function barras(nodo, filas, vacio) {
  if (!filas.length) { nodo.innerHTML = `<p class="vacio">${esc(vacio)}</p>`; return; }
  const tope = Math.max(...filas.map(f => f[1]), 1);
  nodo.innerHTML = filas.map(([k, v]) => `
    <div class="fun-row">
      <span class="fun-k">${esc(k)}</span>
      <span class="fun-bar"><span class="fun-fill" style="width:${(v / tope * 100).toFixed(1)}%"></span></span>
      <span class="fun-n">${n0(v)}</span>
    </div>`).join('');
}

function pintarEmbudo() {
  const e = datos.embudo;
  barras($('funnel'), [
    ['Pusieron su nombre', e.pusieron_nombre || 0],
    ['Vieron su resultado', e.vieron_resultado || 0],
    ['Votaron el match', e.votaron || 0]
  ], 'Todavía no hay actividad.');
  if (e.pct_que_vota !== null && e.pct_que_vota !== undefined) {
    $('funnel').insertAdjacentHTML('beforeend',
      `<p class="block-help" style="margin:.5rem 0 0">Vota el <b>${n0(e.pct_que_vota)}%</b>
       de quien llega al resultado.</p>`);
  }
}

function pintarAbandono() {
  barras($('abandono'),
    (datos.abandono || []).map(a => [`${a.paso || 0}. ${dimEs(a.pregunta)}`, a.abandonos]),
    'Nadie ha dejado el test a medias.');
}

/* -------------------------------------------------------------- descarga */

/*
 * La descarga es un Excel con pestañas (excel.js): una que explica todo, el
 * resumen de los tótems, y los resultados y las pasadas por separado de los
 * tótems y de la web, mas los comentarios. Baja lo que se esta viendo: el
 * mismo rango de fechas que el panel.
 *
 * Las vistas del panel no dicen si una pasada fue en un tótem o en la web.
 * La cuenta del admin si puede leer las tablas (cm_sessions trae el tótem,
 * cm_matches la pasada de cada resultado), asi que se cruzan aqui al
 * descargar, de mil en mil filas, que es el tope de cada peticion.
 */
async function leerTabla(tabla, columnas, orden) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${tabla}?select=${columnas}&order=${orden}`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token, Range: `${desde}-${desde + 999}`, 'Range-Unit': 'items' }
    });
    if (r.status === 401 || r.status === 403) { salir(); throw new Error('sesión caducada'); }
    if (!r.ok) throw new Error(tabla + ': ' + r.status);
    const parte = await r.json();
    filas.push(...parte);
    if (parte.length < 1000) return filas;
  }
}

/** «2026-11-04 18:21», en la hora de quien descarga: se ordena bien como texto. */
const cuandoXl = v => v ? new Date(v).toLocaleString('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
const numXl = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);

/** La respuesta en palabras: «women» es «Mujer», ["no-dulce"] es «Lo muy dulce». */
const OPCIONES = new Map(PREGUNTAS_ES.map(q => [q.key, new Map((q.options || []).map(o => [o.value, o.label || o.title || o.value]))]));
function respuestaXl(clave, valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  const lista = Array.isArray(valor) ? valor : [valor];
  return lista.map(v => OPCIONES.get(clave)?.get(v) || v).join(', ');
}

const MOTIVOS = {
  initial: 'Primer resultado', edit: 'Cambió una respuesta',
  promote: 'Eligió otra de las opciones', shared_link: 'Abrió un link compartido'
};

async function descargarExcel() {
  const b = $('csvBtn');
  b.disabled = true;
  b.textContent = 'Preparando…';
  try {
    const desde = rango.desde ? new Date(rango.desde) : new Date(TOT_INICIO);
    const hasta = rango.hasta ? new Date(Math.min(rango.hasta, Date.now() + 60000)) : new Date(Date.now() + 60000);
    const [sesTablas, matTablas, totem] = await Promise.all([
      leerTabla('cm_sessions', 'id,totem', 'id'),
      leerTabla('cm_matches', 'id,session_id,client_id', 'id'),
      rpc('cm_totem_datos', { p_desde: desde.toISOString(), p_hasta: hasta.toISOString(), p_totem: null })
    ]);
    const totemDe = new Map(sesTablas.map(x => [x.id, x.totem || '']));
    const sesionDeMatch = new Map(matTablas.map(x => [x.id, x.session_id]));
    const sesionDeCliente = new Map(matTablas.map(x => [x.client_id, x.session_id]));
    const tot = id => totemDe.get(id) || '';

    const matches = (mostrado.matches || []).map(m => ({ ...m, _totem: tot(sesionDeMatch.get(m.id)) }));
    const sesiones = (mostrado.sesiones || []).map(x => ({ ...x, _totem: tot(x.id) }));
    const comentarios = (mostrado.comentarios || []).map(c => ({ ...c, _totem: tot(sesionDeCliente.get(c.match_id)) }));
    const comentPorMatch = new Map();
    for (const c of comentarios) if (c.match_id) comentPorMatch.set(c.match_id, [...(comentPorMatch.get(c.match_id) || []), c.texto]);

    const fechasTxt = (rango.desde || rango.hasta)
      ? `del ${$('desde').value || 'inicio'} al ${$('hasta').value || 'hoy'}`
      : 'todo, desde que hay datos';
    const E = v => ({ v, estilo: 'encabezado' }), S = v => ({ v, estilo: 'seccion' }), N = v => ({ v, estilo: 'nota' });

    /* --- resultados (uno por match) */
    const colsMatch = conTotem => [
      ['Fecha', 17, m => cuandoXl(m.created_at)],
      ['Persona', 16, m => m.persona || ''],
      ...(conTotem ? [['Tótem', 12, m => m._totem]] : []),
      ['Perfume', 28, m => m.perfume || ''],
      ['Marca', 18, m => m.marca || ''],
      ['SKU', 24, m => m.sku || ''],
      ['Afinidad (%)', 11, m => numXl(m.afinidad)],
      ['Precio (USD)', 11, m => numXl(m.precio)],
      ['Estrellas', 9, m => numXl(m.estrellas)],
      ['Comentario', 36, m => (comentPorMatch.get(m.match_id) || []).join(' | ') || m.comentario || ''],
      ['Otras opciones', 48, m => (m.alternativas || []).map(o => `${o.name || o.sku}${o.brand ? ' (' + o.brand + ')' : ''}${o.score != null ? ' ' + o.score + '%' : ''}`).join(' · ')],
      ['Cómo llegó', 22, m => MOTIVOS[m.motivo] || m.motivo || ''],
      ['Intento', 8, m => numXl(m.intento)],
      ['Segundos', 9, m => numXl(m.segundos)],
      ['Perfumes evaluados', 11, m => numXl(m.evaluados)],
      ...PREGUNTAS_ES.map(q => [q.eyebrow, 18, m => respuestaXl(q.key, m.respuestas?.[q.key] ?? m[q.key])]),
      ['Dispositivo', 11, m => m.dispositivo || ''],
      ['País', 6, m => m.pais || ''],
      ['IP', 15, m => m.ip || '']
    ];
    const hojaMatches = (nombre, lista, conTotem) => {
      const cols = colsMatch(conTotem);
      return { nombre, fijar: 1, anchos: cols.map(c => c[1]),
        filas: [cols.map(c => E(c[0])), ...lista.map(m => cols.map(c => c[2](m)))] };
    };

    /* --- pasadas (una por persona que abrió el Match, terminara o no) */
    const colsPasada = conTotem => [
      ['Fecha', 17, x => cuandoXl(x.created_at)],
      ['Persona', 16, x => x.persona || ''],
      ...(conTotem ? [['Tótem', 12, x => x._totem]] : []),
      ['Estado', 16, x => ESTADOS[x.estado] || x.estado || ''],
      ['Llegó hasta la pregunta', 12, x => numXl(x.paso_alcanzado)],
      ['Última pregunta', 18, x => PREGUNTAS_ES.find(q => q.key === x.ultima_pregunta)?.eyebrow || x.ultima_pregunta || ''],
      ['Perfume que le salió', 28, x => x.perfume || ''],
      ['Estrellas', 9, x => numXl(x.estrellas)],
      ['Dispositivo', 11, x => x.dispositivo || '']
    ];
    const hojaPasadas = (nombre, lista, conTotem) => {
      const cols = colsPasada(conTotem);
      return { nombre, fijar: 1, anchos: cols.map(c => c[1]),
        filas: [cols.map(c => E(c[0])), ...lista.map(x => cols.map(c => c[2](x)))] };
    };

    const esTotem = x => !!x._totem;
    const mT = matches.filter(esTotem), mW = matches.filter(x => !esTotem(x));
    const sT = sesiones.filter(esTotem), sW = sesiones.filter(x => !esTotem(x));
    const cT = comentarios.filter(esTotem), cW = comentarios.filter(x => !esTotem(x));
    const cuenta = (lista, f) => lista.filter(f).length;

    /* --- léeme */
    const filaResumen = (etq, t, w) => [etq, t, w, t + w];
    const leeme = {
      nombre: 'Léeme', anchos: [30, 14, 14, 14, 60],
      filas: [
        [{ v: 'Caché Match · Telemetría', estilo: 'titulo' }],
        [N(`Fechas: ${fechasTxt}. Descargado el ${cuandoXl(new Date())}. Las horas son las de esta computadora.`)],
        [],
        [S('Resumen')],
        [E(''), E('Tótems'), E('Web'), E('Total')],
        filaResumen('Pasadas (abrieron el Match)', sT.length, sW.length),
        filaResumen('Terminaron', cuenta(sT, x => x.estado === 'completo'), cuenta(sW, x => x.estado === 'completo')),
        filaResumen('Lo dejaron a medias', cuenta(sT, x => x.estado === 'abandono'), cuenta(sW, x => x.estado === 'abandono')),
        filaResumen('Resultados mostrados', mT.length, mW.length),
        filaResumen('Con estrellas', cuenta(mT, x => x.estrellas != null), cuenta(mW, x => x.estrellas != null)),
        filaResumen('Comentarios', cT.length, cW.length),
        [],
        [S('Qué hay en cada pestaña')],
        [E('Pestaña'), E('Qué tiene')],
        ['Tótems · resumen', 'Lo mismo que la sección Tótems: del tótem a la compra, por tótem, los perfumes que más salen, por día y hasta qué pregunta llega la gente.'],
        ['Tótems · resultados', 'Un renglón por cada resultado que se enseñó en un tótem: el perfume, sus otras opciones y lo que respondió la persona.'],
        ['Tótems · pasadas', 'Un renglón por cada persona que empezó en un tótem, haya terminado o no.'],
        ['Web · resultados', 'Igual que en los tótems, pero de quien hizo el Match en la página web.'],
        ['Web · pasadas', 'Igual que en los tótems, pero de la web.'],
        ['Comentarios', 'Lo que la gente escribió sobre su resultado, con su perfume y de dónde vino.'],
        [],
        [S('Qué significa cada columna')],
        [E('Columna'), E('Qué significa')],
        ['Afinidad (%)', 'Qué tanto encaja el perfume con lo que respondió la persona, según el Match.'],
        ['Otras opciones', 'Los otros 3 perfumes que se le propusieron, con su afinidad.'],
        ['Cómo llegó', 'Primer resultado; si cambió una respuesta; si eligió otra de las opciones; o si abrió un link compartido.'],
        ['Intento', 'Cuántas veces vio un resultado en esa misma pasada (1 es la primera).'],
        ['Segundos', 'Lo que tardó en responder las preguntas.'],
        ['Perfumes evaluados', 'Cuántos perfumes del catálogo comparó el Match para elegir.'],
        ['Estado', 'Terminó: vio su perfume. Lo dejó a medias: se fue en una pregunta. No empezó: abrió el Match y no respondió.'],
        ['Para quién, Momento… Lo que no', 'Lo que respondió en cada pregunta, con las palabras que vio en pantalla.'],
        ['Tótem', 'El tótem donde se hizo (entrada, etc.). En la web va vacío.']
      ]
    };

    /* --- tótems · resumen */
    const t = totem || {};
    const pc = (a, b) => b ? Math.round(100 * a / b) : 0;
    const vistas = new Map((t.preguntas || []).map(x => [x.paso, x.n]));
    const resumenTotem = {
      nombre: 'Tótems · resumen', anchos: [30, 26, 18, 26, 12],
      filas: [
        [{ v: 'Tótems', estilo: 'titulo' }],
        [N(`Fechas: ${fechasTxt}. Personas que pusieron su nombre en un tótem.`)],
        [],
        [S('Del tótem a la compra')],
        [E('Paso'), E('Personas'), E('% de los que empezaron')],
        ['Empezaron el Match', numXl(t.empezaron), 100],
        ['Terminaron', numXl(t.terminaron), pc(t.terminaron, t.empezaron)],
        ['Abrieron el mapa', numXl(t.abrieron_mapa), pc(t.abrieron_mapa, t.empezaron)],
        ['Se llevaron el mapa (escanearon el QR)', numXl(t.escanearon), pc(t.escanearon, t.empezaron)],
        ['Tocaron comprar', numXl(t.compraron), pc(t.compraron, t.empezaron)],
        [],
        [S('Por tótem')],
        [E('Tótem'), E('Empezaron'), E('Terminaron'), E('% que terminó')],
        ...(t.totems || []).map(x => [x.totem, numXl(x.empezaron), numXl(x.terminaron), pc(x.terminaron, x.empezaron)]),
        [],
        [S('Los perfumes que más salen')],
        [E('Perfume'), E('Marca'), E('SKU'), E('Veces')],
        ...(t.perfumes || []).map(x => [x.nombre || x.sku, x.marca || '', x.sku || '', numXl(x.n)]),
        [],
        [S('Por día')],
        [E('Día'), E('Personas que empezaron')],
        ...(t.por_dia || []).map(x => [x.dia, numXl(x.n)]),
        [],
        [S('Hasta qué pregunta llega la gente')],
        [E('Pregunta'), E('Personas que llegaron'), E('% de los que empezaron')],
        ...PREGUNTAS_ES.map((q, i) => [`${i + 1}. ${q.eyebrow}`, vistas.get(i + 1) || 0, pc(vistas.get(i + 1) || 0, t.empezaron)])
      ]
    };

    /* --- comentarios */
    const hojaComentarios = {
      nombre: 'Comentarios', fijar: 1, anchos: [17, 16, 12, 28, 18, 9, 60, 6],
      filas: [
        [E('Fecha'), E('Persona'), E('Dónde'), E('Perfume'), E('Marca'), E('Estrellas'), E('Comentario'), E('País')],
        ...comentarios.map(c => [cuandoXl(c.created_at), c.persona || '', c._totem ? 'Tótem ' + c._totem : 'Web',
          c.perfume || '', c.marca || '', numXl(c.estrellas), c.texto || '', c.pais || ''])
      ]
    };

    const libro = crearExcel([
      leeme, resumenTotem,
      hojaMatches('Tótems · resultados', mT, true), hojaPasadas('Tótems · pasadas', sT, true),
      hojaMatches('Web · resultados', mW, false), hojaPasadas('Web · pasadas', sW, false),
      hojaComentarios
    ]);

    const trozo = (rango.desde || rango.hasta) ? `${$('desde').value || 'inicio'}_a_${$('hasta').value || 'hoy'}` : 'todo';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(libro);
    a.download = `cache-match_${trozo}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    b.textContent = `${matches.length} resultados ✓`;
  } catch (e) {
    console.error(e);
    b.textContent = 'No se pudo: ' + (e.message || 'error').slice(0, 40);
  } finally {
    b.disabled = false;
    setTimeout(() => { b.textContent = 'Descargar Excel'; }, 2600);
  }
}

/* ---------------------------------------------------------------- eventos */

$('gateForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('gateBtn');
  const err = $('gateErr');
  err.hidden = true;
  btn.disabled = true;
  btn.textContent = 'Entrando…';
  try {
    await entrar($('pass').value);
    // Los datos se cargan ANTES de cambiar de pantalla. Al reves, un fallo de
    // carga dejaba el panel vacio a la vista y el mensaje de error escrito en
    // la pantalla que se acababa de ocultar.
    await cargar();
    $('gate').hidden = true;
    $('panel').hidden = false;
    irA(location.hash.slice(1) || 'resumen');
  } catch (ex) {
    err.textContent = /credential/i.test(ex.message)
      ? 'Contraseña incorrecta.'
      : /PGRST|does not exist|schema cache|desconocida/i.test(ex.message)
        ? 'Entraste bien, pero faltan vistas en la base: hay que correr los SQL de supabase/.'
        : 'No se pudo entrar: ' + ex.message;
    err.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Entrar';
  }
});

$('reloadBtn').addEventListener('click', async () => {
  const b = $('reloadBtn');
  b.disabled = true;
  b.textContent = 'Actualizando…';
  try { await cargar(); } catch (e) { console.error(e); }
  totems.recargar();
  b.disabled = false;
  b.textContent = 'Actualizar';
});

$('outBtn').addEventListener('click', salir);
$('menuBtn').addEventListener('click', () => $('lado').classList.toggle('abierta'));

montarNav();
montarTablas();

/* Si ya hay token de esta pestaña, se entra directo. Vive en sessionStorage y
   no en localStorage: cerrar la pestaña cierra la sesion, que es lo que se
   espera de un panel abierto en un equipo compartido. */
(async () => {
  let t = null;
  try { t = sessionStorage.getItem('cm_admin_token'); } catch { /* privado */ }
  if (!t) return;
  token = t;
  try {
    await cargar();
    $('gate').hidden = true;
    $('panel').hidden = false;
    irA(location.hash.slice(1) || 'resumen');
  } catch { salir(); }
})();

$('csvBtn').addEventListener('click', descargarExcel);
$('desde').addEventListener('change', () => aplicarRango());
$('hasta').addEventListener('change', () => aplicarRango());
montarAtajos();
