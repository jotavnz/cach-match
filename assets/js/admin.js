/**
 * Caché Match — panel de admin.
 *
 * Por que hay contraseña de verdad y no un `if (pass === 'admin123')`:
 *
 * La llave anon viaja dentro de este archivo, asi que cualquiera que abra la
 * pagina la tiene. Un candado en JavaScript se salta abriendo las
 * herramientas de desarrollo, y con esa llave se leerian los datos igual.
 *
 * Asi que la contraseña no abre una pantalla: abre una SESION de Supabase.
 * El rol `anon` no tiene permiso de lectura sobre nada; el rol
 * `authenticated` puede leer las siete vistas cm_admin_ y nada mas. Sin la
 * contraseña correcta no hay token, y sin token la base no devuelve una fila
 * aunque se pidan a mano.
 *
 * Quien cambie la contraseña: se cambia en Supabase (Authentication → Users),
 * no aqui. Aqui no hay ninguna contraseña escrita.
 */

const SUPABASE_URL = 'https://jxdisdkaduzpzqtcpgiv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZGlzZGthZHV6cHpxdGNwZ2l2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwNTI5MjEsImV4cCI6MjEwNDYyODkyMX0.h4nOl71PZfHawMwdl7Q16WerIMvxzodTjvCc9mCgSeM';
const ADMIN_EMAIL = 'admin@cacheperfume.com';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let token = null;
let datos = {};
let filtroPersona = null;
let limite = 40;

/* --------------------------------------------------------------- entrada */

function guardarToken(t) {
  token = t;
  try { sessionStorage.setItem('cm_admin_token', t); } catch { /* privado */ }
}

async function entrar(password) {
  const r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password })
  });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Error(d.msg || d.error_description || 'No entró');
  guardarToken(d.access_token);
}

function salir() {
  token = null;
  try { sessionStorage.removeItem('cm_admin_token'); } catch { /* privado */ }
  $('panel').hidden = true;
  $('gate').hidden = false;
  $('pass').value = '';
}

/* ----------------------------------------------------------------- datos */

async function leer(vista, query = '') {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${vista}?${query}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token }
  });
  if (r.status === 401 || r.status === 403) { salir(); throw new Error('sesión caducada'); }
  if (!r.ok) throw new Error(vista + ': ' + r.status + ' ' + await r.text());
  return r.json();
}

async function cargar() {
  const [resumen, embudo, personas, perfumes, respuestas, flojos, matches] = await Promise.all([
    leer('cm_admin_resumen'),
    leer('cm_admin_embudo'),
    leer('cm_admin_personas', 'limit=200'),
    leer('cm_admin_perfumes', 'limit=200'),
    leer('cm_admin_respuestas'),
    leer('cm_admin_flojos', 'limit=100'),
    leer('cm_admin_matches', 'limit=500')
  ]);
  datos = {
    resumen: resumen[0] || {}, embudo: embudo[0] || {},
    personas, perfumes, respuestas, flojos, matches
  };
  pintar();
}

/* ------------------------------------------------------------- utilidades */

const n0 = v => (v === null || v === undefined) ? '—' : Number(v).toLocaleString('es-VE');
const n1 = v => (v === null || v === undefined) ? '—' : Number(v).toFixed(1).replace('.', ',');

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

function tabla(nodo, cols, filas, opts = {}) {
  if (!filas.length) {
    nodo.innerHTML = `<tbody><tr><td class="vacio">${esc(opts.vacio || 'Todavía no hay datos.')}</td></tr></tbody>`;
    return;
  }
  nodo.innerHTML =
    `<thead><tr>${cols.map(c => `<th${c.num ? ' class="num"' : ''}>${esc(c.k)}</th>`).join('')}</tr></thead>`
    + `<tbody>${filas.map((f, i) => {
        const sel = opts.sel && opts.sel(f) ? ' is-sel' : '';
        const cl = opts.onClick ? ` class="clickable${sel}" data-i="${i}"` : (sel ? ` class="${sel.trim()}"` : '');
        return `<tr${cl}>${cols.map(c =>
          `<td class="${c.num ? 'num ' : ''}${c.cls || ''}">${c.v(f)}</td>`).join('')}</tr>`;
      }).join('')}</tbody>`;
  if (opts.onClick) {
    nodo.querySelectorAll('tbody tr.clickable').forEach(tr => {
      tr.onclick = () => opts.onClick(filas[Number(tr.dataset.i)]);
    });
  }
}

