/**
 * Caché Match — la telemetria de los tótems.
 *
 * Aparte de la Telemetria de siempre (admin.html, que se queda para la web) y
 * a proposito con pocos numeros: cuanta gente y cuando, hasta donde llega,
 * que le sale y si se lleva el mapa y toca comprar. Cada bloque dice en una
 * frase que significa. Lo pidio asi el equipo: la de antes tenia once
 * secciones y costaba entenderla.
 *
 * Los numeros los calcula Supabase en una sola llamada, cm_totem_datos()
 * (supabase/17_telemetria_totems.sql), que solo contesta al admin. El login
 * es el mismo del admin en vivo y se comparte la sesion guardada: quien ya
 * entro alli, entra aqui sin contraseña.
 *
 * En la tienda: /pages/telemetria?view=totems (build-shopify.py).
 */
import { QUESTIONS } from './questions.js';
import { recurso, SHOPIFY } from './recursos.js';
import { vitrinaDelProducto } from './vitrinas.js';
import { paginar, controlesPagina } from './paginar.js';

const TOT_URL = 'https://rlutyrmhinpshuevjkqp.supabase.co';
const TOT_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJsdXR5cm1oaW5wc2h1ZXZqa3FwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNDEyNTMsImV4cCI6MjEwODYxNzI1M30.zZozFUn55YScPdmVTv_9zXO-zOc8x9iqlCxSuTmbtSY';
const TOT_EMAIL = 'admin@cacheperfume.com';
/*  Desde cuando hay tótems: «Todo» empieza aqui. */
const TOT_INICIO = new Date('2026-10-26T00:00:00');

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = n => Number(n || 0).toLocaleString('es');
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

// misma storageKey que el admin en vivo: una sola sesion para las dos paginas
const sb = window.supabase.createClient(TOT_URL, TOT_ANON, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cm-vivo-auth' }
});

let rango = '7';
let totem = '';            // '' = todos
let totemsVistos = [];     // los que salieron sin filtrar, para el selector
let catalogo = new Map();  // sku -> producto (foto, vitrina, agotado)
let pedido = 0;            // para descartar respuestas que llegan tarde
let ultimo = null;         // lo ultimo pintado, para repintar al girar la pantalla
/*  En que pagina va cada lista. Todas crecen solas (perfumes que salieron,
 *  vitrinas, tótems, dias), asi que ninguna se pinta entera. Vuelven a la
 *  primera con cada cambio de fechas o de tótem. */
let paginas = {};
const POR = { perfumes: 10, vitrinas: 8, totems: 10, dias: 10 };

try {
  const r = localStorage.getItem('cm_totems_rango');
  if (['hoy', '7', '30', 'todo'].includes(r)) rango = r;
} catch { /* modo privado */ }

/* ------------------------------------------------------------- entrada */

async function entrar(password) {
  const { data, error } = await sb.auth.signInWithPassword({ email: TOT_EMAIL, password });
  if (error || !data.session) throw new Error(error?.message || 'No entró');
}

async function salir() {
  await sb.auth.signOut();
  $('num').hidden = true;
  $('gate').hidden = false;
  $('pass').value = '';
}

/* ---------------------------------------------------------------- datos */

async function cargarCatalogo() {
  try {
    const d = await (await fetch(recurso('data/catalog.json'))).json();
    catalogo = new Map(d.products.map(p => [p.sku, p]));
  } catch { /* sin fotos ni vitrinas se sigue igual */ }
}

function fechas() {
  const hasta = new Date(Date.now() + 60 * 1000);
  let desde;
  if (rango === 'hoy') { desde = new Date(); desde.setHours(0, 0, 0, 0); }
  else if (rango === 'todo') desde = TOT_INICIO;
  else desde = new Date(Date.now() - Number(rango) * 86400000);
  return { desde, hasta };
}

