/**
 * Caché Match — la telemetria de los tótems: la seccion «Tótems» de la
 * Telemetria (admin.html, admin.js).
 *
 * A proposito con pocos numeros: cuanta gente y cuando, hasta donde llega,
 * que le sale y si se lleva el mapa y toca comprar. Cada bloque dice en una
 * frase que significa. Lo pidio asi el equipo: la de antes tenia once
 * secciones y costaba entenderla.
 *
 * Hasta nov. 2026 era una pagina aparte (totems.html, con su login), a la que
 * solo se llegaba desde el admin en vivo. El admin en vivo se fue al Cache Hub
 * y esto se quedo aqui: misma sesion y mismo rango de fechas que el resto de
 * la Telemetria.
 *
 * Los numeros los calcula Supabase en una sola llamada, cm_totem_datos()
 * (supabase/17_telemetria_totems.sql y 18), que solo contesta al admin.
 *
 * Todo vive dentro de crearTotems(): en la tienda este archivo va en un mismo
 * bloque con admin.js (build-shopify.py), y los nombres de aqui (cargar,
 * pintar, barras...) chocarian con los de alla.
 */
import { PREGUNTAS_ES } from './questions.js';
import { recurso } from './recursos.js';
import { vitrinaDelProducto } from './vitrinas.js';
import { paginar, controlesPagina } from './paginar.js';

/*  Desde cuando hay tótems: sin rango («Todo»), se empieza aqui. */
export const TOT_INICIO = new Date('2026-10-26T00:00:00');

/**
 * Monta la seccion. `rpc(funcion, argumentos)` llama a una funcion de
 * Supabase con la sesion de la Telemetria. Devuelve:
 *   fechas(desde, hasta)  el rango de la Telemetria (milisegundos o null);
 *                         si la seccion se ve, vuelve a pedir los numeros
 *   ver()                 la seccion se acaba de abrir: pide si hace falta
 *   recargar()            el boton «Actualizar»
 */