/* ----------------------------------------------------------------- pintar */

function pintar() {
  pintarKpis();
  pintarEmbudo();
  pintarPersonas();
  pintarPerfumes();
  pintarRespuestas();
  pintarFlojos();
  pintarMatches();
  const t = datos.resumen.ultima_actividad;
  $('stamp').textContent = t
    ? 'última actividad ' + new Date(t).toLocaleString('es-VE',
        { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'sin actividad';
}

function pintarKpis() {
  const r = datos.resumen;
  const k = [
    ['Personas', n0(r.nombres_distintos)],
    ['Tests completados', n0(r.tests_completados)],
    ['Votos', n0(r.votos)],
    ['Estrellas', r.estrellas_promedio ? n1(r.estrellas_promedio) + ' <small>de 5</small>' : '—'],
    ['Satisfacción', r.satisfaccion_pct !== null && r.satisfaccion_pct !== undefined
      ? n0(r.satisfaccion_pct) + '<small>%</small>' : '—'],
    ['Duración media', r.segundos_promedio ? n1(r.segundos_promedio) + '<small>s</small>' : '—']
  ];
  $('kpis').innerHTML = k.map(([kk, vv]) =>
    `<div class="kpi"><span class="kpi-k">${esc(kk)}</span><span class="kpi-v">${vv}</span></div>`).join('');
}

function pintarEmbudo() {
  const e = datos.embudo;
  const pasos = [
    ['Pusieron su nombre', e.pusieron_nombre || 0],
    ['Vieron su resultado', e.vieron_resultado || 0],
    ['Votaron el match', e.votaron || 0]
  ];
  const tope = Math.max(...pasos.map(p => p[1]), 1);
  $('funnel').innerHTML = pasos.map(([k, v]) => `
    <div class="fun-row">
      <span class="fun-k">${esc(k)}</span>
      <span class="fun-bar"><span class="fun-fill" style="width:${(v / tope * 100).toFixed(1)}%"></span></span>
      <span class="fun-n">${n0(v)}</span>
    </div>`).join('')
    + (e.pct_que_vota !== null && e.pct_que_vota !== undefined
      ? `<p class="block-help" style="margin:.5rem 0 0">Vota el <b>${n0(e.pct_que_vota)}%</b>
         de quien llega al resultado.</p>` : '');
}

function pintarPersonas() {
  tabla($('personas'), [
    { k: 'Persona', cls: 'strong', v: f => esc(f.persona) },
    { k: 'Tests', num: true, v: f => n0(f.tests) },
    { k: 'Votos', num: true, v: f => n0(f.votos) },
    { k: 'Estrellas', v: f => estrellas(f.estrellas_promedio) },
    { k: 'Satisfacción', v: f => medidor(f.satisfaccion_pct, f.votos) },
    { k: 'Última vez', cls: 'muted', v: f => new Date(f.ultima_vez)
        .toLocaleString('es-VE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) }
  ], datos.personas, {
    vacio: 'Nadie ha puesto su nombre todavía.',
    sel: f => f.persona === filtroPersona,
    onClick: f => {
      filtroPersona = filtroPersona === f.persona ? null : f.persona;
      limite = 40;
      pintarPersonas();
      pintarMatches();
      $('matches').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}

function pintarPerfumes() {
  tabla($('perfumes'), [
    { k: 'Perfume', cls: 'strong', v: f => esc(f.perfume) },
    { k: 'Marca', cls: 'muted', v: f => esc(f.marca || '') },
    { k: 'Veces', num: true, v: f => n0(f.veces_recomendado) },
    { k: 'Afinidad', num: true, cls: 'muted', v: f => f.afinidad_media ? n0(f.afinidad_media) + '%' : '—' },
    { k: 'Votos', num: true, v: f => n0(f.votos) },
    { k: 'Estrellas', v: f => estrellas(f.estrellas_promedio) },
    { k: 'Satisfacción', v: f => medidor(f.satisfaccion_pct, f.votos) }
  ], datos.perfumes, { vacio: 'Todavía no se ha recomendado nada.' });
}

const DIM_ES = {
  person: 'Para quién', occasion: 'Momento', climate: 'Clima', style: 'Familia',
  sillage: 'Presencia', school: 'Escuela', risk: 'La elección', concentration: 'Duración'
};

function pintarRespuestas() {
  const porDim = {};
  for (const r of datos.respuestas) (porDim[r.dimension] ||= []).push(r);
  const claves = Object.keys(DIM_ES).filter(k => porDim[k]);
  if (!claves.length) {
    $('respuestas').innerHTML = '<p class="vacio">Todavía no hay respuestas.</p>';
    return;
  }
  $('respuestas').innerHTML = claves.map(k => `
    <div>
      <p class="dim-k">${esc(DIM_ES[k] || k)}</p>
      ${porDim[k].map(o => `
        <div>
          <div class="dim-lbl">
            <span>${esc(o.opcion)}</span>
            <span class="dim-pct">${n0(o.pct)}% · ${n0(o.veces)}</span>
          </div>
          <div class="dim-bar"><span class="dim-fill" style="width:${o.pct}%"></span></div>
        </div>`).join('')}
    </div>`).join('');
}

function pintarFlojos() {
  tabla($('flojos'), [
    { k: 'Estrellas', v: f => estrellas(f.estrellas) },
    { k: 'Perfume', cls: 'strong', v: f => esc(f.perfume || '') },
    { k: 'Marca', cls: 'muted', v: f => esc(f.marca || '') },
    { k: 'Afinidad', num: true, cls: 'muted', v: f => f.afinidad ? f.afinidad + '%' : '—' },
    { k: 'Persona', v: f => esc(f.persona || '') },
    { k: 'Pidió', v: f => chips(f.respuestas) }
  ], datos.flojos, { vacio: 'Ningún match por debajo de 4 estrellas. Bien.' });
}

function chips(respuestas) {
  if (!respuestas || typeof respuestas !== 'object') return '';
  return Object.entries(respuestas)
    .map(([, v]) => `<span class="chip">${esc(Array.isArray(v) ? v.join(', ') : v)}</span>`)
    .join('');
}

function pintarMatches() {
  let filas = datos.matches;
  if (filtroPersona) filas = filas.filter(f => f.persona === filtroPersona);
  const total = filas.length;
  const vista = filas.slice(0, limite);

  $('clearFilter').hidden = !filtroPersona;
  $('clearFilter').textContent = filtroPersona ? `Sólo ${filtroPersona} — quitar filtro` : '';

  tabla($('matches'), [
    { k: 'Cuándo', cls: 'muted', v: f => new Date(f.created_at)
        .toLocaleString('es-VE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) },
    { k: 'Persona', cls: 'strong', v: f => esc(f.persona || '') },
    { k: 'Perfume', cls: 'strong', v: f => esc(f.perfume || '') },
    { k: 'Marca', cls: 'muted', v: f => esc(f.marca || '') },
    { k: 'Afinidad', num: true, v: f => f.afinidad ? f.afinidad + '%' : '—' },
    { k: 'Estrellas', v: f => estrellas(f.estrellas) },
    { k: 'Motivo', cls: 'muted', v: f => esc(f.motivo || '') },
    { k: 'Seg.', num: true, cls: 'muted', v: f => f.segundos ?? '—' },
    { k: 'Contestó', v: f => chips(f.respuestas) }
  ], vista, { vacio: filtroPersona ? 'Esa persona no tiene matches.' : 'Todavía no hay matches.' });

  const mas = total > limite;
  $('masBtn').hidden = !mas;
  $('masBtn').textContent = `Ver más (${n0(total - limite)} restantes)`;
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
    // la pantalla que se acababa de ocultar: parecia que no habia datos.
    await cargar();
    $('gate').hidden = true;
    $('panel').hidden = false;
  } catch (ex) {
    err.textContent = /credential/i.test(ex.message)
      ? 'Contraseña incorrecta.'
      : /PGRST|does not exist|schema cache/i.test(ex.message)
        ? 'Entraste bien, pero faltan las vistas: hay que correr supabase/03_votos_y_admin.sql.'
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
  b.disabled = false;
  b.textContent = 'Actualizar';
});

$('outBtn').addEventListener('click', salir);

$('clearFilter').addEventListener('click', () => {
  filtroPersona = null;
  limite = 40;
  pintarPersonas();
  pintarMatches();
});

$('masBtn').addEventListener('click', () => { limite += 60; pintarMatches(); });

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
  } catch { salir(); }
})();