async function cargar() {
  const yo = ++pedido;
  const { desde, hasta } = fechas();
  $('carga').textContent = 'Cargando…';
  $('cuerpo').classList.add('esperando');
  const { data, error } = await sb.rpc('cm_totem_datos', {
    p_desde: desde.toISOString(), p_hasta: hasta.toISOString(), p_totem: totem || null
  });
  if (yo !== pedido) return;
  $('cuerpo').classList.remove('esperando');
  if (error) {
    $('carga').textContent = /cm_totem_datos/.test(error.message)
      ? 'Falta correr supabase/17_telemetria_totems.sql en Supabase.'
      : 'No se pudieron traer los números: ' + error.message;
    return;
  }
  $('carga').textContent = '';
  if (!totem) totemsVistos = (data.totems || []).map(x => x.totem);
  selector();
  paginas = {};
  ultimo = { data, desde };
  pintar(data, desde);
}

/* ------------------------------------------------------------ pintar */

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DIAS_LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const horaTxt = h => h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`;
const clave = d => d.toLocaleDateString('en-CA');   // YYYY-MM-DD, la del dia local

function bloque(titulo, ayuda, cuerpo, clase = '') {
  return `<section class="bloque ${clase}">
    <h2>${esc(titulo)}</h2>
    <p class="ayuda">${esc(ayuda)}</p>
    ${cuerpo}
  </section>`;
}

function tile(etq, valor, sub) {
  return `<div class="tile"><p class="etq">${esc(etq)}</p><p class="valor">${valor}</p>
    <p class="sub">${esc(sub)}</p></div>`;
}

/*  El resumen: un solo numero grande (cuanta gente empezo) y el resto en
 *  tarjetas, cada una con su porcentaje respecto del paso de antes. */
function resumen(d) {
  const e = d.empezaron;
  return `<section class="bloque resumen">
    <div class="hero">
      <p class="etq">Empezaron el Match</p>
      <p class="hero-n">${fmt(e)}</p>
      <p class="sub">Personas que pusieron su nombre en un tótem.</p>
    </div>
    <div class="tiles">
      ${tile('Terminaron', fmt(d.terminaron), `${pct(d.terminaron, e)}% de los que empezaron`)}
      ${tile('Abrieron el mapa', fmt(d.abrieron_mapa), `${pct(d.abrieron_mapa, d.terminaron)}% de los que terminaron`)}
      ${tile('Se lo llevaron al celular', fmt(d.escanearon), 'Escanearon el QR del mapa')}
      ${tile('Tocaron comprar', fmt(d.compraron), 'Desde el celular, a cacheperfumes.com')}
      ${tile('Les gustó', d.estrellas != null ? `${String(d.estrellas).replace('.', ',')} <span class="estrella">★</span>` : '—',
             d.votos ? `De ${fmt(d.votos)} ${d.votos === 1 ? 'voto' : 'votos'}` : 'Todavía nadie votó')}
    </div>
  </section>`;
}

/*  Barras horizontales: una fila por paso, la barra es la parte del total. */
function barras(filas, total, { destacar = -1, lista = null } = {}) {
  const info = lista ? paginar(filas, paginas[lista], POR[lista]) : null;
  const ver = info ? info.items : filas;
  return `<div class="barras">${ver.map((f, i) => {
    const w = total ? Math.max(f.n ? 1.5 : 0, 100 * f.n / total) : 0;
    return `<div class="fila${i === destacar ? ' destacada' : ''}" data-tip="${esc(`${f.etq}: ${fmt(f.n)} (${pct(f.n, total)}%)`)}">
      <span class="fila-etq">${esc(f.etq)}</span>
      <span class="fila-pista"><span class="fila-barra" style="width:${w}%"></span></span>
      <span class="fila-n">${fmt(f.n)} <small>${pct(f.n, total)}%</small></span>
    </div>`;
  }).join('')}</div>${info ? controlesPagina(lista, info) : ''}`;
}

function embudo(d) {
  const pasos = [
    { etq: 'Empezaron', n: d.empezaron },
    { etq: 'Terminaron', n: d.terminaron },
    { etq: 'Abrieron el mapa', n: d.abrieron_mapa },
    { etq: 'Escanearon el QR', n: d.escanearon },
    { etq: 'Tocaron comprar', n: d.compraron }
  ];
  /*  Hasta que pregunta llega la gente, y donde se va mas. */
  const vistas = new Map((d.preguntas || []).map(x => [x.paso, x.n]));
  const pregs = QUESTIONS.map((q, i) => ({ etq: `${i + 1}. ${q.eyebrow}`, n: vistas.get(i + 1) || 0 }));
  let peor = -1, caida = 0;
  pregs.forEach((p, i) => {
    const antes = i ? pregs[i - 1].n : d.empezaron;
    if (antes - p.n > caida) { caida = antes - p.n; peor = i; }
  });
  const nota = peor >= 0 && caida > 0
    ? `<p class="nota">Donde más se van: <b>antes de «${esc(QUESTIONS[peor].eyebrow)}»</b> (${fmt(caida)} ${caida === 1 ? 'persona' : 'personas'}).</p>` : '';
  return bloque('Hasta dónde llega la gente',
      'De todos los que empezaron, cuántos llegan a cada paso. La barra es la parte del total.',
      `<div class="dos">
        <div><h3>Del tótem a la compra</h3>${barras(pasos, d.empezaron)}</div>
        <div><h3>Pregunta por pregunta</h3>${barras(pregs, d.empezaron, { destacar: peor })}${nota}</div>
      </div>`);
}

/*  Columnas: una por dia (o por hora, si es «Hoy»). Barras de <= 24px, punta
 *  redondeada, rejilla de pelo; la etiqueta solo en el maximo. */
function columnas(serie) {
  /*  Se dibuja al ancho que va a tener de verdad: con un viewBox fijo, en el
   *  celular el SVG se encogia y las fechas quedaban de 4px. Asi el texto
   *  mide siempre lo mismo y solo cambia cuantas fechas caben. */
  const W = Math.round(Math.min(900, Math.max(280, ($('cuerpo').clientWidth || 720) - 48)));
  const H = 180, abajo = 22, arriba = 18;
  const max = Math.max(1, ...serie.map(x => x.n));
  const paso = W / serie.length;
  const ancho = Math.min(24, paso * 0.62);
  const y = n => H - abajo - (H - abajo - arriba) * n / max;
  const cada = Math.ceil(serie.length / Math.max(3, Math.floor(W / 64)));
  const iMax = serie.findIndex(x => x.n === max);
  const barrasSvg = serie.map((x, i) => {
    const cx = paso * i + paso / 2, h = H - abajo - y(x.n);
    const r = Math.min(4, h);
    const d = h > 0
      ? `M${cx - ancho / 2},${H - abajo}V${y(x.n) + r}q0,-${r} ${r},-${r}H${cx + ancho / 2 - r}q${r},0 ${r},${r}V${H - abajo}Z` : '';
    return `<g class="col" data-tip="${esc(`${x.largo}: ${fmt(x.n)} ${x.n === 1 ? 'persona' : 'personas'}`)}">
      <rect x="${paso * i}" y="0" width="${paso}" height="${H - abajo}" fill="transparent"/>
      ${d ? `<path d="${d}" class="col-barra"/>` : ''}
      ${i % cada === 0 ? `<text x="${cx}" y="${H - 6}" class="eje" text-anchor="middle">${esc(x.corto)}</text>` : ''}
      ${i === iMax && x.n ? `<text x="${cx}" y="${y(x.n) - 6}" class="valor-max" text-anchor="middle">${fmt(x.n)}</text>` : ''}
    </g>`;
  }).join('');
  return `<svg class="columnas" viewBox="0 0 ${W} ${H}" role="img"
      aria-label="Personas que empezaron, ${esc(serie[0]?.largo || '')} a ${esc(serie.at(-1)?.largo || '')}">
    <line x1="0" x2="${W}" y1="${H - abajo}" y2="${H - abajo}" class="base"/>
    ${barrasSvg}
  </svg>`;
}

/*  Mapa de calor dia x hora. Un solo tono, de claro a oscuro, en 5 pasos;
 *  2px de hueco entre celdas. Solo las horas en que alguna vez hubo gente,
 *  con un margen: el tótem de madrugada no le importa a nadie. */
const RAMPA = ['#efe9df', '#dccbb0', '#b99a72', '#86684a', '#4b3a2b'];
function calor(porHora) {
  const n = new Map(porHora.map(x => [`${x.dia}-${x.hora}`, x.n]));
  const horas = porHora.map(x => x.hora);
  const h0 = Math.max(0, Math.min(9, ...horas)), h1 = Math.min(23, Math.max(21, ...horas));
  const max = Math.max(1, ...porHora.map(x => x.n));
  const nivel = v => v ? Math.min(4, Math.ceil(4 * v / max)) : 0;
  let filas = '';
  for (let dia = 1; dia <= 7; dia++) {
    let celdas = '';
    for (let h = h0; h <= h1; h++) {
      const v = n.get(`${dia}-${h}`) || 0;
      celdas += `<span class="celda" style="background:${RAMPA[nivel(v)]}"
        data-tip="${esc(`${DIAS_LARGO[dia - 1]} ${horaTxt(h)}: ${fmt(v)} ${v === 1 ? 'persona' : 'personas'}`)}"></span>`;
    }
    filas += `<div class="calor-fila"><span class="calor-dia">${DIAS[dia - 1]}</span>${celdas}</div>`;
  }
  let ejes = '';
  for (let h = h0; h <= h1; h++) ejes += `<span>${(h - h0) % 3 === 0 ? esc(horaTxt(h)) : ''}</span>`;
  return `<div class="calor" style="--horas:${h1 - h0 + 1}">
    ${filas}
    <div class="calor-fila calor-eje"><span class="calor-dia"></span>${ejes}</div>
    <div class="calor-leyenda"><span>Menos</span>${RAMPA.map(c => `<i style="background:${c}"></i>`).join('')}<span>Más</span></div>
  </div>`;
}

/*  Con muchos dias, una columna por dia deja barras de un pixel: pasados
 *  dos meses se agrupa por semana, y pasado un año, por mes. */
function agrupar(serie) {
  if (serie.length <= 62) return serie;
  const porMes = serie.length > 400;
  const grupos = new Map();
  for (const x of serie) {
    const f = new Date(x.fecha);
    if (porMes) f.setDate(1);
    else f.setDate(f.getDate() - (f.getDay() + 6) % 7);   // el lunes de esa semana
    const k = clave(f);
    if (!grupos.has(k)) {
      grupos.set(k, {
        corto: porMes ? f.toLocaleDateString('es', { month: 'short', year: '2-digit' }).replace('.', '')
                      : f.toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', ''),
        largo: porMes ? f.toLocaleDateString('es', { month: 'long', year: 'numeric' })
                      : `semana del ${f.toLocaleDateString('es', { day: 'numeric', month: 'long' })}`,
        n: 0
      });
    }
    grupos.get(k).n += x.n;
  }
  return [...grupos.values()];
}

function cuando(d, desde) {
  let serie;
  if (rango === 'hoy') {
    const hoy = (new Date().getDay() + 6) % 7 + 1;   // 1 = lunes, como isodow
    const n = new Map((d.por_hora || []).filter(x => x.dia === hoy).map(x => [x.hora, x.n]));
    serie = Array.from({ length: 24 }, (_, h) => ({ corto: horaTxt(h), largo: horaTxt(h), n: n.get(h) || 0 }))
      .filter((x, h) => h >= 8 && h <= 22 || x.n);
  } else {
    const n = new Map((d.por_dia || []).map(x => [x.dia, x.n]));
    const ini = new Date(desde); ini.setHours(0, 0, 0, 0);
    serie = [];
    for (const f = ini; f <= new Date(); f.setDate(f.getDate() + 1)) {
      serie.push({
        fecha: new Date(f),
        corto: f.toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', ''),
        largo: f.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }),
        n: n.get(clave(f)) || 0
      });
    }
    serie = agrupar(serie);
  }
  // en la tabla, lo mas reciente primero: es lo que se viene a mirar
  const filasTabla = rango === 'hoy' ? serie : [...serie].reverse();
  const infoDias = paginar(filasTabla, paginas.dias, POR.dias);
  const tabla = `<details class="tabla"${paginas.dias ? ' open' : ''}><summary>Ver en números</summary>
    <table><thead><tr><th>${rango === 'hoy' ? 'Hora' : serie[0]?.largo?.startsWith('semana') ? 'Semana' : 'Día'}</th><th>Personas</th></tr></thead>
    <tbody>${infoDias.items.map(x => `<tr><td>${esc(x.largo)}</td><td>${fmt(x.n)}</td></tr>`).join('')}</tbody></table>
    ${controlesPagina('dias', infoDias)}</details>`;
  return bloque('Cuándo viene la gente',
      rango === 'hoy' ? 'Personas que empezaron el Match hoy, hora por hora (hora de la tienda).'
                      : 'Personas que empezaron el Match cada día, y abajo a qué hora suelen venir (hora de la tienda).',
      `${columnas(serie)}${tabla}
       ${rango === 'hoy' ? '' : `<h3>Por día de la semana y hora</h3>
       <p class="ayuda">Cada cuadro es una hora de un día; más oscuro, más gente.</p>${calor(d.por_hora || [])}`}`);
}

const vitrinaTxt = v => /^\s*(\d+|[a-z])\s*$/i.test(v) ? `Vitrina ${v.trim()}` : v;

function queSale(d) {
  /*  `perfumes` trae TODOS los que salieron, ordenados (supabase/18); con el
   *  SQL de antes (17) solo los diez primeros y aparte `skus`. Sirve igual. */
  const todos = d.skus || d.perfumes || [];
  const total = todos.reduce((t, x) => t + x.n, 0);
  if (!total) return '';
  const perfumes = d.perfumes || [];
  const max = Math.max(1, ...perfumes.map(x => x.n));
  const infoP = paginar(perfumes, paginas.perfumes, POR.perfumes);
  const lista = infoP.items.map((x, i) => {
    const p = catalogo.get(x.sku) || {};
    const v = vitrinaDelProducto(p);
    const foto = p.image ? `<img src="${esc(recurso(p.image))}" alt="" loading="lazy">` : '';
    return `<li data-tip="${esc(`${x.nombre}: le salió a ${fmt(x.n)} ${x.n === 1 ? 'persona' : 'personas'}`)}">
      <span class="puesto">${infoP.desde + i}</span>
      <span class="foto">${foto}</span>
      <span class="txt"><b>${esc(x.nombre || x.sku)}</b>
        <small>${esc(x.marca || '')}${v ? ` · ${esc(vitrinaTxt(v))}` : ''}${p.available === false ? ' · <em>Agotado</em>' : ''}</small></span>
      <span class="fila-pista"><span class="fila-barra" style="width:${100 * x.n / max}%"></span></span>
      <span class="fila-n">${fmt(x.n)}</span>
    </li>`;
  }).join('');
  // vitrinas y agotados, con todos los que salieron
  const porVitrina = new Map();
  let agotados = 0;
  for (const x of todos) {
    const p = catalogo.get(x.sku) || { sku: x.sku };
    const v = vitrinaDelProducto(p) || 'Sin vitrina';
    porVitrina.set(v, (porVitrina.get(v) || 0) + x.n);
    if (p.available === false) agotados += x.n;
  }
  const vitrinas = [...porVitrina].sort((a, b) => b[1] - a[1])
    .map(([v, n]) => ({ etq: v === 'Sin vitrina' ? v : vitrinaTxt(v), n }));
  return bloque('Qué les sale',
      'Los perfumes que más recomienda el tótem y en qué vitrina están. Las vitrinas son de demostración por ahora.',
      `<div class="dos">
        <div><h3>Los más recomendados</h3><ol class="perfumes">${lista}</ol>${controlesPagina('perfumes', infoP)}</div>
        <div><h3>Por vitrina</h3>${barras(vitrinas, total, { lista: 'vitrinas' })}
          <p class="nota"><b>${pct(agotados, total)}%</b> de las veces el perfume que salió estaba agotado.</p></div>
      </div>`);
}

function porTotem(d) {
  if ((d.totems || []).length < 2) return '';
  const info = paginar(d.totems, paginas.totems, POR.totems);
  return bloque('Por tótem', 'Cuánta gente empezó y terminó en cada tótem.',
    `<table class="tabla-totems"><thead><tr><th>Tótem</th><th>Empezaron</th><th>Terminaron</th><th></th></tr></thead>
     <tbody>${info.items.map(x => `<tr><td>${esc(x.totem)}</td><td>${fmt(x.empezaron)}</td><td>${fmt(x.terminaron)}</td>
       <td>${pct(x.terminaron, x.empezaron)}%</td></tr>`).join('')}</tbody></table>${controlesPagina('totems', info)}`);
}

function pintar(d, desde) {
  if (!d.empezaron) {
    $('cuerpo').innerHTML = `<div class="vacio"><p>Todavía no hay nadie que haya hecho el Match en un tótem en estas fechas.</p></div>`;
    return;
  }
  $('cuerpo').innerHTML = resumen(d) + embudo(d) + cuando(d, desde) + queSale(d) + porTotem(d);
}

function selector() {
  const sel = $('totemSel');
  sel.hidden = totemsVistos.length < 2;
  sel.innerHTML = `<option value="">Todos los tótems</option>`
    + totemsVistos.map(x => `<option value="${esc(x)}"${x === totem ? ' selected' : ''}>${esc(x)}</option>`).join('');
}

function botones() {
  for (const b of document.querySelectorAll('#rango [data-rango]')) {
    b.setAttribute('aria-pressed', String(b.dataset.rango === rango));
  }
}

/* ------------------------------------------------------------- tooltip */

/*  Un solo globo para toda la pagina: lo que tenga data-tip lo enseña al
 *  pasar por encima (o al tocarlo, en el celular). */
function globo() {
  const tip = $('tip');
  const mover = e => {
    const n = e.target.closest && e.target.closest('[data-tip]');
    if (!n) { tip.hidden = true; return; }
    tip.textContent = n.dataset.tip;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    const x = Math.min(innerWidth - r.width - 8, Math.max(8, e.clientX - r.width / 2));
    const y = e.clientY - r.height - 12 < 8 ? e.clientY + 18 : e.clientY - r.height - 12;
    tip.style.transform = `translate(${x}px, ${y}px)`;
  };
  $('cuerpo').addEventListener('pointermove', mover);
  $('cuerpo').addEventListener('pointerdown', mover);
  $('cuerpo').addEventListener('pointerleave', () => { tip.hidden = true; });
}

/* --------------------------------------------------------------- arranque */

async function aNumeros() {
  $('gate').hidden = true;
  $('num').hidden = false;
  botones();
  await cargarCatalogo();
  await cargar();
}

function enlazar() {
  if (SHOPIFY) $('aVivo').href = '/pages/admin';
  $('gateForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('gateBtn');
    btn.disabled = true;
    $('gateErr').hidden = true;
    try {
      await entrar($('pass').value);
      await aNumeros();
    } catch (err) {
      $('gateErr').textContent = /invalid/i.test(err.message) ? 'Contraseña incorrecta.' : 'No se pudo entrar: ' + err.message;
      $('gateErr').hidden = false;
    } finally { btn.disabled = false; }
  });
  $('outBtn').addEventListener('click', salir);
  $('rango').addEventListener('click', e => {
    const b = e.target.closest('[data-rango]');
    if (!b || b.dataset.rango === rango) return;
    rango = b.dataset.rango;
    try { localStorage.setItem('cm_totems_rango', rango); } catch { /* nada */ }
    botones();
    cargar();
  });
  $('totemSel').addEventListener('change', e => { totem = e.target.value; cargar(); });
  $('cuerpo').addEventListener('click', e => {
    const b = e.target.closest('[data-pag-lista]');
    if (!b || b.disabled || !ultimo) return;
    paginas[b.dataset.pagLista] = Number(b.dataset.pag);
    // repintar mueve la pagina: se vuelve a dejar el control donde estaba
    const antes = b.getBoundingClientRect().top;
    pintar(ultimo.data, ultimo.desde);
    const otro = $('cuerpo').querySelector(`[data-pag-lista="${b.dataset.pagLista}"]`);
    if (otro) scrollBy(0, otro.getBoundingClientRect().top - antes);
  });
  globo();
  // las columnas se dibujan a su ancho: al girar o estirar la ventana, otra vez
  let espera = null;
  addEventListener('resize', () => {
    clearTimeout(espera);
    espera = setTimeout(() => { if (ultimo && !$('num').hidden) pintar(ultimo.data, ultimo.desde); }, 200);
  });
}

async function boot() {
  enlazar();
  const { data } = await sb.auth.getSession();
  if (data.session && data.session.user?.email === TOT_EMAIL) {
    try { await aNumeros(); } catch { await salir(); }
  }
}

boot();