export function crearTotems(rpc) {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = n => Number(n || 0).toLocaleString('es');
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

  let rango = { desde: null, hasta: null };
  let visible = false;
  let vigente = false;       // lo pintado corresponde al rango y al tótem de ahora
  let totem = '';            // '' = todos
  let totemsVistos = [];     // los que salieron sin filtrar, para el selector
  let catalogo = null;       // sku -> producto (foto, vitrina, agotado)
  let pedido = 0;            // para descartar respuestas que llegan tarde
  let ultimo = null;         // lo ultimo pintado, para repintar al girar la pantalla
  /*  En que pagina va cada lista. Todas crecen solas (perfumes que salieron,
   *  vitrinas, tótems, dias), asi que ninguna se pinta entera. Vuelven a la
   *  primera con cada cambio de fechas o de tótem. */
  let paginas = {};
  const POR = { perfumes: 10, vitrinas: 8, totems: 10, dias: 10 };

  /* ---------------------------------------------------------------- datos */

  async function cargarCatalogo() {
    if (catalogo) return;
    try {
      const d = await (await fetch(recurso('data/catalog.json'))).json();
      catalogo = new Map(d.products.map(p => [p.sku, p]));
    } catch { catalogo = new Map(); /* sin fotos ni vitrinas se sigue igual */ }
  }

  /*  El rango de la Telemetria: «hasta» ya es el final de ese dia. Sin
   *  «desde», desde que hay tótems; sin «hasta», hasta ahora. Un solo dia se
   *  enseña hora por hora. */
  function fechas() {
    const desde = rango.desde ? new Date(rango.desde) : new Date(TOT_INICIO);
    const hasta = rango.hasta ? new Date(Math.min(rango.hasta, Date.now() + 60 * 1000)) : new Date(Date.now() + 60 * 1000);
    const unDia = !!rango.desde && clave(desde) === clave(rango.hasta ? new Date(rango.hasta) : new Date());
    return { desde, hasta, unDia };
  }

  async function cargar() {
    const yo = ++pedido;
    vigente = true;
    const f = fechas();
    $('totCarga').textContent = 'Cargando…';
    $('totCuerpo').classList.add('esperando');
    let data;
    try {
      await cargarCatalogo();
      data = await rpc('cm_totem_datos', {
        p_desde: f.desde.toISOString(), p_hasta: f.hasta.toISOString(), p_totem: totem || null
      });
    } catch (e) {
      if (yo !== pedido) return;
      vigente = false;
      $('totCuerpo').classList.remove('esperando');
      $('totCarga').textContent = /cm_totem_datos/.test(e.message)
        ? 'Falta correr supabase/17_telemetria_totems.sql en Supabase.'
        : 'No se pudieron traer los números: ' + e.message;
      return;
    }
    if (yo !== pedido) return;
    $('totCuerpo').classList.remove('esperando');
    $('totCarga').textContent = '';
    if (!totem) totemsVistos = (data.totems || []).map(x => x.totem);
    selector();
    paginas = {};
    ultimo = { data, ...f };
    pintar();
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

  /*  El resumen: cinco tarjetas iguales, una por paso del tótem a la compra,
   *  cada una con lo que representa respecto del paso de antes. La primera
   *  (cuanta gente empezo) va en negro: es el numero de la pagina. La de las
   *  estrellas se quito a pedido (oct. 2026): no es un paso del embudo. */
  function resumen(d) {
    const tarjetas = [
      ['Empezaron el Match', d.empezaron, 'Pusieron su nombre en un tótem'],
      ['Terminaron', d.terminaron, `${pct(d.terminaron, d.empezaron)}% de los que empezaron`],
      ['Abrieron el mapa', d.abrieron_mapa, `${pct(d.abrieron_mapa, d.terminaron)}% de los que terminaron`],
      ['Se llevaron el mapa', d.escanearon, `${pct(d.escanearon, d.abrieron_mapa)}% de los que lo abrieron`],
      ['Tocaron comprar', d.compraron, `${pct(d.compraron, d.escanearon)}% de los que se lo llevaron`]
    ];
    return `<section class="resumen">${tarjetas.map(([etq, n, sub], i) => `
      <div class="tile${i === 0 ? ' principal' : ''}">
        <p class="etq">${esc(etq)}</p>
        <p class="valor">${fmt(n)}</p>
        <p class="sub">${esc(sub)}</p>
      </div>`).join('')}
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
    const pregs = PREGUNTAS_ES.map((q, i) => ({ etq: `${i + 1}. ${q.eyebrow}`, n: vistas.get(i + 1) || 0 }));
    let peor = -1, caida = 0;
    pregs.forEach((p, i) => {
      const antes = i ? pregs[i - 1].n : d.empezaron;
      if (antes - p.n > caida) { caida = antes - p.n; peor = i; }
    });
    const nota = peor >= 0 && caida > 0
      ? `<p class="nota">Donde más se van: <b>antes de «${esc(PREGUNTAS_ES[peor].eyebrow)}»</b> (${fmt(caida)} ${caida === 1 ? 'persona' : 'personas'}).</p>` : '';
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
    const W = Math.round(Math.min(900, Math.max(280, ($('totCuerpo').clientWidth || 720) - 48)));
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

  function cuando(d, { desde, hasta, unDia }) {
    let serie;
    if (unDia) {
      const elDia = (desde.getDay() + 6) % 7 + 1;   // 1 = lunes, como isodow
      const n = new Map((d.por_hora || []).filter(x => x.dia === elDia).map(x => [x.hora, x.n]));
      serie = Array.from({ length: 24 }, (_, h) => ({ corto: horaTxt(h), largo: horaTxt(h), n: n.get(h) || 0 }))
        .filter((x, h) => h >= 8 && h <= 22 || x.n);
    } else {
      const n = new Map((d.por_dia || []).map(x => [x.dia, x.n]));
      const ini = new Date(desde); ini.setHours(0, 0, 0, 0);
      serie = [];
      for (const f = ini; f <= hasta; f.setDate(f.getDate() + 1)) {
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
    const filasTabla = unDia ? serie : [...serie].reverse();
    const infoDias = paginar(filasTabla, paginas.dias, POR.dias);
    const tabla = `<details class="tabla"${paginas.dias ? ' open' : ''}><summary>Ver en números</summary>
      <table><thead><tr><th>${unDia ? 'Hora' : serie[0]?.largo?.startsWith('semana') ? 'Semana' : 'Día'}</th><th>Personas</th></tr></thead>
      <tbody>${infoDias.items.map(x => `<tr><td>${esc(x.largo)}</td><td>${fmt(x.n)}</td></tr>`).join('')}</tbody></table>
      ${controlesPagina('dias', infoDias)}</details>`;
    return bloque('Cuándo viene la gente',
        unDia ? 'Personas que empezaron el Match ese día, hora por hora (hora de la tienda).'
                        : 'Personas que empezaron el Match cada día, y abajo a qué hora suelen venir (hora de la tienda).',
        `${columnas(serie)}${tabla}
         ${unDia ? '' : `<h3>Por día de la semana y hora</h3>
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
      const p = catalogo?.get(x.sku) || {};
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
      const p = catalogo?.get(x.sku) || { sku: x.sku };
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

  function pintar() {
    const d = ultimo.data;
    if (!d.empezaron) {
      $('totCuerpo').innerHTML = `<div class="vacio"><p>Todavía no hay nadie que haya hecho el Match en un tótem en estas fechas.</p></div>`;
      return;
    }
    $('totCuerpo').innerHTML = resumen(d) + embudo(d) + cuando(d, ultimo) + queSale(d) + porTotem(d);
  }

  function selector() {
    const sel = $('totemSel');
    sel.hidden = totemsVistos.length < 2;
    sel.innerHTML = `<option value="">Todos los tótems</option>`
      + totemsVistos.map(x => `<option value="${esc(x)}"${x === totem ? ' selected' : ''}>${esc(x)}</option>`).join('');
  }

  /* ------------------------------------------------------------- globo */

  /*  Un solo globo para toda la seccion: lo que tenga data-tip lo enseña al
   *  pasar por encima (o al tocarlo, en el celular). */
  const tip = $('totTip');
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
  $('totCuerpo').addEventListener('pointermove', mover);
  $('totCuerpo').addEventListener('pointerdown', mover);
  $('totCuerpo').addEventListener('pointerleave', () => { tip.hidden = true; });

  /* ----------------------------------------------------------- eventos */

  $('totemSel').addEventListener('change', e => { totem = e.target.value; cargar(); });
  $('totCuerpo').addEventListener('click', e => {
    const b = e.target.closest('[data-pag-lista]');
    if (!b || b.disabled || !ultimo) return;
    paginas[b.dataset.pagLista] = Number(b.dataset.pag);
    // repintar mueve la pagina: se vuelve a dejar el control donde estaba
    const antes = b.getBoundingClientRect().top;
    pintar();
    const otro = $('totCuerpo').querySelector(`[data-pag-lista="${b.dataset.pagLista}"]`);
    if (otro) scrollBy(0, otro.getBoundingClientRect().top - antes);
  });
  // las columnas se dibujan a su ancho: al girar o estirar la ventana, otra vez
  let espera = null;
  addEventListener('resize', () => {
    clearTimeout(espera);
    espera = setTimeout(() => { if (ultimo && visible) pintar(); }, 200);
  });

  /*  Solo se pide a Supabase lo que se ve: con la seccion cerrada, un cambio
   *  de fechas deja los numeros viejos y se piden al abrirla. */
  return {
    fechas(desde, hasta) {
      if (desde === rango.desde && hasta === rango.hasta) return;
      rango = { desde, hasta };
      vigente = false;
      if (visible) cargar();
    },
    ver(si = true) {
      visible = si;
      if (si && !vigente) cargar();
      else if (si && ultimo) pintar();   // el ancho de las columnas
    },
    recargar() {
      vigente = false;
      if (visible) cargar();
    }
  };
}
