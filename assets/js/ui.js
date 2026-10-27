/**
 * Caché Match — capa de presentacion.
 * Estado del flujo, render, transiciones y URLs compartibles.
 */

import { QUESTIONS, LABELS, DIMENSION_LABELS } from './questions.js';
import * as engine from './engine.js';
import { cleanName, money, initials, sigPair } from './format.js';
import { capturar } from './captura.js';
import { trackEvent, trackMatch, trackNewSession, trackSetTester,
         trackVote, trackComment, trackId, trackSid } from './track.js';
import { colorDeNota, imagenDeNota, imagenDeAcorde, etiquetaDeNota } from './notas.js';
import { palabra } from './vocabulario.js';
import { IDIOMA, t, unir, numero, cambiarIdioma } from './idioma.js';
import { SHOPIFY, recurso, raiz, inicioDelMatch, tapaArriba, medirAlto } from './recursos.js';
import { sincronizarConTienda } from './tienda.js';
import { vitrinaDelProducto } from './vitrinas.js';
import { hayMapa, mapaPanel } from './mapa.js';
import { crearLlevar, enlaceLlevar, qrSvg, LLEVAR_MIN } from './llevar.js';

/*  En un tótem de la tienda (/pages/totem, la seccion cache-match-totem).
 *  Tres cosas cambian, y solo ahi:
 *    - el boton de la ficha dice "Pidelo adentro" y no abre nada: abrir la
 *      ficha sacaria a la persona del tótem y lo dejaria en otra pagina para
 *      la siguiente; adentro ya saben cual es el suyo (admin en vivo);
 *    - ningun enlace saca del Match, por lo mismo; y compartir no se ofrece,
 *      que desde un aparato de la tienda no tiene a donde ir;
 *    - si nadie toca nada en TOTEM_QUIETO_MS, vuelve solo a la portada con
 *      todo limpio para el siguiente. */
const TOTEM = !!(SHOPIFY && SHOPIFY.totem);
const TOTEM_QUIETO_MS = 90 * 1000;

/**
 * Como se escribe una nota o un acorde en la lengua que se esta pintando.
 *
 * `etiquetaDeNota` le pone la tilde que el catalogo no trae y `palabra` lo
 * traduce si toca. El dato de origen NO cambia: sigue en español porque es
 * la clave del color y de la ilustracion. Aqui solo se decide como se lee.
 *
 * `esAcorde` importa: siete palabras —cereza, rosa, coco, vainilla, cacao,
 * almendra, cafe— son nota y acorde a la vez y no significan lo mismo.
 */
const leible = (x, esAcorde = false) => palabra(etiquetaDeNota(x), IDIOMA, esAcorde);

/* ------------------------------------------------------------- paleta ---- */

function sigGradient(p) {
  const [a, b] = sigPair(p);
  return `linear-gradient(135deg, ${a}, ${b})`;
}

/* -------------------------------------------------------------- estado ---- */

/*  El numero de preguntas, escrito. Vive en el diccionario porque en ingles
 *  no es solo otra palabra: va en mayuscula dentro del titular ("Eight
 *  questions") y en minuscula en el parrafo, y `numero()` resuelve las dos. */

const state = {
  step: 0,          // 0 = portada, 1..N = preguntas, N+1 = resultado
  answers: {},
  shown: [],        // el top tal como esta en pantalla ahora mismo
  editing: false    // se entro desde el resultado a corregir UNA respuesta
};

const el = {};

/* Telemetria: cuando arranco el test (para medir cuanto tarda en contestarlo)
   y cuantos resultados lleva vistos esta pasada. */
let quizT0 = null;
let intento = 0;
let matchClientId = null;   // ata el resultado en pantalla con su voto
let resultadoT0 = null;     // cuando se pinto, para medir lo que tarda el voto

function cache() {
  ['bloom', 'topbar', 'backBtn', 'skipBtn', 'trackFill',
   'track', 'heroView', 'quizView', 'resultView',
   'qCol', 'eyebrow', 'qtitle', 'helper', 'pills', 'confirmBtn', 'profile',
   'resultBody', 'startBtn', 'langBtn'].forEach(id => { el[id] = document.getElementById(id); });
}

/* ------------------------------------------------------------- utilidad --- */

const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/*  Agotado = la tienda dice que no lo tiene ahora mismo. Compite igual en el
 *  match (decision de negocio, oct. 2026), asi que se avisa donde se nombra
 *  el perfume y el boton deja de prometer la compra. `available` lo pone
 *  build-catalog.py desde Shopify; sin el campo se da por disponible. */
const agotado = p => p?.available === false;
const marcaAgotado = p => agotado(p) ? ` <span class="agotado">${esc(t('agotado'))}</span>` : '';

/*  En que vitrina de la tienda esta (vitrinas.js), solo en el tótem:
 *  es lo que la persona va a buscar al entrar. En la web no dice nada a quien
 *  compra en linea. Un numero o una letra sola lleva «Vitrina» delante; un
 *  texto ("Vitrina árabe") se enseña tal cual. */
const textoVitrina = v => /^\s*(\d+|[a-z])\s*$/i.test(v) ? t('vitrina', { v: v.trim() }) : v;
const marcaVitrina = p => TOTEM && vitrinaDelProducto(p)
  ? ` <span class="vitrina">${esc(textoVitrina(vitrinaDelProducto(p)))}</span>` : '';
/*  La del perfume principal, si hay plano de esa vitrina (mapa.js), es un
 *  boton que lo abre. La de las alternativas no: van dentro de su propio
 *  boton, y al subir una a principal ya trae el suyo. */
/*  La cuenta de Instagram de la tienda (la del footer del theme). */
const IG_TIENDA = 'https://www.instagram.com/cacheperfumes';

const ICO_PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
  + 'stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/>'
  + '<circle cx="12" cy="9.5" r="2.5"/></svg>';
/*  En el tótem no hay ficha a la que mandar: «Consíguelo en la tienda» abre
 *  el plano con su vitrina y el recordatorio de que puede hablar con un
 *  asesor. Sin plano de esa vitrina se queda en un rotulo, como antes. */
function botonTienda(p) {
  const v = vitrinaDelProducto(p);
  const texto = esc(t(agotado(p) ? 'preguntaloTienda' : 'consigueloTienda'));
  if (!hayMapa(v)) return `<p class="accion accion-fuerte totem-pidelo">${texto}</p>`;
  return `<button type="button" class="accion accion-fuerte totem-tienda" data-act="mapa"
            data-vitrina="${esc(v)}" data-perfume="${esc(cleanName(p))}"${agotado(p) ? ' data-agotado="1"' : ''}
            >${ICO_PIN}${texto}</button>`;
}

function botonVitrina(p) {
  const v = TOTEM ? vitrinaDelProducto(p) : '';
  if (!hayMapa(v)) return marcaVitrina(p);
  return ` <button type="button" class="vitrina vitrina-mapa" data-act="mapa" data-vitrina="${esc(v)}"
             data-perfume="${esc(cleanName(p))}"${agotado(p) ? ' data-agotado="1"' : ''} aria-label="${esc(t('mapaVer'))}: ${esc(textoVitrina(v))}"
             >${esc(textoVitrina(v))}${ICO_PIN}</button>`;
}


/* ------------------------------------------------------------ movimiento --- */

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const OUT_MS = 190;   // debe coincidir con colOut en app.css

/**
 * Candado de transicion.
 *
 * Sin el, un clic durante la animacion encolaba otro avance y las
 * transiciones se solapaban: la fase se quedaba en 'out-...' para siempre y
 * esa animacion acaba en opacity 0 con fill-mode both, asi que la columna
 * entera se volvia invisible. Tambien hacia que se saltaran preguntas.
 * Reportado en pruebas con personas: "despues de varios se quedan pegado
 * 2-3 opciones".
 */
let busy = false;

/** ¿Se puede aceptar una interaccion ahora mismo? */
function ready() {
  return !busy;
}

/**
 * Cambia de pantalla con direccion: hacia adelante el contenido sale por
 * arriba y el nuevo entra desde abajo; al volver, al contrario.
 */
function transition(dir, render) {
  if (REDUCED) { render(); return; }
  busy = true;
  el.qCol.dataset.phase = 'out-' + dir;
  setTimeout(() => {
    try {
      render();
      el.qCol.dataset.phase = 'in-' + dir;
    } finally {
      busy = false;   // se libera aunque el render falle
    }
  }, OUT_MS);
}

/** Igual que transition() pero sin salida: se usa al entrar desde la portada. */
function enter(dir, render) {
  render();
  if (REDUCED) return;
  el.qCol.dataset.phase = '';
  void el.qCol.offsetWidth;
  el.qCol.dataset.phase = 'in-' + dir;
  busy = false;
}

/**
 * Cuenta el porcentaje de afinidad en lugar de aparecer de golpe.
 *
 * El tiempo se mide con Date.now() y no con el timestamp de
 * requestAnimationFrame: ese timestamp es el del inicio del frame, puede ser
 * anterior al momento de arranque (daba porcentajes negativos) y no avanza
 * bajo tiempo virtual, lo que dejaba el contador clavado en 0.
 */
function countUp(node, to) {
  if (REDUCED) { node.textContent = to + '%'; return; }
  const DUR = 900;
  const origin = Date.now();
  const step = () => {
    if (!node.isConnected) return;                 // la tarjeta ya se fue
    const t = Math.max(0, Math.min(1, (Date.now() - origin) / DUR));
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = Math.round(to * eased) + '%';
    if (t < 1) requestAnimationFrame(step);
  };
  step();

  // Red de seguridad: si los frames no llegan (pestaña en segundo plano,
  // rAF hambreado), el numero principal de la pantalla igual queda correcto.
  setTimeout(() => {
    if (node.isConnected) node.textContent = to + '%';
  }, DUR + 60);
}

function show(view) {
  el.heroView.hidden = view !== 'hero';
  el.quizView.hidden = view !== 'quiz';
  el.resultView.hidden = view !== 'result';
  // El resultado vive sobre blanco. Pintar solo su caja dejaba una franja
  // arena arriba, la de la barra de navegacion, que no esta en el diseño.
  //  En la tienda la clase va en la caja del Match: el `body` es de la tienda.
  raiz().classList.toggle('on-result', view === 'result');
}

/** Reinicia una animacion CSS forzando un reflow. */
function replay(node, cls) {
  if (!node) return;
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
}

/* -------------------------------------------------------------- perfil ---- */

function profileChips() {
  const out = [];
  for (const q of QUESTIONS) {
    const v = state.answers[q.key];
    if (!v) continue;
    if (Array.isArray(v)) {
      // "sin flores", "nada muy dulce": un chip por cada cosa que no soporta
      for (const x of v) out.push(LABELS[x] || x);
    } else {
      out.push(LABELS[v] || v);
    }
  }
  return out;
}

function renderProfile() {
  // Dedupe: `school` y `risk` comparten la etiqueta "viral" y salia repetida.
  const seen = new Set();
  const chips = profileChips().filter(c => !seen.has(c) && seen.add(c));
  el.profile.innerHTML = chips
    .map(c => `<span class="chip">${esc(c)}</span>`).join('');
}

/* ------------------------------------------------------------ preguntas --- */

/**
 * Abre la explicacion de una opcion. Solo una a la vez: dos globos abiertos
 * en una columna de pildoras empujan el layout y tapan lo de abajo.
 */
function toggleHint(badge) {
  const opt = badge.closest('.opt');
  const yaAbierto = badge.getAttribute('aria-expanded') === 'true';
  el.pills.querySelectorAll('.hint-bubble').forEach(n => n.remove());
  el.pills.querySelectorAll('.hint-badge[aria-expanded="true"]')
    .forEach(n => n.setAttribute('aria-expanded', 'false'));
  if (yaAbierto) return;
  const pill = opt.querySelector('.pill');
  trackEvent('hint_open', {
    step: state.step,
    question_key: pill?.dataset.key || null,
    option_value: pill?.dataset.value || null,
    option_label: pill?.textContent.trim() || null
  });
  const bubble = document.createElement('p');
  bubble.className = 'hint-bubble';
  bubble.setAttribute('role', 'note');
  bubble.textContent = badge.dataset.hint;
  opt.insertAdjacentElement('afterend', bubble);
  badge.setAttribute('aria-expanded', 'true');
}

/**
 * Por que esta opcion no se puede elegir ahora mismo, o '' si si se puede.
 *
 * No hay lista de casos prohibidos: se le pregunta al catalogo. Si con lo
 * que ya contesto no queda NI UN perfume capaz de cumplir esa opcion,
 * ofrecerla es pedirle que elija algo que no podemos servir — y peor, el
 * resultado le llegaria luego marcado como incumplido. Hoy solo salta en
 * "unisex + de diseñador" (los 21 unisex del inventario son arabes); si
 * entra inventario que lo tape, la opcion se enciende sola.
 */
function sinCatalogo(q, o) {
  if (!o.agotada) return '';
  if (engine.catalogoDe(q.key, o.value, state.answers) > 0) return '';
  return o.agotada.replace('{person}', LABELS[state.answers.person] || '')
                  .replace('{style}', LABELS[state.answers.style] || '');
}

/**
 * Borra las respuestas que dejaron de tener catalogo al cambiar otra.
 *
 * Hace falta porque se puede volver atras: alguien marca "de diseñador" y
 * luego retrocede y cambia el genero a unisex. Sin esto la respuesta
 * imposible se quedaba guardada, invisible, y el resultado le echaba en
 * cara un "pediste de diseñador" que ya no podia elegir.
 *
 * Devuelve las claves que se borraron, para poder contarlas.
 */
function limpiarSinCatalogo() {
  const fuera = [];
  for (const q of QUESTIONS) {
    const v = state.answers[q.key];
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      // en una multiple solo se quita lo que ya no cabe, no la respuesta entera
      const quedan = v.filter(x => { const o = q.options.find(y => y.value === x); return !(o && sinCatalogo(q, o)); });
      if (quedan.length < v.length) { state.answers[q.key] = quedan; fuera.push(q.key); }
      continue;
    }
    const o = q.options.find(x => x.value === v);
    if (o && sinCatalogo(q, o)) { delete state.answers[q.key]; fuera.push(q.key); }
  }
  return fuera;
}

function renderQuestion() {
  const q = QUESTIONS[state.step - 1];
  show('quiz');

  trackEvent('question_view', {
    step: state.step,
    question_key: q.key,
    payload: {
      titulo: q.title,
      opciones: q.options.map(o => o.value),
      multi: !!q.multi,
      editando: !!state.editing,
      ya_respondida: state.answers[q.key] ?? null
    }
  });

  // Si por lo que sea la fase quedo en salida, la columna estaria invisible.
  if (String(el.qCol.dataset.phase || '').startsWith('out-')) {
    el.qCol.dataset.phase = '';
  }

  el.track.hidden = false;
  el.trackFill.style.width = (state.step / QUESTIONS.length * 100).toFixed(1) + '%';
  el.backBtn.hidden = false;
  el.skipBtn.hidden = !q.skippable;

  el.eyebrow.textContent = q.eyebrow;
  el.qtitle.textContent = q.title;
  el.helper.textContent = q.helper;

  const current = state.answers[q.key];
  el.pills.className = 'pills' + (q.multi ? ' wrap' : '');
  // --i alimenta el retardo de la cascada; --n coloca el boton al final.
  el.pills.innerHTML = q.options.map((o, i) => {
    const on = q.multi
      ? Array.isArray(current) && current.includes(o.value)
      : current === o.value;
    const motivo = sinCatalogo(q, o);
    // El badge vive FUERA de la pildora, como hermano: la pildora se queda
    // limpia y el signo no compite con la etiqueta por la atencion.
    // Una opcion agotada no lleva badge: la explicacion ya esta debajo y
    // dos textos compitiendo por lo mismo se leen peor que uno.
    const hint = (o.hint && !motivo) ? `<button class="hint-badge" type="button"
              data-act="hint" data-hint="${esc(o.hint)}"
              aria-expanded="false"
              aria-label="${esc(t('queSignifica', { que: o.label }))}">?</button>` : '';
    return `<div class="opt${motivo ? ' is-agotada' : ''}" style="--i:${i}">
              <button class="pill" aria-pressed="${on}"
                ${motivo ? 'disabled aria-disabled="true"' : ''}
                data-key="${esc(q.key)}" data-value="${esc(o.value)}"
                data-multi="${q.multi ? '1' : '0'}">${esc(o.label)}</button>
              ${hint}
            </div>${motivo ? `<p class="agotada-nota">${esc(motivo)}</p>` : ''}`;
  }).join('');
  el.qCol.style.setProperty('--n', q.options.length);

  el.confirmBtn.hidden = !q.multi;
  if (q.multi) updateConfirmLabel();

  renderProfile();
  syncUrl();
}

let empujon;

/* Al pasar el mouse por el boton, la tarjeta se inclina: muestra lo que va a
   pasar en vez de contarlo. El boton esta DESPUES de la tarjeta en el DOM, y
   CSS no sabe seleccionar hacia atras, asi que la clase la pone JS. */
document.addEventListener('mouseover', e => {
  const b = e.target.closest && e.target.closest('[data-act="flip"]');
  if (!b) return;
  const card = document.querySelector('.flip');
  if (!card || card.classList.contains('is-flipped')) return;
  // El hover manda sobre el empujon: si siguiera la animacion automatica,
  // pelearia con la inclinacion del raton por la misma propiedad.
  card.classList.remove('is-nudging');
  b.classList.remove('nudge');
  clearTimeout(empujon);
  card.classList.add('is-peek');
});
document.addEventListener('mouseout', e => {
  const b = e.target.closest && e.target.closest('[data-act="flip"]');
  if (!b) return;
  const card = document.querySelector('.flip');
  if (card) card.classList.remove('is-peek');
});

let reajuste;
window.addEventListener('resize', () => {
  clearTimeout(reajuste);
  reajuste = setTimeout(ajustarTitular, 120);
});

function updateConfirmLabel() {
  const q = QUESTIONS[state.step - 1];
  const picked = state.answers[q.key];
  const n = Array.isArray(picked) ? picked.length : 0;
  el.confirmBtn.textContent = n ? `${t('verMiMatch')} (${n})` : t('verMiMatch');
}

function pick(key, value, multi) {
  if (!ready()) return;          // clic durante la animacion: se ignora

  /* La posicion del boton y la respuesta anterior se leen ANTES de tocar el
     estado: con ellas se sabe si la gente elige lo primero que ve y cuantas
     veces cambia de idea, que es la mitad de lo que se quiere medir. */
  const preguntaActual = QUESTIONS[state.step - 1];
  const opcion = preguntaActual?.options.find(o => o.value === value);
  const anterior = state.answers[key];

  if (multi) {
    const cur = Array.isArray(state.answers[key]) ? state.answers[key] : [];
    const on = !cur.includes(value);
    state.answers[key] = on ? [...cur, value] : cur.filter(v => v !== value);

    // Se actualiza solo la pildora tocada. Volver a renderizar la pregunta
    // relanzaba la cascada completa en cada toque y se veia nervioso.
    const btn = el.pills.querySelector(`.pill[data-value="${CSS.escape(value)}"]`);
    if (btn) {
      btn.setAttribute('aria-pressed', String(on));
      if (on) replay(btn, 'is-chosen');
    }
    trackEvent('answer', {
      step: state.step,
      question_key: key,
      option_value: value,
      option_label: opcion?.label || null,
      payload: {
        multi: true,
        encendida: on,
        seleccion: state.answers[key],
        position: preguntaActual ? preguntaActual.options.findIndex(o => o.value === value) + 1 : null,
        total_opciones: preguntaActual?.options.length ?? null
      }
    });
    updateConfirmLabel();
    renderProfile();
    syncUrl();
    return;
  }

  state.answers[key] = value;

  /*  Cambiar esta respuesta puede dejar otra sin catalogo detras (pasa al
   *  volver atras y poner "unisex" con "de diseñador" ya marcado). Se borra
   *  y se anota: si esto se dispara mucho, es que el orden de las preguntas
   *  esta mal, no que el usuario se equivoque. */
  const borradas = limpiarSinCatalogo();
  if (borradas.length) trackEvent('respuesta_sin_catalogo', { payload: { borradas, por: key, valor: value } });

  trackEvent('answer', {
    step: state.step,
    question_key: key,
    option_value: value,
    option_label: opcion?.label || null,
    payload: {
      multi: false,
      changed: anterior !== undefined && anterior !== value,
      prev: anterior ?? null,
      editando: !!state.editing,
      position: preguntaActual ? preguntaActual.options.findIndex(o => o.value === value) + 1 : null,
      total_opciones: preguntaActual?.options.length ?? null,
      opciones: preguntaActual?.options.map(o => o.value) ?? null
    }
  });

  // La elegida da un golpe corto y las demas se apagan: el usuario ve su
  // decision registrada antes de que la pantalla cambie.
  el.pills.querySelectorAll('.pill').forEach(b => {
    const on = b.dataset.value === value;
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('is-dimmed', !on);
    if (on) replay(b, 'is-chosen');
  });

  busy = true;                   // ya no se aceptan mas clics hasta avanzar
  setTimeout(() => { busy = false; advance(); }, REDUCED ? 0 : 300);
}

function advance() {
  if (!ready()) return;

  if (state.editing) {
    // Corregir una respuesta no es empezar de cero: se vuelve al resultado
    // sin la transicion de pagina, y solo la tarjeta acusa el cambio.
    state.editing = false;
    state.step = 11;
    el.qCol.dataset.phase = '';
    renderResult(null, { swap: true, track: 'edit' });
    return;
  }

  if (state.step < QUESTIONS.length) {
    state.step++;
    transition('fwd', renderQuestion);
  } else if (tiendaPendiente) {
    busy = true;                 // nada de dobles toques mientras espera
    esperarTienda().then(() => { busy = false; transition('fwd', renderResult); });
  } else {
    transition('fwd', renderResult);
  }
}

function back() {
  if (state.step === 0) { renderHero(); return; }
  if (!ready()) return;
  trackEvent('back', {
    step: state.step,
    question_key: QUESTIONS[state.step - 1]?.key || null,
    payload: { editando: !!state.editing }
  });
  state.editing = false;

  if (state.step === 11) {
    state.step = QUESTIONS.length;
    transition('back', renderQuestion);
    return;
  }
  state.step--;
  if (state.step === 0) transition('back', renderHero);
  else transition('back', renderQuestion);
}

function skip() {
  if (!ready()) return;

  const q = QUESTIONS[state.step - 1];
  trackEvent('skip', { step: state.step, question_key: q.key });
  if (q.multi) state.answers[q.key] = [];
  advance();
}

/* ------------------------------------------------------------- portada ---- */

function renderHero() {
  show('hero');
  el.backBtn.hidden = true;
  el.skipBtn.hidden = true;
  el.track.hidden = true;              // al 0% se lee como glitch
  el.trackFill.style.width = '0%';
  syncUrl();
}

function start() {
  state.editing = false;
  enter('fwd', renderNombre);
}

/**
 * Paso 0: quien esta probando.
 *
 * Va antes de la primera pregunta y no despues, porque el nombre viaja en la
 * fila de cm_sessions y esa fila se escribe al abrir la sesion. Pedirlo al
 * final obligaria a actualizar la fila, y el esquema solo concede INSERT.
 *
 * Reutiliza el armazon de una pregunta (eyebrow, titulo, ayuda y la zona de
 * opciones) para que no se sienta un formulario pegado a un lado del test.
 */
function renderNombre() {
  state.step = 0;
  show('quiz');
  el.track.hidden = true;
  el.backBtn.hidden = false;
  el.skipBtn.hidden = true;
  if (String(el.qCol.dataset.phase || '').startsWith('out-')) el.qCol.dataset.phase = '';

  el.eyebrow.textContent = t('nombreEyebrow');
  el.qtitle.textContent = t('nombreTitulo');
  el.helper.textContent = t('nombreAyuda');
  el.confirmBtn.hidden = true;

  el.pills.className = 'pills';
  el.pills.innerHTML = `
    <form class="name-form" autocomplete="off">
      <input class="name-input" id="nombreInput" type="text" name="nombre"
             maxlength="40" placeholder="${esc(t('nombrePlaceholder'))}"
             aria-label="${esc(t('nombrePlaceholder'))}"
             autocapitalize="words" enterkeyhint="go">
      <button class="confirm" type="submit" disabled>${esc(t('continuar'))}</button>
    </form>`;

  const form = el.pills.querySelector('.name-form');
  const input = el.pills.querySelector('.name-input');
  const btn = el.pills.querySelector('button');

  input.addEventListener('input', () => { btn.disabled = !input.value.trim(); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const nombre = input.value.trim();
    if (!nombre) return;
    // El orden importa: primero el nombre, despues la sesion.
    trackSetTester(nombre);
    trackNewSession();
    // Pasada nueva, persona nueva: los votos del anterior no son suyos.
    votos.clear();
    guardarVotos();
    trackEvent('quiz_start', { payload: { tester: nombre } });
    quizT0 = Date.now();
    state.step = 1;
    enter('fwd', renderQuestion);
  });

  input.focus();
}

function reset() {
  /* Aqui empieza otra persona: se cierra la pasada y se abre otra, para que
     los que van pasando por el mismo equipo no se mezclen en una sola fila. */
  trackEvent('reset', { payload: { respuestas: { ...state.answers } } });
  // Se borra el nombre: el siguiente que pase tiene que poner el suyo. Antes
  // heredaba el del anterior y dos personas acababan bajo la misma etiqueta.
  trackSetTester(null);
  trackNewSession();
  quizT0 = null;
  intento = 0;
  matchClientId = null;
  comentado = false;      // otra persona, otro feedback: se le vuelve a pedir
  resultadoT0 = null;
  votoUltimo = null;
  votoPendiente = null;
  votos.clear();
  guardarVotos();
  state.answers = {};
  state.shown = [];
  state.editing = false;
  state.step = 0;
  // Los chips del perfil se pintan aparte del resto de la pantalla, asi que
  // vaciar `answers` no los borraba: el siguiente que entraba se encontraba
  // las respuestas del anterior colgando abajo.
  renderProfile();
  el.resultBody.innerHTML = '';
  renderHero();
}

/* ----------------------------------------------------------- resultado ---- */

/**
 * Las razones del match, dichas como las diria alguien detras del mostrador.
 *
 * `engine.reasons` devuelve frases sueltas y correctas, pero una lista de
 * vinetas se lee como una ficha tecnica. Aqui se encadenan en un parrafo y se
 * abre con el veredicto: primero si te sirve, despues por que.
 */
/**
 * La frase con la que se abre el resultado.
 *
 * Va por CUANTAS RESPUESTAS FALLA, no por el porcentaje. Iba por porcentaje
 * y la banda media (82-91%) fallaba exactamente una respuesta de media, pero
 * tres de sus cinco frases no lo reconocian: "Este es el que mejor te encaja
 * ahora mismo" encabezaba un resultado que se dejaba algo por el camino, y
 * justo debajo aparecia el aviso diciendo cual. Las dos frases se
 * contradecian a dos centimetros una de otra.
 *
 * Peor era la banda baja: cubria del 31% al 76%, o sea desde un perfume que
 * falla dos cosas hasta uno que falla cinco, con el mismo "este se acerca,
 * aunque no en todo".
 *
 * Ahora el reparto es 0 / 1 / 2 / 3 o mas, que es lo que el aviso de debajo
 * va a detallar. Cada frase prepara para lo que viene, en vez de desmentirlo.
 *
 * Y ninguna repite lo que dice el aviso. Aqui va el veredicto; abajo, que
 * falla; y debajo, por que. Tres capas, sin solaparse.
 */
const APERTURAS_ES = {
  // No falla nada. Se puede afirmar sin reservas, y es el unico caso.
  todo: [
    'Con lo que nos contaste, para nosotros no hay duda: es este.',
    'Este cumple punto por punto lo que nos pediste.',
    'Si tuviéramos que apostar por uno para ti, sería este.',
    'Lo que buscabas estaba claro, y este lo cumple entero.',
    'De todo lo que tenemos, este responde a todo lo que dijiste.'
  ],
  // Falla una. La frase lo anuncia y el aviso de debajo la nombra.
  casi: [
    'Este es el que más va contigo, con una salvedad.',
    'Es el que te daríamos si vinieras a preguntarnos, aunque se deja una cosa.',
    'Va contigo en todo menos en un detalle.',
    'De lo que hay en tienda este es el tuyo, con un pero.',
    'Este es el que elegiríamos para ti. No lo cumple todo, casi.'
  ],
  // Fallan dos. Ya no se puede decir "es el tuyo".
  cerca: [
    'No es exacto, pero es lo más cerca que llegamos con lo que hay.',
    'Acierta en lo importante y se queda corto en dos cosas.',
    'De todo el inventario este es el que más se aproxima, sin cumplirlo todo.',
    'Pediste varias cosas y este cubre la mayoría, no todas.'
  ],
  // Tres o mas. Aqui lo honesto es decir que no lo tenemos.
  lejos: [
    'Pediste algo bastante concreto y no lo tenemos. Esto es lo más parecido que hay.',
    'Con lo que buscas vamos justos. De todo el inventario, este es el que menos se aleja.',
    'Esto no es lo que pediste: es lo más cerca que podemos ponerte hoy.',
    'No tenemos lo tuyo ahora mismo. Te enseñamos lo que más se aproxima.'
  ]
};

/*  Las mismas cuatro bandas en inglés.
 *
 *  Lo que NO se traduce es el tono. Las de "lejos" admiten que no tenemos lo
 *  que pidió, y en inglés la tentación es suavizarlo con un "unfortunately"
 *  o un "we'd love to": eso convierte una frase honesta en una disculpa
 *  comercial. Dicen lo mismo, y se acaban donde se acaban.
 *
 *  Cada banda tiene el mismo número de frases que su pareja española por una
 *  razón concreta: la elección se hace con `hash(semilla) % pool.length`, así
 *  que un enlace compartido en español y abierto en inglés cae en la frase
 *  equivalente y no en otra cualquiera. */
const APERTURAS_EN = {
  todo: [
    'From what you told us, there is no doubt for us: this is the one.',
    'This one meets everything you asked for, point by point.',
    'If we had to bet on one for you, it would be this.',
    'What you were after was clear, and this one delivers all of it.',
    'Of everything we carry, this one answers everything you said.'
  ],
  casi: [
    'This is the one that suits you most, with one caveat.',
    'It is what we would hand you if you walked in and asked, though it misses one thing.',
    'It suits you on everything but one detail.',
    'Of what is in the shop this one is yours, with one but.',
    'This is the one we would pick for you. It does not meet everything, almost.'
  ],
  cerca: [
    'It is not exact, but it is the closest we get with what we have.',
    'It gets the important part right and falls short on two things.',
    'Of the whole inventory this is the nearest, without meeting all of it.',
    'You asked for several things and this covers most, not all.'
  ],
  lejos: [
    'You asked for something quite specific and we do not have it. This is the closest thing there is.',
    'What you are after is a stretch for us. Of the whole inventory, this is the one that strays least.',
    'This is not what you asked for: it is the closest we can put in front of you today.',
    'We do not have yours right now. Here is what comes nearest.'
  ]
};

const APERTURAS = IDIOMA === 'en' ? APERTURAS_EN : APERTURAS_ES;

/** De cuantos fallos sale cada apertura. */
const BANDA = n => n === 0 ? 'todo' : n === 1 ? 'casi' : n === 2 ? 'cerca' : 'lejos';


/** Entero estable a partir de un texto, para elegir sin azar. */
function hash(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

/**
 * Lo que el perfume NO cumple, dicho con la palabra que la persona eligio.
 *
 * Va en la cara de delante, debajo del consejo. Antes existia solo en el
 * reverso, detras del boton "¿Por que este?", asi que nadie lo veia: en las
 * pruebas alguien pidio fresco y limpio para el dia a dia, recibio un perfume
 * a pastel de cereza con un 84% y no habia nada en pantalla que se lo dijera.
 *
 * Se nombra la OPCION ("floral", "calor"), no la dimension ("familia",
 * "clima"): quien contesto se acuerda de lo que toco, no de como lo llamamos
 * nosotros por dentro.
 */
/** Version corta de una respuesta, para meterla en una frase. */
function dicho(k) {
  const v = state.answers[k];
  if (Array.isArray(v)) return unir(v.map(x => LABELS[x] || x));
  if (LABELS[v]) return LABELS[v];
  const q = QUESTIONS.find(x => x.key === k);
  const o = q && q.options.find(x => x.value === v);
  return (o ? o.label : k).toLowerCase();
}

/**
 * El motivo, en cristiano.
 *
 * Decir "pediste floral y este no lo es" deja al cliente pensando que el
 * motor se equivoco o que no le hicimos caso. Decirle que tenemos 21
 * florales pero que cruzados con la estela que pidio quedan dos, y que
 * ninguno cuadraba con lo demas, es otra conversacion: ya no es un fallo
 * nuestro, es el inventario, y ademas lo puede comprobar.
 *
 * Solo se explica UNA, la que mas pesa. Tres motivos encadenados no los lee
 * nadie y convierten el resultado en una lista de excusas.
 */
function motivoDe(key) {
  const por = engine.porQueNo(key, state.answers);
  if (!por) return '';

  /*  Una idea por frase, y con LAS PALABRAS QUE EL MARCO.
   *
   *  Decia: "De los perfumes para el dia a dia, los que ademas encajan con
   *  que se note mucho no cuadraban con el resto". Eso es una subordinada
   *  metida dentro de una partitiva: hay que sostener tres cosas en la
   *  cabeza para llegar al final. Quien hace un test de perfumes en el movil
   *  no esta para eso.
   *
   *  Lo que hay que transmitir es una sola cosa: las dos cosas que pediste
   *  no conviven en lo que tenemos. Dicho asi cabe en una linea.
   *
   *  Se dice con LABELS: es la respuesta tal como la toco ("dia a dia",
   *  "que se note mucho"), asi que la reconoce sin traducir. Habia un mapa
   *  PLURALES con la forma contable de cada respuesta ("florales", "para el
   *  dia a dia"), que existia solo para la frase larga; con esta ya no hace
   *  falta y se borro.
   */
  if (por.hay === 0) {
    return t('noTenemosNada', { que: esc(dicho(key)), persona: esc(dicho('person')) });
  }
  const c = por.choque;
  if (!c) return '';

  /*  Si el cruce todavia deja de sobra, el cuello de botella no es ese: no
   *  se inventa una explicacion, se calla. Mejor sin motivo que con uno
   *  falso, que es peor que no decir nada. */
  if (c.quedan > 4) return '';

  const casi = t(c.quedan === 0 ? 'casiNoVan' : 'casiNuncaVan');
  return t('noVanJuntos', { a: esc(dicho(key)), b: esc(dicho(c.clave)), casi });
}

function loQueNoCumple(top) {
  const fallos = engine.unmet(top, state.answers);
  if (!fallos.length) return '';

  /*  El genero no es un fallo, es un matiz.
   *
   *  Cuando "para quien" sale incumplido, el ganador es SIEMPRE un unisex:
   *  eligibleGenders() solo deja competir a los del genero pedido y a los
   *  unisex, asi que no hay otra forma de fallarlo. Comprobado sobre los
   *  2.304 perfiles: 87 fallan genero y en los 87 el ganador es unisex.
   *
   *  Decirle "pediste hombre y este no lo cumple" es delatar un detalle de
   *  implementacion y, peor, desaconsejar un perfume que le hemos enseñado a
   *  proposito. Se le dice lo que es y se le deja decidir.
   *
   *  "Te puede servir" y no "te sirve igual": los unisex de este catalogo
   *  incluyen perfumes que tiran claramente a un lado, y eso ya salio en
   *  pruebas con personas (ver el comentario de eligibleGenders).
   */
  const esUnisex = fallos.includes('person');
  const reales = fallos.filter(k => k !== 'person');

  const nota = esUnisex
    ? `<p class="ojo">${t('esUnisex', { persona: esc(dicho('person')) })}</p>`
    : '';

  if (!reales.length) return nota;

  // Se prefiere la version CORTA de la respuesta: la etiqueta de la opcion
  // puede ser una frase entera ("Que te pregunten qué traes") y encadenar
  // tres de esas no hay quien lo lea.
  /*  Cada respuesta va en su propia negrita, no la lista entera en una.
   *
   *  Dos etiquetas llevan "y" dentro -- "fresco y limpio" y "ligero y
   *  fresco" -- asi que al unirlas con otra "y" salia "Pediste ligero y
   *  fresco y calor", que se lee como tres cosas. En negrita por separado
   *  se ve donde acaba cada una sin tocar las etiquetas, que tienen que
   *  seguir diciendo lo mismo que la opcion de la pregunta. */
  /*  De lo que no soporta se nombra solo lo que este perfume SI lleva: si
   *  marco tres cosas y falla una, decirle las tres es mentirle en dos. */
  const evita = engine.evitadosQueTiene(top, state.answers.avoid);
  const dichos = reales.map(k => `<b>${esc(k === 'avoid'
    ? unir(evita.map(x => LABELS[x] || x)) : dicho(k))}</b>`);

  const lista = unir(dichos);

  const cola = t(dichos.length === 1 ? 'colaUna'
              : dichos.length === 2 ? 'colaDos'
              : 'colaVarias');

  /*  El motivo se da de la que MAS pesa de las que fallan: es la que mas le
   *  va a doler y la que mas explicacion merece. El genero no entra, por lo
   *  mismo que no entra arriba. */
  const peor = [...reales].sort((x, y) => engine.PESOS[y] - engine.PESOS[x])[0];
  const motivo = motivoDe(peor);

  return nota +
         `<p class="ojo">${t('pediste', { lista, cola })}</p>` +
         (motivo ? `<p class="ojo-por">${motivo}</p>` : '');
}

function advice(top) {
  const rs = engine.reasons(top, state.answers);
  /*  El genero no cuenta como fallo para elegir la apertura, igual que no
   *  cuenta abajo: un unisex para quien pidio hombre no es un incumplimiento,
   *  y abrir con "se deja una cosa" por eso seria darle la razon al reves. */
  const fallan = engine.unmet(top, state.answers).filter(k => k !== 'person');
  const pool = APERTURAS[BANDA(fallan.length)];
  // La eleccion depende del perfume y de las respuestas, no del azar: al
  // volver a la misma URL o al recargar, el texto es el mismo. Un consejo que
  // cambia solo al repintar la pantalla se nota falso.
  const semilla = top.sku + '|' + Object.entries(state.answers).sort().join(',');
  const apertura = pool[hash(semilla) % pool.length];
  if (!rs.length) return apertura;

  /*  DOS como maximo, antes eran tres.
   *
   *  Debajo de este parrafo hay ahora otros dos -- que no cumple y por que --
   *  asi que con tres clausulas aqui el resultado abria con cuatro frases
   *  seguidas antes de que se viera el perfume. Con dos, la primera dice a
   *  que huele y la segunda por que te sirve, que es todo lo que hace falta
   *  para decidir mirar.
   *
   *  Las clausulas vienen del motor sin conjunciones dentro, asi que se
   *  pueden unir sin que choquen las "y". */
  /*  `unir` sabe si la lengua lleva coma de Oxford; aqui solo se decide
   *  cuantas clausulas entran. */
  const frase = unir(rs.slice(0, 2));

  /*  El sujeto, que en ingles no se puede callar.
   *
   *  Las clausulas del motor vienen sin sujeto —"es ligero para llevarlo a
   *  diario"— porque el español lo lleva dentro del verbo. El ingles no: la
   *  misma clausula suelta da "Is light enough to wear every day", que es un
   *  fragmento. Se le pone "It" delante y queda una frase.
   *
   *  En español se sigue capitalizando la primera letra y ya. */
  return IDIOMA === 'en'
    ? `${apertura} It ${frase}.`
    : `${apertura} ${frase.charAt(0).toUpperCase() + frase.slice(1)}.`;
}

/**
 * Lo que el perfil pide y no tenemos.
 *
 * Se puntuan los perfumes de Fragrantica con el MISMO criterio que los
 * propios y se enseñan los tres mejores que no estan en inventario. No es
 * una lista de deseos decorativa: es lo que habria que pedir, y la medida de
 * contra que compite lo que si tenemos.
 */
/** Trozo de URL de Fragrantica: espacios y signos a guiones. */
function slugFra(t) {
  return String(t)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function faltantes() {
  if (!FRA || !FRA.length) return '';
  const candidatos = FRA.filter(p => !p.enCache);
  const top = engine.rankList(candidatos, state.answers, 3);
  if (!top.length) return '';
  return `<section class="gap">
    <p class="gap-title">${esc(t('gapTitulo'))}</p>
    <ul class="gap-list">${top.map(p => `
      <li>
        <a class="gap-row" data-act="fra" data-sku="${esc(p.sku)}" target="_blank" rel="noopener"
           href="https://www.fragrantica.com/perfume/${slugFra(p.brand)}/${slugFra(p.model)}-${encodeURIComponent(p.fid)}.html">
          <span class="gap-shot${p.fid ? '' : ' sin-foto'}">
            ${p.fid ? `<img src="https://fimgs.net/mdimg/perfume/375x500.${encodeURIComponent(p.fid)}.jpg"
                   alt="${esc(p.brand)} ${esc(p.model)}" loading="lazy" referrerpolicy="no-referrer"
                   onerror="this.closest('.gap-shot').classList.add('sin-foto'); this.remove()">` : ''}
            <span class="gap-ini">${esc(initials(p))}</span>
          </span>
          <span class="gap-txt">
            <span class="gap-name">${esc(p.model)}</span>
            <span class="gap-brand">${esc(p.brand)}${p.rating ? ` · ★ ${p.rating}` : ''}</span>
          </span>
          <span class="gap-score">${p.score}%</span>
        </a>
      </li>`).join('')}</ul>
    <p class="gap-foot">${esc(t('gapPie'))}</p>
  </section>`;
}

/**
 * Lo que contestaste, en orden y editable. Cada chip vuelve a su pregunta:
 * es la forma mas corta de cambiar una respuesta sin rehacer el flujo.
 */
function breadcrumb() {
  const items = QUESTIONS.map((q, i) => {
    const v = state.answers[q.key];
    if (v === undefined || v === null || (Array.isArray(v) && !v.length)) return '';
    const opt = q.options.find(o => o.value === v);
    const texto = Array.isArray(v) ? unir(v.map(x => LABELS[x] || x))
                : opt ? opt.label : (LABELS[v] || v);
    // La pregunta va SIEMPRE, no solo cuando el valor es ambiguo: "No lo sé"
    // y "No tengo preferencia" no dicen a que contestaban, y el icono solo no
    // alcanza a decirlo.
    return `<button class="crumb" data-act="goto" data-step="${i + 1}"
              title="Cambiar: ${esc(q.title)}">
              ${icon(q.key)}
              <span class="crumb-k">${esc(DIMENSION_LABELS[q.key] || q.key)}</span>
              <span class="crumb-v">${esc(texto)}</span></button>`;
  }).filter(Boolean).join('');
  return `<section class="crumbs-wrap">
    <p class="crumbs-title">${esc(t('crumbsTitulo'))}<span class="crumbs-foot">${esc(t('crumbsPie'))}</span></p>
    <div class="crumbs">${items}</div>
  </section>`;
}

/* ------------------------------------------- catalogo de referencia ------ */

/**
 * Los 7.541 perfumes de Fragrantica con 250+ votos. Sirven para dos cosas:
 * enseñar lo que el perfil pide y no tenemos, y dar la medida de contra que
 * compite lo que si tenemos.
 *
 * Se carga DESPUES del primer render y en segundo plano: son 900 KB y la
 * portada no puede esperarlos. Mientras no esten, las dos piezas que los
 * usan simplemente no se dibujan.
 */
let FRA = null;
let fraCargando = false;

function descomprimir(d) {
  // El archivo guarda indices contra un vocabulario en vez de repetir los
  // mismos textos 7.500 veces (de 5,5 MB a 900 KB). Aqui se rehidrata.
  const v = d.vocab;
  const campo = Object.fromEntries(d.campos.map((c, i) => [c, i]));
  const filas = d.rows.map(r => ({
    brand:   r[campo.brand],
    model:   r[campo.model],
    gender:  v.gender[r[campo.gender]],
    accords: r[campo.accords].map(i => v.accords[i]),
    tags:    r[campo.tags].map(i => v.tags[i]),
    notes:   r[campo.notes].map(i => v.notes[i]),
    lasts:   v.lasts[r[campo.lasts]],
    rating:  r[campo.rating],
    votos:   r[campo.votos],
    year:    r[campo.year],
    fid:     r[campo.fid],
    enCache: !!r[campo.enCache],
    sku:     'FRA-' + r[campo.fid],
    school:  'designer',
    conc:    'lasting',
    kind:    'perfume',
    // El motor descarta lo que no tiene existencia. Aqui el stock no
    // significa nada -- son perfumes que por definicion no tenemos -- asi
    // que entran todos y se filtran solo por genero y perfil.
    stock:   1,
    externo: true
  }));

  /**
   * El eje de riesgo, que faltaba.
   *
   * Cuando la pregunta paso a resolverse con un campo propio (`p.risk`) en
   * vez de con las etiquetas, estas filas se quedaron sin el: el motor
   * preguntaba por `p.risk`, aqui nadie lo ponia, y los 7.532 perfumes de
   * referencia fallaban la pregunta el 100% de las veces. O sea que la
   * respuesta "a lo seguro" no ordenaba NADA en este panel, y eso es la
   * mitad de por que salian siempre casas que nadie conoce.
   *
   * Aqui el eje sale de los VOTOS de Fragrantica, que es el mismo "cuanta
   * gente lo lleva" que build-catalog.py calcula para el inventario propio
   * —alli con `safe` + `viral` menos `bold`, porque no hay votos— solo que
   * medido mucho mejor. Mitad mas votada, "a lo seguro"; el resto, "que
   * llame la atencion", que es literalmente lo que esas dos opciones
   * significan.
   *
   * Medido sobre una muestra de 160 perfiles: los fallos medios del #1 caen
   * de 2,16 a 1,19, y la mediana de votos de lo que se recomienda al pedir
   * "a lo seguro" sube de 677 a 1.489. Al pedir "que llame la atencion" baja
   * a 362, que ahora es lo correcto: ahi se piden rarezas.
   */
  const porVotos = [...filas].sort((a, b) =>
    (b.votos || 0) - (a.votos || 0) || String(a.sku).localeCompare(String(b.sku)));
  const mitad = Math.floor(porVotos.length / 2);
  porVotos.forEach((p, i) => { p.risk = i < mitad ? 'safe' : 'strong'; });

  return filas;
}

async function cargarFragrantica() {
  if (FRA || fraCargando) return FRA;
  fraCargando = true;
  try {
    const d = typeof FRAGRANTICA_INLINE !== 'undefined'
      ? FRAGRANTICA_INLINE
      : await (await fetch(recurso('data/fragrantica.json'))).json();
    FRA = descomprimir(d);
  } catch (e) {
    FRA = [];                    // sin catalogo de referencia se sigue igual
  } finally {
    fraCargando = false;
  }
  return FRA;
}

/**
 * Un icono por pregunta, de Lucide (ISC), incrustados en vez de cargados
 * desde un CDN: `cache-match.html` tiene que seguir abriendose con doble
 * clic y sin conexion, y un <script> remoto lo dejaria sin iconos.
 *
 * Retícula de 24, trazo 1.75 y extremos redondeados en todos: si un icono
 * cambia de grosor respecto a los demas, el conjunto se ve descuidado.
 */
const ICONS = {
  person:   '<circle cx="12" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>',
  occasion: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  climate:  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  style:    '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C10 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  sillage:  '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
  school:   '<path d="M2.7 10.3a2.41 2.41 0 0 0 0 3.41l7.59 7.59a2.41 2.41 0 0 0 3.41 0l7.59-7.59a2.41 2.41 0 0 0 0-3.41L13.7 2.71a2.41 2.41 0 0 0-3.41 0z"/>',
  risk:     '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  avoid:    '<circle cx="12" cy="12" r="10"/><path d="M4.9 4.9l14.2 14.2"/>'
};
const icon = key => `<svg class="ico" viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="1.75" stroke-linecap="round"
  stroke-linejoin="round" aria-hidden="true">${ICONS[key] || ''}</svg>`;

/**
 * Convierte proporciones en enteros que suman exactamente 100.
 * Reparte los puntos sobrantes a las partes con mayor resto decimal.
 */
function repartirCien(shares) {
  const exactos = shares.map(s => s * 100);
  const base = exactos.map(Math.floor);
  let resto = 100 - base.reduce((a, b) => a + b, 0);
  const orden = exactos
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < orden.length && resto > 0; k++, resto--) base[orden[k].i]++;
  return base;
}

/**
 * Por que gano este perfume.
 *
 * Los porcentajes salen de engine.contributions, que es la misma suma que
 * ordena el resultado: lo que se le enseña al cliente es la cuenta de verdad,
 * no un resumen escrito aparte. Cuando una respuesta sale en 0% es que el
 * perfume NO la cumplio, y se dice -- es la unica forma de que entienda por
 * que a veces sale algo que no termina de cerrarle.
 *
 * El texto va en su idioma: nada de "motor", "catalogo" ni "dimension".
 */
function breakdownBody(top) {
  const filas = engine.contributions(top, state.answers);
  const activas = filas.filter(f => !f.neutral);
  const sinCumplir = activas.filter(f => f.credit === 0);
  // Redondeo por resto mayor: si cada fila se redondea por su cuenta, ocho
  // respuestas de 12.5% suman 104% y el cliente que sume no llega a 100.
  const pcts = repartirCien(activas.map(f => f.share));
  const cuerpo = activas.map((f, idx) => {
    const q = QUESTIONS.find(x => x.key === f.key);
    const opt = q && q.options.find(o => o.value === f.value);
    const pct = pcts[idx];
    return `<li class="bd-row${f.credit === 0 ? ' bd-zero' : ''}">
      ${icon(f.key)}
      <span class="bd-k">${esc(DIMENSION_LABELS[f.key] || f.key)}</span>
      <span class="bd-v">${esc(Array.isArray(f.value) ? unir(f.value.map(x => LABELS[x] || x))
                             : opt ? opt.label : (LABELS[f.value] || f.value))}</span>
      <span class="bd-n">${pct}<i>%</i></span>
      <span class="bd-bar"><i style="width:${pct}%"></i></span>
    </li>`;
  }).join('');
  const neutras = filas.filter(f => f.neutral)
    .map(f => DIMENSION_LABELS[f.key] || f.key);
  return `<div class="bd-body">
      <p class="bd-intro">${esc(t('bdIntro'))}</p>
      <ul class="bd-list">${cuerpo}</ul>
      ${sinCumplir.length ? `<p class="bd-note">${esc(t('bdNota'))}</p>` : ''}
      ${neutras.length ? `<p class="bd-note">${esc(t('bdNeutras', {
        lista: unir(neutras.map(x => x.toLowerCase())) }))}</p>` : ''}
  </div>`;
}

/**
 * Encaja el titular en DOS lineas, siempre.
 *
 * No se trata de reservar dos renglones y dejar uno vacio: se busca el cuerpo
 * mas GRANDE que quepa en dos lineas, asi el nombre las llena de verdad. Un
 * nombre corto sale mas grande, uno largo mas pequeño, y el bloque ocupa el
 * mismo alto en los dos casos.
 *
 * Por que importa: si el titular ocupa una linea en un perfume y tres en el
 * siguiente, el porcentaje, el consejo y el badge saltan de sitio cada vez
 * que subes una alternativa. Con dos lineas fijas, nada se mueve.
 *
 * Busqueda binaria entre el 55% y el 140% del cuerpo base, 14 pasos: converge
 * al pixel sin que se note el trabajo. El techo evita que un nombre de una
 * palabra crezca hasta lo absurdo intentando partirse en dos.
 *
 * Se mide con scrollHeight, asi que el titular NO puede llevar overflow
 * propio: si absorbe el desborde por dentro, la cuenta nunca se entera.
 */
/**
 * Parte el nombre en dos lineas por el punto que deja las mitades mas
 * parejas. Sin esto, "Odyssey Wild One" cabe en una sola linea por mas que
 * se agrande la letra, y el bloque queda con un renglon vacio debajo.
 *
 * Devuelve HTML: el texto ya viene escapado, el <br> es nuestro.
 */
function enDosLineas(texto) {
  const w = String(texto).trim().split(/\s+/);
  if (w.length < 2) return esc(texto);
  let corte = 1, dif = Infinity;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' ').length;
    const b = w.slice(i).join(' ').length;
    if (Math.abs(a - b) < dif) { dif = Math.abs(a - b); corte = i; }
  }
  return esc(w.slice(0, corte).join(' ')) + '<br>' + esc(w.slice(corte).join(' '));
}

function ajustarTitular() {
  const face = el.resultBody.querySelector('.face-a');
  const name = face && face.querySelector('.match-name');
  if (!face || !name) return;

  name.style.fontSize = '';
  name.style.minHeight = '';

  const base = parseFloat(getComputedStyle(name).fontSize);
  if (!base) return;

  // Solo encoge, nunca agranda: el mockup fija el cuerpo del nombre y
  // dejarlo crecer hasta el 140% era lo que lo hacia verse enorme.
  const min = base * 0.55;
  const max = base;

  //  La unica condicion es que el nombre no pase de dos lineas.
  //
  //  Antes habia una segunda, `face.scrollHeight <= face.clientHeight`, de
  //  cuando la cara de la tarjeta tenia altura fija y el texto podia
  //  desbordarla. Ya no la tiene: crece con su contenido. Lo que quedaba era
  //  una comparacion de un elemento consigo mismo que fallaba por un
  //  redondeo de 6px, y entonces NADA cabia y el nombre se plantaba en el
  //  55% de su cuerpo. Se veia como si el diseño pidiera un nombre pequeño.
  const cabe = px => {
    name.style.fontSize = px + 'px';
    const lh = parseFloat(getComputedStyle(name).lineHeight) || px * 0.9;
    return Math.round(name.scrollHeight / lh) <= 2;
  };

  // Si el cuerpo del diseño ya cabe, no hay nada que buscar. Ademas evita
  // que la busqueda binaria se quede a un pelo del maximo sin llegar nunca.
  if (cabe(max)) { name.style.fontSize = ''; return; }

  let lo = min, hi = max, mejor = min;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (cabe(mid)) { mejor = mid; lo = mid; } else { hi = mid; }
  }
  name.style.fontSize = mejor + 'px';

  // El hueco se reserva con el cuerpo FINAL, no con el base: calculado con el
  // base sobraban decenas de pixeles muertos entre el nombre y el porcentaje.
  // Para un nombre de dos lineas esto ya es su alto natural y no cambia nada;
  // sirve solo para el de una sola palabra, que no hay forma de partir.
  const lhFinal = parseFloat(getComputedStyle(name).lineHeight) || mejor * 0.9;
  name.style.minHeight = (lhFinal * 2) + 'px';
}

/**
 * Iconos de linea de la pantalla final.
 *
 * Se dibujan a mano como el resto del proyecto (ver icon()): son cinco
 * trazos, y meter una libreria de iconos por esto pesaria mas que el CSS
 * entero de la pantalla.
 */
const SVG = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
     stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

/*  Los destinos de compartir.
 *
 *  Los cuatro logos son los archivos de `assets/svg/`, incrustados aqui en vez
 *  de cargarlos: dentro de la imagen compartida un `<img>` de SVG no llega a
 *  rasterizarse, y ademas asi heredan el color en vez de traer el suyo
 *  quemado (`#202020` en el original).
 *
 *  El enlace y la descarga no tienen archivo, asi que van dibujados con el
 *  mismo peso macizo para que la barra no mezcle trazos con siluetas.
 */
const MARCA = (vb, d) =>
  `<svg viewBox="${vb}" fill="currentColor" aria-hidden="true">${d}</svg>`;

const REDES = {
  whatsapp: MARCA('0 0 592.94 592.94',
    '<path d="M296.47,0c163.73,0,296.47,132.74,296.47,296.47s-132.74,296.47-296.47,296.47c-51.64,0-100.18-13.2-142.46-36.41L0,592.94l39.48-148.56C14.37,400.85,0,350.34,0,296.47,0,132.74,132.74,0,296.47,0ZM296.47,53.09c-134.41,0-243.37,108.96-243.37,243.37,0,51.82,16.2,99.86,43.81,139.33l-25.53,86.98,90.99-23.17c38.45,25.44,84.53,40.24,134.08,40.24h0c134.41-.01,243.37-108.97,243.37-243.38,0-134.41-108.96-243.37-243.37-243.37ZM214.99,150.16c3.63-.29,6.97,1.81,8.52,5.1l33.81,71.73c1.6,3.39.9,7.43-1.75,10.08l-25.21,25.2c-5.45,5.45-7.04,13.94-3.29,20.68,9.2,16.49,21.57,32.38,35.9,47,14.62,14.33,30.5,26.71,47,35.9,6.74,3.76,15.22,2.16,20.68-3.29l25.21-25.21c2.65-2.65,6.68-3.35,10.07-1.75l71.73,33.81c3.29,1.55,5.41,4.89,5.12,8.52-.77,9.44-4.57,28.35-21.52,45.31-47.86,47.86-133.81-6.29-137.32-8.38-21.14-11.36-41.22-26.55-60.27-45.59-19.04-19.04-34.24-39.14-45.6-60.28-2.11-3.5-56.25-89.44-8.38-137.31,16.96-16.96,35.87-20.75,45.31-21.52Z"/>'),
  x: MARCA('0 0 684.34 618.58',
    '<path d="M538.96,0h104.94l-229.26,262.03,269.7,356.56h-211.17l-165.4-216.25-189.26,216.25H13.51l245.21-280.26L0,0h216.54l149.51,197.66L538.96,0ZM502.13,555.77h58.15L184.94,59.51h-62.4l379.59,496.26Z"/>'),
  facebook: MARCA('0 0 562.07 560',
    '<path d="M281.03,0C125.82,0,0,125.82,0,281.03c0,131.79,90.74,242.38,213.14,272.75v-186.87h-57.95v-85.88h57.95v-37.01c0-95.65,43.29-139.99,137.2-139.99,17.81,0,48.53,3.5,61.1,6.98v77.85c-6.63-.7-18.15-1.05-32.46-1.05-46.08,0-63.88,17.46-63.88,62.84v30.37h91.8l-15.77,85.88h-76.02v193.09c139.15-16.81,246.98-135.29,246.98-278.97C562.06,125.82,436.23,0,281.03,0Z"/>'),
  instagram: MARCA('0 0 569.19 569.41',
    '<path d="M284.76,51.28c76.08,0,85.1.33,115.02,1.67,27.81,1.22,42.82,5.9,52.84,9.79,13.24,5.12,22.8,11.35,32.7,21.25,10.01,10.01,16.13,19.47,21.25,32.7,3.89,10.01,8.56,25.14,9.79,52.84,1.33,30.03,1.67,39.04,1.67,115.02s-.33,85.09-1.67,115.02c-1.22,27.81-5.9,42.83-9.79,52.84-5.12,13.24-11.35,22.8-21.25,32.7-10.01,10.01-19.47,16.13-32.7,21.25-10.01,3.89-25.14,8.57-52.84,9.79-30.03,1.33-39.04,1.67-115.02,1.67s-85.1-.33-115.02-1.67c-27.81-1.22-42.83-5.9-52.84-9.79-13.24-5.12-22.8-11.35-32.7-21.25-10.01-10.01-16.13-19.47-21.25-32.7-3.89-10.01-8.57-25.14-9.79-52.84-1.33-30.03-1.67-39.04-1.67-115.02s.33-85.1,1.67-115.02c1.22-27.81,5.9-42.83,9.79-52.84,5.12-13.24,11.35-22.8,21.25-32.7,10.01-10.01,19.47-16.13,32.7-21.25,10.01-3.89,25.14-8.57,52.84-9.79,29.92-1.33,38.93-1.67,115.02-1.67ZM284.76,0c-77.31,0-86.99.33-117.35,1.67-30.26,1.33-51.06,6.23-69.08,13.24-18.8,7.34-34.71,17.02-50.5,32.93-15.91,15.8-25.58,31.7-32.93,50.39-7.01,18.13-11.9,38.82-13.24,69.08-1.33,30.48-1.67,40.16-1.67,117.46s.33,86.99,1.67,117.35c1.33,30.26,6.23,51.06,13.24,69.08,7.34,18.8,17.02,34.71,32.93,50.5,15.8,15.79,31.7,25.58,50.39,32.81,18.13,7.01,38.82,11.9,69.08,13.24,30.37,1.33,40.04,1.67,117.35,1.67s86.99-.33,117.35-1.67c30.26-1.33,51.06-6.23,69.08-13.24,18.69-7.23,34.6-17.02,50.39-32.81,15.79-15.8,25.58-31.7,32.81-50.39,7.01-18.13,11.9-38.82,13.24-69.08,1.33-30.37,1.67-40.04,1.67-117.35s-.33-86.99-1.67-117.35c-1.33-30.26-6.23-51.06-13.24-69.08-7.01-18.91-16.68-34.82-32.59-50.61-15.8-15.8-31.7-25.58-50.39-32.81-18.13-7.01-38.82-11.9-69.08-13.24-30.48-1.45-40.16-1.78-117.46-1.78Z"/><path d="M284.76,138.49c-80.76,0-146.27,65.52-146.27,146.27s65.52,146.27,146.27,146.27,146.27-65.52,146.27-146.27-65.52-146.27-146.27-146.27ZM284.76,379.65c-52.39,0-94.88-42.49-94.88-94.88s42.49-94.88,94.88-94.88,94.88,42.49,94.88,94.88-42.49,94.88-94.88,94.88Z"/><path d="M470.97,132.7c0,18.91-15.35,34.15-34.15,34.15s-34.15-15.35-34.15-34.15,15.35-34.15,34.15-34.15,34.15,15.35,34.15,34.15Z"/>'),
  enlace: MARCA('0 0 24 24',
    '<path d="M9.9 14.1a1 1 0 0 1 0-1.4l2.8-2.8a1 1 0 0 1 1.4 1.4l-2.8 2.8a1 1 0 0 1-1.4 0z"/><path d="M8.1 15.9a2.7 2.7 0 0 1 0-3.8l1.5-1.5a1.1 1.1 0 0 0-1.5-1.5l-1.5 1.5a4.8 4.8 0 0 0 6.8 6.8l1.5-1.5a1.1 1.1 0 0 0-1.5-1.5l-1.5 1.5a2.7 2.7 0 0 1-3.8 0z"/><path d="M15.9 8.1a2.7 2.7 0 0 1 0 3.8l-1.5 1.5a1.1 1.1 0 0 0 1.5 1.5l1.5-1.5a4.8 4.8 0 0 0-6.8-6.8L9.1 8.1a1.1 1.1 0 0 0 1.5 1.5l1.5-1.5a2.7 2.7 0 0 1 3.8 0z"/>'),
  bajar: MARCA('0 0 24 24',
    '<path d="M11 3.6h2v8.9l3-3a1.05 1.05 0 0 1 1.5 1.5l-4.8 4.8a1 1 0 0 1-1.4 0L6.5 11a1.05 1.05 0 0 1 1.5-1.5l3 3z"/><path d="M4.6 18.4h14.8a1.05 1.05 0 0 1 0 2.1H4.6a1.05 1.05 0 0 1 0-2.1z"/>')
};

const ICO = {
  corazon: SVG('<path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 1 0-7.1 7.1l8.8 8.8 8.8-8.8a5 5 0 0 0 0-7.1z"/>'),
  comentario: SVG('<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.9 8.9 0 0 1-3.9-.9L3 20.5l1.6-4.8A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4z"/>'),
  enviar: SVG('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>'),
  guardar: SVG('<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'),
  girar: SVG('<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/>', 'class="ico"'),
  flecha: SVG('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>', 'class="ico"'),
  abajo: SVG('<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>', 'class="ico"'),
  estrella: SVG('<path d="M12 2.6l2.95 6.2 6.65.92-4.83 4.5 1.2 6.68L12 17.7l-5.97 3.2 1.2-6.68L2.4 9.72l6.65-.92z"/>',
                'class="star" stroke-width="1.2"')
};

/**
 * Decide como se funde la foto con el fondo del hueco.
 *
 * Las fotos de catalogo vienen sobre BLANCO, y ahi `multiply` es justo lo
 * que hace falta: el blanco se disuelve en el crema y el frasco queda
 * recortado sin tener que recortarlo. Pero a una imagen ya recortada —un
 * PNG con transparencia, compuesta a mano— multiply le apaga los oscuros y
 * le tiñe de crema los blancos: el frasco pierde fuerza y la pulpa de una
 * manzana deja de ser blanca.
 *
 * No se puede saber por la extension: 48 fotos de la tienda son .png y
 * llevan fondo blanco igual. Se mira el dato de verdad, el canal alfa de
 * las cuatro esquinas. Si estan vacias, es un recorte.
 *
 * Se copian las esquinas a TAMAÑO REAL, sin escalar. Reduciendo la imagen
 * entera a 8x8 cada "esquina" era el promedio de un bloque de 157 pixeles,
 * y con una foto donde el motivo llega cerca del borde ese promedio salia
 * en 55 de alfa: un recorte perfecto se leia como opaco.
 *
 * Basta con tres esquinas de cuatro, por si la composicion toca una.
 *
 * Solo se puede leer el lienzo de una imagen del mismo origen; las de la
 * tienda quedan fuera y se quedan en multiply, que es lo que les toca.
 */
const LADO = 8;        // pixeles reales que se miran de cada esquina

function ajustarMezcla() {
  el.resultBody.querySelectorAll('.shot-frasco img, .otra-foto img').forEach(unaFoto);
}

function unaFoto(img) {
  if (new URL(img.src, location.href).origin !== location.origin) return;

  const mirar = () => {
    try {
      const w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) return;
      const n = Math.min(LADO, w, h);
      const c = document.createElement('canvas');
      c.width = c.height = n * 2;
      const cx = c.getContext('2d', { willReadFrequently: true });
      [[0, 0, 0, 0], [w - n, 0, n, 0], [0, h - n, 0, n], [w - n, h - n, n, n]]
        .forEach(([sx, sy, dx, dy]) => cx.drawImage(img, sx, sy, n, n, dx, dy, n, n));

      const d = cx.getImageData(0, 0, n * 2, n * 2).data;
      const vacia = (dx, dy) => {
        let libres = 0;
        for (let y = 0; y < n; y++) {
          for (let x = 0; x < n; x++) {
            if (d[(((dy + y) * n * 2) + dx + x) * 4 + 3] < 16) libres++;
          }
        }
        return libres >= n * n * 0.9;
      };
      const limpias = [[0, 0], [n, 0], [0, n], [n, n]].filter(([x, y]) => vacia(x, y)).length;
      if (limpias >= 3) img.classList.add('recorte');
    } catch (_) {
      // Si el navegador no deja leer el lienzo, se queda como estaba.
    }
  };
  if (img.complete && img.naturalWidth) mirar();
  else img.addEventListener('load', mirar, { once: true });
}

/**
 * El acorde que separa a esta propuesta del ganador.
 *
 * `rank()` ya garantiza que cada puesto sea de otra familia olfativa, asi
 * que siempre hay uno. Se busca el primero que el ganador NO tiene: eso es
 * lo que de verdad decide entre las dos, mucho mas que la diferencia de
 * puntos, que un tercio de las veces es cero.
 */
function distingue(p, ganador, yaDichos = new Set()) {
  const delGanador = (ganador.accords || []).map(a => a.toLowerCase());
  const acordes = p.accords || [];
  // Primero uno que el ganador no tenga Y que no haya salido ya en otra
  // propuesta: dos tarjetas seguidas diciendo "limpio" no distinguen nada.
  const elegido = acordes.find(a => !delGanador.includes(a.toLowerCase()) && !yaDichos.has(a.toLowerCase()))
    || acordes.find(a => !delGanador.includes(a.toLowerCase()))
    || acordes[0] || '';
  if (elegido) yaDichos.add(elegido.toLowerCase());
  return elegido;
}

/**
 * Las cuatro piezas de la tira: NOTAS con foto, y nada mas.
 *
 * Una nota concreta —vainilla, bergamota, cuero— dice mucho mas que un
 * acorde abstracto. Antes los acordes rellenaban el hueco porque habia
 * pocas fotos de nota; ahora hay 228 y ya no hace falta: con solo notas,
 * 121 de los 122 perfumes llegan a tres piezas y 112 a cuatro.
 *
 * Solo entra lo que tiene foto de verdad. Antes se colaba cualquier cosa,
 * porque imagenDeNota() devolvia una imagen de respaldo en vez de null y
 * este filtro no descartaba nada.
 */
function piezasDeLaTira(p, cuantas = 4) {
  const vistos = new Set();
  const out = [];
  for (const n of p.notes || []) {
    const k = String(n).toLowerCase();
    if (vistos.has(k) || !imagenDeNota(n)) continue;
    vistos.add(k);
    out.push(n);
    if (out.length === cuantas) break;
  }
  return out;
}

/*  Lo que tarda la tienda en contestar antes de que el resultado deje de
 *  esperarla. Contestar las preguntas lleva mas de esto casi siempre; el
 *  unico caso que espera de verdad es abrir un enlace compartido.
 *
 *  Se espera ANTES de ir al resultado y no dentro de renderResult: ese se
 *  llama tambien al subir una alternativa, y quien lo llama hace scroll
 *  justo despues contando con que ya repinto. */
let tiendaLista = null;
let tiendaPendiente = false;
const ESPERA_TIENDA = 2500;

function esperarTienda() {
  if (!tiendaPendiente) return Promise.resolve();
  return Promise.race([tiendaLista, new Promise(r => setTimeout(r, ESPERA_TIENDA))]);
}

function renderResult(orden, opts = {}) {
  state.step = 11;
  show('result');
  el.track.hidden = false;
  el.trackFill.style.width = '100%';
  el.backBtn.hidden = false;
  el.skipBtn.hidden = true;

  const list = orden && orden.length ? orden : engine.rank(state.answers, 4);
  state.shown = list;
  const evaluated = engine.candidateCount(state.answers);

  if (!list.length) {
    if (opts.track !== false) {
      trackEvent('sin_resultados', { payload: { respuestas: { ...state.answers } } });
    }
  el.resultBody.innerHTML = `
      <div class="empty rise">
        <h2 class="qtitle">${esc(t('sinNadaTitulo'))}</h2>
        <p>${esc(t('sinNadaTexto'))}</p>
        <div class="result-actions">
          <button class="confirm" data-act="reset">${esc(t('empezarDeNuevo'))}</button>
        </div>
      </div>`;
    syncUrl();
    return;
  }

  const top = list[0];
  const rest = list.slice(1);
  const why = engine.reasons(top, state.answers);

  /* El resultado tal como se le muestra al cliente. `opts.track` dice por que
     se esta pintando; en false no se registra, que es el caso del repintado
     de cuando llega Fragrantica tarde: es la misma pantalla, no otro intento. */
  const yaRegistrado = mismoResultado(top);
  if (yaRegistrado) {
    /*  Misma persona, mismo perfume y mismas respuestas: es LA MISMA
     *  pantalla, no otro intento. Pasa al recargar —el enlace del resultado
     *  se vuelve a abrir— y al volver a ascender un perfume que ya se vio.
     *  Antes cada recarga dejaba otra fila en "Cada match, uno por uno" y el
     *  listado se llenaba de repeticiones que no contaban nada.
     *
     *  Se recupera el match de la primera vez, que es contra el que esta
     *  atado el voto: asi el voto sigue apareciendo donde tiene que estar. */
    matchClientId = yaRegistrado;
    resultadoT0 = resultadoT0 || Date.now();
  } else if (opts.track !== false) {
    intento++;
    /* El puente entre un resultado y su voto. La fila de cm_matches la escribe
       el navegador sin poder leerla de vuelta, asi que su id de Postgres nunca
       llega hasta aqui: este uuid lo generamos nosotros y viaja en las dos
       tablas, para saber que estrellas corresponden a que recomendacion. */
    matchClientId = trackId();
    resultadoT0 = Date.now();
    trackMatch({
      client_id: matchClientId,
      attempt_no: intento,
      trigger: opts.track || 'initial',
      universe: 'cache',
      answers: { ...state.answers },
      answered_count: Object.keys(state.answers).length,
      skipped_keys: QUESTIONS.filter(q => state.answers[q.key] === undefined).map(q => q.key),
      top_sku: top.sku ?? null,
      top_brand: top.brand ?? null,
      top_model: top.model ?? null,
      top_name: cleanName(top),
      top_src: 'cache',
      top_score: top.score ?? null,
      top_fit: top.fit ?? null,
      top_raw: top.raw ?? null,
      top_price: top.salePrice ?? null,
      top_rating: top.rating ?? null,
      alternatives: rest.map(p => ({
        sku: p.sku, name: cleanName(p), brand: p.brand, score: p.score, price: p.salePrice
      })),
      candidates_cache: evaluated,
      quiz_ms: quizT0 ? Date.now() - quizT0 : null
    });
  }

  // Las otras tres del ranking. `rank()` devuelve cuatro.
  const otras = list.slice(1, 4);
  const hayMas = otras.length;

  el.resultBody.innerHTML = `
    <div class="final rise" style="--i:1">
      <div class="col-left">
      <article class="post">
        <div class="post-head">
          <!-- El avatar lo pinta el CSS con la marca (assets/img/marca.svg),
               no una letra: ver .post-ava en app.css. -->
          <!-- La cuenta es la de Instagram de la tienda, @cacheperfumes (la
               del footer), y en la web lleva a ella. En el tótem no: de ahi
               no se sale. -->
          ${TOTEM ? '<span class="post-cuenta">' : `<a class="post-cuenta" href="${IG_TIENDA}" target="_blank"
               rel="noopener" aria-label="${esc(t('cuentaInstagram'))}">`}
            <span class="post-ava" aria-hidden="true"></span>
            <span class="post-id">
              <b>cacheperfumes</b>
              <small>${esc(t('tuMatch'))}</small>
            </span>
          ${TOTEM ? '</span>' : '</a>'}
          <span class="post-more" aria-hidden="true"><i></i><i></i><i></i></span>
        </div>

        <!--  La imagen central se ARMA, no se compone a mano.
              Componer una foto por producto —el frasco entre peras— no
              escala a miles de referencias. Aqui se junta la foto plana que
              ya tenemos de cada perfume con las fotos de sus notas, que se
              reutilizan en decenas de productos. -->
        <div class="post-shot${top.image ? ' has-photo' : ''}" style="--sig-bg:${sigGradient(top)}">
          ${(() => {
            const tiras = piezasDeLaTira(top, 4).filter(n => imagenDeNota(n));
            return tiras.length >= 3 ? `<div class="shot-notas" aria-hidden="true">
              ${tiras.map(n => `<span class="shot-nota">
                <img src="${esc(imagenDeNota(n))}" alt="" loading="lazy"
                     onerror="this.closest('.shot-nota').remove()">
                <b>${esc(leible(n))}</b>
              </span>`).join('')}
            </div>` : '';
          })()}
          <div class="shot-frasco">
            ${top.image
              ? `<img src="${esc(top.image)}" alt="${esc(top.model)}"
                   onerror="this.closest('.post-shot').classList.remove('has-photo'); this.remove()">`
              : `<span class="sig-mark">${esc(initials(top))}</span>`}
          </div>
        </div>

        <!--  La barra era decorativa entera (aria-hidden). El de comentar ya
              es un boton de verdad, asi que sale de ahi: lo que se puede tocar
              tiene que poder anunciarse. Los otros tres siguen siendo adorno y
              se quedan ocultos al lector de pantalla. -->
        <div class="post-bar">
          <span class="post-ico post-like" aria-hidden="true">${ICO.corazon}</span>
          <button class="post-ico post-coment" data-act="comentar" type="button"
                  aria-label="${esc(t('comentarioDeja'))}">${ICO.comentario}</button>
          <!-- El avion de papel comparte, como el boton grande. En el tótem
               no hay compartir y se queda de adorno. -->
          ${TOTEM ? `<span class="post-ico" aria-hidden="true">${ICO.enviar}</span>`
            : `<button class="post-ico post-enviar" data-act="share" type="button"
                  aria-label="${esc(t('compartirMiMatch'))}">${ICO.enviar}</button>`}

          <!--  El campo vive DENTRO de la barra, en el hueco que ya quedaba
                entre los iconos y el marcador: es donde lo pone la publicacion
                que esta tarjeta imita. Debajo y suelto se leia como otra cosa
                pegada al final de la tarjeta.
                Ocupa ese hueco con flex:1, asi que el marcador se va solo a la
                derecha y ya no necesita el margin-left:auto de antes. -->
          <form class="coment-form" id="comentForm" hidden>
            <input class="coment-input" id="comentInput" type="text" maxlength="2000"
                   placeholder="${esc(t('comentarioPlaceholder'))}" aria-label="${esc(t('comentarioTuyo'))}"
                   autocomplete="off">
            <button class="coment-send" id="comentSend" type="submit"
                    aria-label="${esc(t('comentarioPublicar'))}">${ICO.enviar}</button>
          </form>

          <span class="post-ico post-save" aria-hidden="true">${ICO.guardar}</span>

          <!--  El globo apunta al boton de comentar. Vive DENTRO de la barra y
                se posiciona contra ella: colgado del body habria que
                recalcularle el sitio en cada scroll y en cada cambio de
                tamaño, y aqui se mueve solo con lo que señala. -->
          <div class="fb-tip" id="fbTip" hidden>
            <!--  Cada trazo va dos veces: primero grueso en el color del panel
                  y encima fino en tinta. Ese es el borde. La flecha cae sobre
                  la foto del perfume, que puede ser de cualquier color, y en
                  negro sobre negro no se veia. -->
            <svg class="fb-tip-flecha" viewBox="0 0 44 32" fill="none" aria-hidden="true">
              <g stroke="var(--panel)" stroke-width="7"
                 stroke-linecap="round" stroke-linejoin="round">
                <path d="M40 5C34 22 22 28 9 26"/>
                <path d="M15 20 8 26.4 15.8 29"/>
              </g>
              <g stroke="currentColor" stroke-width="2.6"
                 stroke-linecap="round" stroke-linejoin="round">
                <path d="M40 5C34 22 22 28 9 26"/>
                <path d="M15 20 8 26.4 15.8 29"/>
              </g>
            </svg>
            <span class="fb-tip-txt">${esc(t('comentarioDeja'))}</span>
          </div>
        </div>

        <!--  El acuse va fuera de la barra: dentro tendria que caber en la
              misma linea que el campo y acabaria recortando uno de los dos. -->
        <p class="coment-eco" id="comentEco" role="status" hidden></p>

      </article>

      <!-- Los dos botones viven en la columna de la tarjeta y anclados a su
           pie, no sueltos debajo de todo. Asi quedan en la misma linea que el
           pie de la columna de texto y se come el hueco muerto que dejaba la
           tarjeta, que es mas baja que el texto. -->
      <div class="final-extra rise" style="--i:2">
      ${TOTEM
        ? botonTienda(top)
        : `<a class="accion accion-fuerte" data-act="shop" data-sku="${esc(top.sku)}"
         href="${top.url ? esc(top.url)
            : 'https://www.cacheperfume.com/search?q=' + encodeURIComponent(top.brand + ' ' + cleanName(top))}"
         target="_blank" rel="noopener">${esc(t(agotado(top) ? 'verEnCache' : 'consiguelo'))}${ICO.flecha}</a>`}
      </div>
      </div>

      <div class="col-right">
      <div class="flip" id="flipCard">
        <div class="flip-in">
          <section class="face face-a">
            <p class="eyebrow">${esc(t('tuMatch'))}</p>
            <h2 class="side-title">${esc(t('loQueBuscabamos'))}</h2>
            <p class="match-brand">${esc(top.brand)}${botonVitrina(top)}${marcaAgotado(top)}</p>
            <h3 class="match-name">${enDosLineas(cleanName(top))}</h3>
            <p class="match-score">
              <b id="scoreNum">0%</b>
              <span class="score-k">${esc(t('deAfinidad'))}</span>
            </p>
            <p class="advice">${esc(advice(top))}</p>
            ${loQueNoCumple(top)}

            <!-- Lo que mas se nota del perfume: sus acordes principales,
                 que es el unico dato de predominancia que el catalogo tiene
                 medido. Se pintan TODOS —suelen ser tres o cuatro, cinco
                 como mucho— asi que aqui no hay ningun recorte a ojo.
                 La tira se desliza por si los nombres son largos.

                 Cada circulo lleva SU ilustracion. Aqui decia que no debia
                 llevar ninguna, y para lo que habia entonces tenia razon: eran
                 fotos de ingredientes, y la foto de un tronco no es
                 "amaderado" —un acorde es a que huele el conjunto, no una cosa
                 que se pueda fotografiar—. Lo que hay ahora es una ilustracion
                 hecha para cada uno de los 34 acordes del catalogo, que es
                 justo lo contrario de una foto concreta.

                 El color de la familia se queda debajo: es lo que se ve
                 mientras carga, y lo que queda si algun acorde nuevo llega sin
                 imagen. Ver notas.js. -->
            ${top.accords?.length ? `<div class="acordes">
              <p class="acordes-k">${esc(t('acordes'))}<button class="acordes-ayuda" type="button"
                    aria-describedby="acordesTip">?</button><span class="acordes-tip"
                    id="acordesTip" role="note">${esc(t('acordesTip'))}</span></p>
              <div class="notas" tabindex="0" role="group"
                 aria-label="${esc(t('loQueMasSeNota', { que: cleanName(top) }))}">
              ${top.accords.map(n => {
                const ilus = imagenDeAcorde(n);
                return `
              <span class="nota">
                <span class="nota-img${ilus ? ' has-foto' : ''}" style="--nota-bg:${colorDeNota(n)}">${
                  ilus ? `<img src="${esc(ilus)}" alt="" loading="lazy"
                           onerror="this.closest('.nota-img').classList.remove('has-foto'); this.remove()">` : ''}</span>
                <span class="nota-k">${esc(leible(n, true))}</span>
              </span>`; }).join('')}
              </div>
            </div>` : ''}

            <div class="rate">
              <p class="rate-k">
                <span data-rate-k aria-live="polite">${VOTO_TXT.limpio}</span>
                <button class="rate-edit" type="button" data-act="rate-edit"
                        hidden>${esc(t('votoModificar'))}</button>
              </p>
              <div class="stars" role="group" aria-label="${esc(t('votoValora'))}">
                ${[1, 2, 3, 4, 5].map(n => `
                <button class="star-btn" data-act="rate" data-n="${n}"
                        aria-label="${n} de 5">${ICO.estrella}</button>`).join('')}
              </div>
            </div>

            ${TOTEM ? '' : `<button class="cta" data-act="share">${esc(t('compartirMiMatch'))} <span aria-hidden="true">→</span></button>`}
          </section>

          <section class="face face-b" aria-hidden="true"><div class="face-scroll">
            <p class="face-k">${esc(t('porQueEsteYNoOtro'))}</p>
            ${breakdownBody(top)}
          </div></section>
        </div>
      </div>
      <!-- Los dos secundarios se apilan aqui, del mismo tamaño que el de
           compartir. Asi la columna gana alto y "Consiguelo en Cache" se
           queda solo a la izquierda, a la altura del ultimo. -->
      <button class="cta-sec flip-btn" data-act="flip" aria-expanded="false"
              aria-controls="flipCard">${ICO.girar}${esc(t('porQueEste'))}</button>
      <button class="cta-sec" data-act="reset">${ICO.girar}${esc(t('hacerOtroMatch'))}</button>
      </div>
    </div>


    ${otras.length ? `
    <section class="otras rise" style="--i:3" aria-labelledby="otrasK">
      <p class="eyebrow" id="otrasK">${esc(t('tambienTeQuedan'))}</p>
      <p class="otras-nota">${esc(t('otrasNota'))}</p>
      <div class="otras-fila">
        ${(() => { const dichos = new Set(); return otras.map(o => `
        <button class="otra" data-act="promote" data-sku="${esc(o.sku)}">
          <span class="otra-foto${o.image ? ' has-photo' : ''}">
            ${o.image
              ? `<img src="${esc(o.image)}" alt="" loading="lazy"
                   onerror="this.closest('.otra-foto').classList.remove('has-photo'); this.remove()">`
              : `<span class="otra-sin">${esc(initials(o))}</span>`}
          </span>
          <span class="otra-marca">${esc(o.brand)}${marcaVitrina(o)}${marcaAgotado(o)}</span>
          <span class="otra-nombre">${esc(cleanName(o))}</span>
          <span class="otra-pie">
            <b>${o.score}%</b>
            <em>${esc(leible(distingue(o, top, dichos), true))}</em>
          </span>
        </button>`).join(''); })()}
      </div>
    </section>` : ''}

    <!-- Segunda capa: el universo de referencia. Lo que el perfil pide y no
         tenemos en tienda. Se pinta cuando llega data/fragrantica.json, que
         carga aparte para no retrasar el resultado. -->
    ${faltantes()}

    <!--  Volver a una pregunta, al final del todo: quien llega hasta aqui ya
          vio el match, las alternativas y lo que no tenemos. Si nada le
          convencio, esto es lo siguiente que quiere. -->
    ${breadcrumb()}

    <!--  Que se sepa que la pagina sigue. En las pruebas con clientes nadie
          se dio cuenta de que habia mas perfumes debajo del pliegue: la
          composicion acaba justo en el borde de la ventana y no deja ninguna
          pista. Dice CUANTOS hay, no un "desliza" generico, y se va en
          cuanto la persona baja. -->
    ${hayMas ? `<button class="hay-mas" data-act="bajar" aria-label="${esc(t('verOtras'))}">
      <span>${esc(t('otrosQueQuedan', { n: hayMas }))}</span>
      ${ICO.abajo}
    </button>` : ''}
`;

  // El catalogo de referencia llega tarde a proposito. Cuando esta, se
  // repinta el resultado en modo swap para que aparezcan sus dos bloques sin
  // que la pantalla entera vuelva a animarse.
  if (!FRA && !fraCargando) {
    cargarFragrantica().then(() => {
      // track:false — es la MISMA pantalla completandose, no otro intento.
      if (state.step === 11 && FRA && FRA.length) {
        renderResult(state.shown, { swap: true, track: false });
      }
    });
  }

  // En un cambio de respuesta se reanima la tarjeta y nada mas: el resto de
  // la pantalla ya estaba ahi y volver a montarla entera se siente como una
  // recarga.
  el.resultBody.classList.toggle('is-swap', !!opts.swap);
  if (opts.swap) {
    // Solo el CONTENIDO entra en animacion, no los paneles. Animando `.final`
    // entero se movian tambien las dos tarjetas y parecia que cambiaba la
    // pantalla, cuando lo unico que cambia es el perfume. Los paneles se
    // quedan quietos y por dentro se releva la foto y la ficha.
    // `.final-shot` no existe desde el rediseño: la clase es `.post-shot`.
    // La foto que desborda se excluye porque trae su propia animacion y
    // `swapIn` le pisaria la escala.
    replay(el.resultBody.querySelector('.shot-frasco img'), 'swap-in');
    const face = el.resultBody.querySelector('.face-a');
    if (face) [...face.children].forEach(n => replay(n, 'swap-in'));
  }

  anotarMatch(top);
  restaurarVoto(top);

  const scoreNode = document.getElementById('scoreNum');
  if (scoreNode) countUp(scoreNode, top.score);

  //  Se mide tres veces a proposito. La primera pasada corre con la maqueta
  //  todavia sin asentar —la columna aun no tiene su ancho final— y ahi no
  //  cabe nada, asi que el nombre se quedaba en el 55% de su cuerpo. La
  //  segunda, dos fotogramas despues, ya mide sobre la maqueta real. La
  //  tercera espera a que la tipografia este cargada, porque con la de
  //  respaldo el texto ocupa otro ancho.
  //  El aviso de "hay mas abajo" se retira en cuanto la persona baja: ya
  //  cumplio, y dejarlo fijo estorbaria el resto del recorrido.
  if (!window.__avisoScroll) {
    window.__avisoScroll = true;
    const mirar = () => raiz().classList.toggle('ya-bajo', window.scrollY - inicioDelMatch() > 60);
    addEventListener('scroll', mirar, { passive: true });
    mirar();
  }

  ajustarMezcla();
  ajustarTitular();
  requestAnimationFrame(() => requestAnimationFrame(ajustarTitular));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustarTitular);

  // Nadie sabe que la tarjeta gira hasta que gira una vez. El boton se mueve
  // dos veces y se calla: un bucle infinito pasa de invitacion a ruido.
  // 1,8s es lo justo para que la cuenta del porcentaje (900ms) y la cascada
  // de entrada hayan terminado. Antes de eso el empujon compite con ellas y
  // se lee como un fallo, no como una invitacion.
  clearTimeout(empujon);
  empujon = setTimeout(() => {
    const b = el.resultBody.querySelector('.flip-btn');
    const card = el.resultBody.querySelector('.flip');
    if (!b || !card || card.classList.contains('is-flipped')) return;
    b.classList.add('nudge');
    card.classList.add('is-nudging');
    // Las dos animaciones duran 1,15s y se repiten dos veces. Al terminar se
    // quitan las clases: si se quedaran puestas, un repintado posterior no
    // volveria a dispararlas.
    setTimeout(() => {
      b.classList.remove('nudge');
      card.classList.remove('is-nudging');
    }, 2400);
  }, 1800);

  armarComentario();
  armarFeedback();

  renderProfile();
  syncUrl();
}

/* ------------------------------------------------------------ feedback --- */

let tipTimer = null;
/**  Retira el globo. Lo define armarFeedback() y lo llama el boton de
 *   comentar: es lo unico que lo hace desaparecer. */
let quitarTip = () => {};

/*  APAGADO.
 *
 *  En Safari el globo rompe la pagina: se va la escala y la vista se queda
 *  encogida. Es un elemento `position: fixed` que se coloca midiendo, y en
 *  Safari el viewport visual no coincide con el de maqueta —cambia al hacer
 *  scroll, al aparecer el teclado, al gesto de pellizcar—, asi que la caja
 *  puede acabar fuera del ancho y el navegador responde alejando el zoom.
 *
 *  Se apaga entero en vez de parchearlo a ciegas: no tengo un Safari donde
 *  reproducirlo, y dejar puesto algo que estropea la pantalla en un navegador
 *  que no puedo probar es peor que quedarse sin la pista.
 *
 *  Para volver a encenderlo: poner esto en true. El codigo de abajo se queda
 *  entero y funcionando; lo que haya que arreglar antes es que el globo no
 *  dependa de coordenadas de ventana —colgarlo de la barra con position
 *  absolute, dentro del flujo— que es justo lo que Safari no lleva mal.
 *
 *  El halo del boton se queda encendido a solas, en app.css: sin globo, es lo
 *  unico que distingue el icono de comentar de los tres que son adorno. */
const GLOBO_FEEDBACK = false;

/**
 * El globo de "Deja tu feedback".
 *
 * Aparece cuando la maqueta deja de moverse y no se va solo: lo retira el
 * boton de comentar, que es cuando ya cumplio.
 */
function armarFeedback() {
  if (!GLOBO_FEEDBACK) return;

  const tip = document.getElementById('fbTip');
  const btn = el.resultBody.querySelector('.post-coment');
  if (!tip || !btn) return;

  clearTimeout(tipTimer);

  // Si ya comento en esta pasada, no se le vuelve a pedir.
  if (comentado) return;

  /**
   * Coloca el globo, en coordenadas de ventana.
   *
   * Es `position: fixed`, asi que no existe un "encima de la barra" que el CSS
   * pueda resolver solo: hay que medir y situar. Y rehacerlo en cada scroll,
   * porque la tarjeta se mueve y el globo no.
   *
   * DOS anclajes distintos, y esa es la correccion:
   *
   *   - En horizontal manda el ICONO, para que la punta caiga sobre el. La
   *     punta esta dibujada abajo a la izquierda, en 7/44 del viewBox.
   *   - En vertical manda la BARRA entera, no el icono. Colgandolo del icono
   *     el globo acababa montado sobre la fila de iconos y tapaba justo lo que
   *     queria señalar. Ahora se apoya por encima del borde de la barra, con
   *     un hueco de por medio.
   */
  const GAP = 2;   // pegado a la barra: la flecha tiene que llegar al icono

  const colocar = () => {
    const b = btn.getBoundingClientRect();
    const barra = btn.closest('.post-bar');
    const cajaBarra = barra ? barra.getBoundingClientRect() : b;
    const flecha = tip.querySelector('.fb-tip-flecha');
    // getBoundingClientRect y no offsetWidth: la flecha es un <svg> y
    // offsetWidth solo existe en HTMLElement. Daba NaN, el left salia invalido
    // y el navegador se quedaba con el del CSS sin avisar de nada.
    /*  Las tres medidas se toman SIN la animacion puesta —la clase .entra se
     *  añade despues— porque getBoundingClientRect devuelve la caja ya
     *  transformada. Midiendo a mitad del vaiven, el globo se colocaba
     *  respecto de una posicion falsa y luego corregia: parte del baile. */
    const anchoFlecha = flecha ? flecha.getBoundingClientRect().width : 0;
    const caja = tip.getBoundingClientRect();

    /*  Si el icono no esta a la vista, el globo se esconde en vez de quedarse
     *  clavado en el borde: fijo a la ventana, un globo que señala a algo que
     *  no esta en pantalla es una flecha apuntando a nada. Vuelve solo en
     *  cuanto el icono reaparece. */
    if (b.bottom < 8 || b.top > innerHeight - 8) {
      tip.style.visibility = 'hidden';
      return;
    }
    tip.style.visibility = '';

    /*  El desplazamiento a la derecha va en fracciones del ICONO, no en
     *  pixeles: el icono se mide en cqw y cambia de tamaño con la tarjeta, asi
     *  que un numero fijo se veria bien en un movil y torcido en otro.
     *
     *  Con la punta justo en el centro, el globo quedaba pegado al borde
     *  izquierdo de la barra. Medio icono la corre lo suficiente para que
     *  respire, y la punta cae en el BORDE DERECHO del icono: un poco mas y
     *  apuntaria al hueco que queda hasta el siguiente. */
    const CORRIDA = b.width * 0.5;
    const izq = b.left + b.width / 2 - anchoFlecha * 7 / 44 + CORRIDA;
    // Que no se salga por la derecha en un telefono estrecho.
    const tope = innerWidth - caja.width - 8;
    tip.style.left = Math.max(8, Math.min(izq, tope)) + 'px';

    /*  Lo que se cuadra contra la barra es el GLOBO, no la caja entera. La
     *  flecha es mas alta y cuelga por debajo de el: eso es lo que le permite
     *  bajar hasta el icono sin que el texto se meta en la fila. Midiendo la
     *  caja entera, el texto subia tanto como la flecha y la punta se quedaba
     *  a media altura, señalando la foto. */
    const globo = tip.querySelector('.fb-tip-txt');
    const altoGlobo = globo ? globo.getBoundingClientRect().height : caja.height;
    tip.style.top = Math.max(4, cajaBarra.top - altoGlobo - GAP) + 'px';
  };

  /*  El globo NO se va solo: ni por tiempo ni porque la persona toque o mueva
   *  algo. Es la unica pista de que ahi se puede dejar feedback, y yendose a
   *  los pocos segundos se la perdia justo quien estaba leyendo el resultado
   *  con calma. Lo retira una sola cosa: tocar el boton de comentar, que es
   *  cuando ya cumplio.
   *
   *  Lo unico que se escucha es el scroll, y no para cerrarlo sino para
   *  recolocarlo: esta fijo a la ventana y el icono al que señala se mueve. */

  /*  Recolocar como mucho una vez por fotograma. Sin esto, el scroll dispara
   *  colocar() decenas de veces por segundo y cada una fuerza un calculo de
   *  maqueta: el globo iba a tirones detras del dedo. */
  let pedido = 0;
  const recolocar = () => {
    if (pedido) return;
    pedido = requestAnimationFrame(() => { pedido = 0; colocar(); });
  };

  const siguen = ['scroll', 'resize'];

  /*  La barra tambien se mueve sola: las fotos de la tarjeta van con
   *  loading="lazy" y al entrar empujan la maqueta hacia abajo. Sin vigilar
   *  eso, el globo quedaba colocado contra una barra que ya no estaba ahi y
   *  habia que esperar a un scroll para que se corrigiera. */
  const vigia = typeof ResizeObserver === 'function'
    ? new ResizeObserver(recolocar)
    : null;

  quitarTip = () => {
    clearTimeout(tipTimer);
    siguen.forEach(e => window.removeEventListener(e, recolocar, { passive: true, capture: true }));
    if (vigia) vigia.disconnect();
    if (tip.hidden) return;
    tip.classList.add('se-va');
    setTimeout(() => { tip.hidden = true; }, 400);
    btn.classList.remove('is-vivo');
  };

  tipTimer = setTimeout(() => {
    /*  El orden importa: desplegar invisible, medir, colocar y SOLO entonces
     *  enseñar y animar. Al reves, el globo aparecia donde lo deja el CSS,
     *  luego saltaba a su sitio y encima lo hacia con la animacion puesta
     *  —que mueve la caja y falsea la medida—. Eso, todo junto, es lo que se
     *  veia como que bailaba antes de quedarse quieto.
     *
     *  Con visibility:hidden el elemento ocupa y mide igual que si se viera,
     *  que es justo lo que hace falta para situarlo sin enseñarlo. */
    tip.classList.remove('entra', 'se-va');
    tip.style.visibility = 'hidden';
    tip.hidden = false;

    /*  Y se espera a que la maqueta se pare antes de enseñarlo.
     *
     *  Las fotos de la tarjeta van con loading="lazy": entran de una en una y
     *  cada una empuja la barra hacia abajo. Enseñando el globo al segundo
     *  exacto, aparecia y acto seguido recorria 39px persiguiendo a la barra.
     *  Eso era el baile, no la animacion.
     *
     *  Asi que se vigila la barra fotograma a fotograma y solo se enseña
     *  cuando lleva un cuarto de segundo sin moverse. Con tope de 2,5 s: si
     *  algo sigue cambiando —un GIF, una foto que no termina— mas vale
     *  enseñarlo aunque tiemble un poco que no enseñarlo nunca. */
    const barraRef = btn.closest('.post-bar');
    const limite = performance.now() + 2500;
    let ultimo = null, quietoDesde = 0;

    const cuandoPare = () => {
      const y = barraRef ? barraRef.getBoundingClientRect().top : 0;
      const ahora = performance.now();
      if (y !== ultimo) { ultimo = y; quietoDesde = ahora; }

      if (ahora - quietoDesde < 250 && ahora < limite) {
        requestAnimationFrame(cuandoPare);
        return;
      }
      colocar();
      tip.classList.add('entra');
      btn.classList.add('is-vivo');
      trackEvent('feedback_tip');
    };
    requestAnimationFrame(cuandoPare);

    siguen.forEach(e => window.addEventListener(e, recolocar, { passive: true, capture: true }));
    const barra = btn.closest('.post-bar');
    if (vigia && barra) { vigia.observe(barra); vigia.observe(document.body); }
  }, 1000);
}

/**
 * Conecta el campo de comentario.
 *
 * Se engancha en CADA render del resultado, porque la barra se vuelve a pintar
 * entera cada vez. Empieza plegado: el hueco de la barra se queda vacio hasta
 * que la persona toca el boton de comentar, que es lo que pide el globo.
 */
function armarComentario() {
  const form = document.getElementById('comentForm');
  const input = document.getElementById('comentInput');
  const send = document.getElementById('comentSend');
  if (!form || !input || !send) return;

  input.addEventListener('input', () => {
    send.classList.toggle('listo', !!input.value.trim());
  });
  form.addEventListener('submit', enviarComentario);
}

/**
 * Despliega el campo dentro de la barra y retira el globo.
 *
 * Es el unico camino a las dos cosas: el campo no existe hasta que se pide, y
 * el globo no se va hasta que se pide. Asi la barra esta limpia mientras nadie
 * quiere comentar, y la pista sigue ahi para el que todavia no la ha visto.
 */
function abrirComentario() {
  const form = document.getElementById('comentForm');
  const input = document.getElementById('comentInput');

  quitarTip();
  if (!form || !input) return;

  if (form.hidden) {
    form.hidden = false;
    trackEvent('comentario_abrir');
  }
  input.focus();
}

/** Ya comento en esta pasada: ni globo ni segunda peticion. */
let comentado = false;

async function enviarComentario(e) {
  e.preventDefault();
  const form = document.getElementById('comentForm');
  const input = document.getElementById('comentInput');
  const eco = document.getElementById('comentEco');
  const texto = input.value.trim();
  if (!texto) return;

  /*  El boton es un icono: tocarle el textContent le borraria el SVG y se
   *  quedaria vacio para siempre. Mientras va, se apaga y basta. */
  const send = form.querySelector('.coment-send');
  send.disabled = true;
  input.disabled = true;

  const top = state.shown?.[0];
  const ok = await trackComment({
    texto,
    match_client_id: matchClientId,
    top_sku: top?.sku ?? null,
    top_name: top ? cleanName(top) : null,
    top_brand: top?.brand ?? null
  });

  eco.hidden = false;

  if (ok) {
    /*  Se dice lo que paso de verdad: dar las gracias por algo que no se
     *  guardo es la peor version de esto.
     *
     *  El campo se queda donde esta, vacio y apagado. Ocultarlo dejaria un
     *  hueco en mitad de la barra, que es justo lo que se arreglo al meterlo
     *  dentro. */
    comentado = true;
    input.value = '';
    input.placeholder = 'Comentario enviado';
    send.classList.remove('listo');
    eco.className = 'coment-eco';
    eco.textContent = t('comentarioGracias');
    trackEvent('comentario_enviado', { payload: { largo: texto.length } });
  } else {
    send.disabled = false;
    input.disabled = false;
    eco.className = 'coment-eco mal';
    eco.textContent = t('comentarioFallo');
  }
}

/** Sube una alternativa al puesto principal fijandola como preferida. */
/**
 * Sube una alternativa al primer puesto.
 *
 * Antes solo reescribia la tarjeta principal y dejaba la lista de
 * alternativas intacta: el perfume que estaba arriba desaparecia de la
 * pantalla y no habia forma de volver a el, mientras el que acababas de
 * subir seguia listado abajo. Ahora se repinta el resultado entero con el
 * orden nuevo, asi que el anterior baja a las alternativas.
 */
function promote(sku) {
  const list = state.shown.length ? state.shown : engine.rank(state.answers, 4);
  const i = list.findIndex(p => p.sku === sku);
  if (i < 1) return;
  trackEvent('promote', {
    option_value: sku,
    payload: {
      desde_posicion: i + 1,
      dejaba_arriba: list[0]?.sku ?? null,
      nombre: cleanName(list[i])
    }
  });
  const reordered = [list[i], ...list.filter((_, j) => j !== i)];
  // `swap`: subir una alternativa cambia la tarjeta, no la pantalla. Sin esto
  // se relanzaba la cascada entera -- titulo incluido -- y parecia que la
  // pagina se recargaba cada vez que tocabas una de las otras opciones.
  renderResult(reordered, { swap: true, track: 'promote' });

  //  Subir una propuesta sin mover la pagina deja a quien la toco mirando la
  //  banda de abajo, no el resultado que acaba de pedir.
  //
  //  Va DESPUES de repintar, no antes: lanzado antes, el cambio de contenido
  //  le cambia el alto a la pagina en mitad del recorrido y el desplazamiento
  //  suave se queda donde estaba.
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  //  En la tienda "arriba" es donde empieza el Match, no el header.
  window.scrollTo({ top: Math.max(0, inicioDelMatch() - tapaArriba()), behavior: quieto ? 'auto' : 'smooth' });
}

/**
 * Aviso honesto cuando el catalogo no cubre lo pedido.
 *
 * Se muestra solo si de verdad pasa: si pediste diseñador y parte del top
 * son arabes. El catalogo tiene 28 de diseñador contra 118 arabes, asi que
 * completar el top con arabes que cumplen el resto del perfil es lo
 * correcto, pero hay que decirlo.
 */
function headsUp(list, a) {
  if (!a.school || a.school === 'none') return '';
  const ajenos = list.filter(p => p.school && p.school !== a.school).length;
  if (!ajenos) return '';

  /*  Dos formas de cada escuela, porque la frase las usa en dos sitios que no
   *  concuerdan igual:
   *
   *    `pedido` modifica a "seleccion" y va SIEMPRE en singular.
   *    `otros`  va detras de un numero y concuerda con el.
   *
   *  Con una sola forma salia "Nuestra seleccion ARABES es mas reducida" y
   *  "completamos con uno ARABES". */
  const pidioDisenador = a.school === 'designer';
  const uno = ajenos === 1;
  const pedido = t(pidioDisenador ? 'escDisenadorSing' : 'escArabeSing');
  const otros  = pidioDisenador
    ? t(uno ? 'escArabeSing' : 'escArabePlur')
    : t(uno ? 'escDisenadorSing' : 'escDisenadorPlur');

  /*  La frase entera cambia segun cuantos sean, no solo la cifra: el verbo y
   *  el demostrativo van con ellos ("que cumple" / "que cumplen"), y cuando
   *  son todos ya no se "completa" nada, se dice lo que hay. */
  const clave = uno ? 'escuelaUno'
              : ajenos === list.length ? 'escuelaTodos'
              : 'escuelaVarios';

  return `<p class="heads-up">${t(clave, { pedido, cuantos: ajenos, otros })}</p>`;
}

/* --------------------------------------------------------------- voto ---- */

/*  La fila de estrellas tiene cuatro estados y el texto de arriba es quien
 *  los cuenta. Antes solo se pintaban las estrellas y se mandaba el voto sin
 *  mirar la respuesta: si la base lo rechazaba, la pantalla se quedaba igual
 *  de contenta y la persona creia haber votado. Por eso "guardada" no se
 *  escribe hasta que el POST vuelve bien. */
const VOTO_TXT = {
  limpio:    t('votoLimpio'),
  guardando: t('votoGuardando'),
  guardado:  t('votoGuardado'),
  fallo:     t('votoFallo')
};

/* La ultima fila mandada, para que "Reintentar" no tenga que reconstruirla. */
let votoUltimo = null;
/* Que nota se esta intentando guardar y de que perfume. Se pasa a `votos`
   cuando el servidor dice que si, no antes. */
let votoPendiente = null;

/**
 * Lo que ya voto esta persona, por perfume: sku -> { estrellas, matchId }.
 *
 * Va por PERFUME y no por resultado. La pantalla del resultado se vuelve a
 * montar entera cada vez que se cambia una respuesta o se asciende una
 * alternativa, y cada montaje abria un match nuevo: se votaba un perfume, se
 * miraba otro, se volvia al primero y las estrellas estaban en blanco otra
 * vez. Peor, el voto de vuelta entraba como un segundo voto del mismo
 * perfume en la misma pasada.
 *
 * Guardando el match_client_id con el que se voto, la revisita reescribe
 * AQUEL voto en vez de abrir otro, y en la base sigue habiendo uno.
 *
 * En sessionStorage para que aguante una recarga: la pasada es la pestaña.
 */
/**
 * Lo que esta persona ya vio y voto, por PERFUME: sku -> { matchId, estrellas }.
 *
 * `matchId` se apunta al PINTAR el resultado, no al votar. Esa es la parte
 * que fallaba: se apuntaba al votar, asi que si el mapa se perdia por lo que
 * fuera, el siguiente voto del MISMO perfume salia con un match nuevo y
 * entraba como una fila mas. De ahi los tres votos del mismo perfume en el
 * panel. Apuntandolo al pintar, todos los votos de un perfume dentro de una
 * pasada van contra el mismo match, y el indice unico de cm_votes obliga a
 * que sean uno solo: el primer POST lo crea y los demas devuelven 23505 y se
 * convierten en UPDATE.
 *
 * Va por perfume y no por resultado porque la pantalla se monta entera cada
 * vez que se cambia una respuesta o se asciende una alternativa.
 *
 * En localStorage, colgado del id de sesion: si la sesion caduca —10 minutos
 * quieta— o entra otra persona, estos votos ya no son suyos y se tiran solos.
 */
const VOTOS_LLAVE = 'cm_votos';
const votos = new Map();

function cargarVotos() {
  votos.clear();
  try {
    const g = JSON.parse(localStorage.getItem(VOTOS_LLAVE) || 'null');
    if (!g || g.sid !== trackSid()) return;      // otra pasada: no son suyos
    for (const [sku, v] of Object.entries(g.votos || {})) votos.set(sku, v);
  } catch { /* modo privado: los votos no sobreviven a la recarga */ }
}

function guardarVotos() {
  try {
    localStorage.setItem(VOTOS_LLAVE, JSON.stringify({
      sid: trackSid(), votos: Object.fromEntries(votos)
    }));
  } catch { /* modo privado */ }
}

/**
 * Ata este perfume al match con el que se esta pintando, si no lo estaba ya.
 *
 * Solo la PRIMERA vez: si se vuelve a el mas tarde, conserva el match del
 * principio, que es contra el que ya se voto.
 */
function anotarMatch(top) {
  if (!top?.sku || !matchClientId) return;
  const v = votos.get(top.sku);
  // Si ya tiene match Y huella, no se toca. Sin huella se rellena: es una
  // entrada guardada por una version anterior, y sin ella cada recarga
  // volveria a registrar el match.
  if (v?.matchId && v.codigo) return;
  // `codigo` es la huella de las respuestas con las que salio este perfume.
  // Si luego cambian, el resultado ya no es el mismo y si toca registrarlo.
  votos.set(top.sku, {
    matchId: v?.matchId || matchClientId,
    estrellas: v?.estrellas ?? null,
    codigo: encode()
  });
  guardarVotos();
}

/**
 * El match con el que ya se registro ESTE mismo resultado, o null.
 *
 * Mismo perfume Y mismas respuestas. Lo segundo importa: si se cambia una
 * respuesta y vuelve a ganar el mismo perfume, es otra recomendacion —otra
 * afinidad, otros motivos— y esa si hay que guardarla.
 */
function mismoResultado(top) {
  const v = top?.sku ? votos.get(top.sku) : null;
  return v?.matchId && v.codigo === encode() ? v.matchId : null;
}

/**
 * Deja la fila de valoracion en uno de los cuatro estados.
 *
 * Votado = bloqueado: si no, un roce vuelve a votar y el upsert reescribe el
 * voto bueno. Se bloquea con `disabled` y no con `pointer-events`, para que
 * tampoco se llegue con el teclado y el lector de pantalla lo anuncie.
 */
function estadoVoto(fase) {
  const k   = el.resultBody.querySelector('[data-rate-k]');
  const grp = el.resultBody.querySelector('.stars');
  if (!k || !grp) return;

  k.textContent = VOTO_TXT[fase];
  grp.classList.toggle('is-rated', fase !== 'limpio');
  grp.querySelectorAll('.star-btn').forEach(s => { s.disabled = fase !== 'limpio'; });

  const ed = el.resultBody.querySelector('.rate-edit');
  if (!ed) return;
  // Mientras guarda no se ofrece salida: todavia no hay nada que modificar.
  ed.hidden = fase === 'limpio' || fase === 'guardando';
  ed.textContent  = t(fase === 'fallo' ? 'votoReintentar' : 'votoModificar');
  ed.dataset.act  = fase === 'fallo' ? 'rate-retry' : 'rate-edit';
}

/** Registra la nota elegida y la manda. */
function votar(n) {
  const top = state.shown?.[0];
  el.resultBody.querySelectorAll('.star-btn')
    .forEach((s, i) => s.classList.toggle('is-on', i < n));

  /* El numero de estrellas iba en un campo `value` que trackEvent no conoce,
     asi que se descartaba en silencio. Ahora va en payload, y ademas a su
     propia tabla. */
  trackEvent('rating', {
    option_value: top?.sku ?? null,
    option_label: top ? cleanName(top) : null,
    payload: { estrellas: n, afinidad: top?.score ?? null }
  });

  /* Contra el match que se anoto al pintar este perfume, no contra el de
     ahora: es lo que hace que el segundo voto sea un UPDATE y no otra fila. */
  const previo = top?.sku ? votos.get(top.sku) : null;
  votoUltimo = {
    match_client_id: previo?.matchId || matchClientId,
    stars: n,
    top_sku: top?.sku ?? null,
    top_name: top ? cleanName(top) : null,
    top_brand: top?.brand ?? null,
    top_score: top?.score ?? null,
    top_price: top?.salePrice ?? null,
    answers: { ...state.answers },
    ms_to_vote: resultadoT0 ? Date.now() - resultadoT0 : null
  };
  if (top?.sku) {
    /*  Se apunta el match, pero NO las estrellas: esas solo cuando el
     *  servidor confirme. Guardarlas aqui era la razon de que la pantalla
     *  dijera "Votación guardada" con la nota nueva mientras el panel seguia
     *  con la vieja: el mapa recordaba lo que la persona QUISO votar, no lo
     *  que se llego a guardar, y al volver a la pantalla lo pintaba como
     *  bueno.
     *
     *  Se conserva `codigo`: perderlo hacia que la primera recarga despues
     *  de votar no reconociera la pantalla y registrara un match de mas. */
    votos.set(top.sku, { ...previo, matchId: votoUltimo.match_client_id });
    guardarVotos();
    votoPendiente = { sku: top.sku, estrellas: n };
  }
  enviarVoto();
}

/**
 * Deja la fila de valoracion como estaba para el perfume que se acaba de
 * pintar. Sin esto, cada repintado la devolvia a cero.
 */
function restaurarVoto(top) {
  const v = top?.sku ? votos.get(top.sku) : null;
  if (!v || v.estrellas == null) { votoUltimo = null; return; }
  el.resultBody.querySelectorAll('.star-btn')
    .forEach((s, i) => s.classList.toggle('is-on', i < v.estrellas));
  estadoVoto('guardado');
  // Por si le da a "Reintentar" sin haber votado de nuevo en este montaje.
  votoUltimo = { ...votoUltimo, match_client_id: v.matchId, stars: v.estrellas };
}

/**
 * Manda `votoUltimo` y deja el texto en lo que haya pasado de verdad.
 *
 * Las estrellas se apuntan en `votos` **solo si el servidor las acepto**. Asi
 * lo que se recuerda es lo que hay en la base, no lo que se intento: si se
 * vuelve a esta pantalla despues de un fallo, sale la ultima nota confirmada
 * y no una que no existe.
 */
function enviarVoto() {
  if (!votoUltimo) return;
  estadoVoto('guardando');
  Promise.resolve(trackVote(votoUltimo))
    .then(ok => {
      if (ok && votoPendiente) {
        const v = votos.get(votoPendiente.sku) || {};
        votos.set(votoPendiente.sku, { ...v, estrellas: votoPendiente.estrellas });
        guardarVotos();
      }
      estadoVoto(ok ? 'guardado' : 'fallo');
    })
    .catch(() => estadoVoto('fallo'));
}


/* -------------------------------------------------------------- share ---- */

/**
 * Codifica las respuestas en la URL para que un resultado sea compartible
 * y reconstruible: es lo que hace que el SEO y la retencion funcionen.
 *
 * Formato: `digitos.mascara.texto`
 *   - un digito por pregunta de opcion unica, en orden
 *   - mascara en base36 con las notas elegidas
 *
 * Se deriva de QUESTIONS en vez de fijar el numero de preguntas, para que
 * agregar o quitar una no rompa los enlaces.
 */
function encode() {
  let code = '';
  let mask = 0;

  for (const q of QUESTIONS) {
    if (q.multi) {
      const picked = Array.isArray(state.answers[q.key]) ? state.answers[q.key] : [];
      q.options.forEach((o, i) => { if (picked.includes(o.value)) mask |= (1 << i); });
      continue;
    }
    const idx = q.options.findIndex(o => o.value === state.answers[q.key]);
    code += idx < 0 ? '-' : String(idx);
  }

  return code + '.' + mask.toString(36);
}

/**
 * Reconstruye las respuestas desde el codigo.
 * `requirePerson` distingue un enlace de resultado (necesita el filtro duro)
 * de retomar el flujo a medias, donde todavia puede faltar.
 */
function decodeInto(code, requirePerson) {
  const [digits, maskStr] = String(code).split('.');
  if (!digits) return false;

  const single = QUESTIONS.filter(q => !q.multi);
  if (requirePerson && digits.length < single.length) return false;

  const a = {};
  single.forEach((q, i) => {
    const ch = digits[i];
    if (!ch || ch === '-') return;
    /*  `legacy` traduce los indices de cuando la pregunta tenia otras
     *  opciones. Sin esto, quitar una opcion cambia en silencio lo que
     *  reconstruye cada enlace ya compartido. */
    /*  `legacyPorLargo` hace lo mismo cuando lo que cambio fue cuantas
     *  preguntas habia: los enlaces de ocho cifras son de antes de juntar
     *  estela y concentracion. */
    const viejo = q.legacyPorLargo?.[digits.length];
    const v = viejo ? viejo[Number(ch)]
            : q.legacy ? q.legacy[Number(ch)] : q.options[Number(ch)]?.value;
    if (v) a[q.key] = v;
  });

  const mask = parseInt(maskStr || '0', 36) || 0;
  const multi = QUESTIONS.find(q => q.multi);
  if (multi) {
    const picked = multi.options.filter((o, i) => mask & (1 << i)).map(o => o.value);
    if (picked.length || requirePerson) a[multi.key] = picked;
  }

  if (requirePerson && !a.person) return false;   // sin genero no hay resultado
  state.answers = a;
  return true;
}

const decode = code => decodeInto(code, true);
const decodePartial = code => decodeInto(code, false);

function syncUrl() {
  const hash = state.step === 11 ? '#/m/' + encode()
             : state.step === 0  ? ''
             : '#/q/' + state.step + '/' + encode();
  if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname);
}

/**
 * Compartir genera la pieza 1080x1920 y la entrega como imagen.
 *
 * En movil se usa Web Share con archivo, que es lo que abre Instagram,
 * WhatsApp o Fotos. En escritorio no hay soporte para compartir archivos,
 * asi que se descarga el PNG y se copia el enlace al portapapeles.
 */
/**
 * ¿El marco permite compartir?
 *
 * Solo se hace caso a la politica cuando el navegador CONOCE `web-share`.
 * Preguntar por un rasgo que no esta en su lista devuelve `false`, y eso no
 * significa «prohibido» sino «no se de que me hablas»: hay navegadores que
 * comparten perfectamente y no lo tienen registrado. Tomando ese `false` por
 * un no, se saltaba el camino nativo en navegadores donde funcionaba — y la
 * persona acababa en el panel sin forma de mandarlo a WhatsApp.
 *
 * Safari, que no implementa `featurePolicy` en absoluto, cae por el primer
 * return: se intenta y, si no le dejan, `share()` lanza y se cae al panel.
 */
function marcoDejaCompartir() {
  const fp = document.featurePolicy;
  if (!fp || typeof fp.allowsFeature !== 'function') return true;
  try {
    const conocidos = typeof fp.features === 'function' ? fp.features() : null;
    if (conocidos && !conocidos.includes('web-share')) return true;
    return fp.allowsFeature('web-share');
  } catch { return true; }
}

async function share() {
  // El boton grande: el avion de papel de la tarjeta tambien comparte, pero
  // el «Creando…» va en el que tiene texto.
  const btn = () => el.resultBody.querySelector('.cta[data-act="share"]');
  const say = (txt, ms = 2200) => {
    const b = btn();
    if (!b) return;
    b.textContent = txt;
    if (ms) setTimeout(() => { const n = btn(); if (n) n.textContent = t('compartir'); }, ms);
  };

  const list = state.shown.length ? state.shown : engine.rank(state.answers, 4);
  const top = list[0];
  if (!top) return;

  const url = location.origin + location.pathname + '#/m/' + encode();
  trackEvent('share', {
    option_value: top.sku,
    payload: { nombre: cleanName(top), marca: top.brand, url }
  });
  say(t('creando'), 0);

  /*  Lo que se comparte es LA PANTALLA, capturada tal cual: la maqueta de
   *  escritorio en escritorio y la de movil en movil.
   *
   *  Antes era una composicion aparte de 1080x1920, dibujada a canvas contra
   *  una maqueta de referencia. El problema no era como se veia: era que
   *  vivia en paralelo. La pantalla se rediseño y la tarjeta se quedo
   *  diciendo «Tu match perfecto» con estrellas doradas y sin los acordes,
   *  que ya no era lo que la persona acababa de leer. Capturando no hay dos
   *  cosas que mantener a la vez. */
  const nodo = el.resultBody.querySelector('.final') || el.resultBody;
  const movil = innerWidth < 960;
  let blob;
  try {
    // En movil el nodo es estrecho, asi que se sube la escala para que el
    // texto no salga blando al verlo a pantalla completa.
    if (movil) {
      // Formato historia: 360x640 a escala 3 son 1080x1920 exactos.
      const historia = montarHistoria();
      try { blob = await capturar(historia, { escala: 3 }); }
      finally { historia.remove(); }
    } else {
      blob = await capturar(nodo, { escala: 2, relleno: 56, extra: bloqueDeRespuestas() });
    }
  } catch (err) {
    // Suele ser un canvas contaminado: alguna foto no permitio CORS.
    console.error('No se pudo capturar la pantalla:', err);
    if (navigator.clipboard) {
      try { await navigator.clipboard.writeText(url); say(t('enlaceCopiado')); return; } catch {}
    }
    say(t('noSePudoCrear'));
    return;
  }

  const file = new File([blob], 'cache-match.png', { type: 'image/png' });
  // El MISMO mensaje que la barra del panel. Se habia quedado con el de antes.
  const text = mensajeDeCompartir(top);

  /*  Web Share solo se intenta si de verdad se puede.
   *
   *  `canShare()` NO mira los permisos del marco: dentro de un iframe sin
   *  `allow="web-share"` responde que si, `share()` falla con NotAllowedError
   *  y el plan B era descargar — que Chrome tambien bloquea en un iframe de
   *  otro dominio. Entre las dos cosas, tocar Compartir no hacia nada. Es el
   *  caso del embed de la tienda, medido: allowsFeature('web-share') es
   *  false y lo unico concedido es clipboard-write. */
  /*  Se INTENTA siempre que exista `navigator.share`.
   *
   *  Antes hacia falta ademas `navigator.canShare`, y eso dejaba fuera a
   *  medio mundo: Safari tiene `share` desde hace años pero `canShare` solo
   *  desde la 16.4. En un iPhone algo mayor se saltaba el camino nativo
   *  aunque hubiera funcionado, y la persona acababa en el panel con solo
   *  «guardar» y «copiar». Si no se puede, `share()` lanza y se cae al panel:
   *  probar no cuesta nada, no probar cuesta la funcion entera. */
  const permitido = marcoDejaCompartir();
  const puede = navigator.canShare ? navigator.canShare({ files: [file] }) : true;
  /*  Solo en pantallas tactiles. En escritorio Chrome y Safari de Mac
   *  tambien tienen `navigator.share`, y en vez del panel con la imagen para
   *  guardarla abrian la hoja de compartir del sistema (o se quedaba en
   *  «Creando…» esperandola). En el celular si: es la que manda la imagen a
   *  WhatsApp o Instagram. */
  const tactil = matchMedia('(pointer: coarse)').matches;

  if (permitido && navigator.share && puede && tactil) {
    try {
      /*  Este es el UNICO camino que manda la imagen y el texto juntos.
       *
       *  `wa.me` y los demas enlaces de compartir solo llevan texto: ninguna
       *  red acepta que le adjunten un archivo por URL. Con Web Share se abre
       *  la hoja del sistema y ahi WhatsApp recibe las dos cosas.
       *
       *  Requiere que el marco lo permita. El iframe de la tienda lleva
       *  `allow="clipboard-write"` y le falta `web-share`, asi que hoy este
       *  camino no se toma y se cae al panel. Añadirlo alli es lo unico que
       *  hace falta para que la imagen viaje con el mensaje.
       *
       *  Sin `url` aparte: los enlaces ya van dentro del texto y algunas apps
       *  los pegaban dos veces. */
      await navigator.share({ files: [file], text });
      say(t('compartir'), 0);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') { say(t('compartir'), 0); return; }
      // Cualquier otro fallo cae al panel, que funciona en todas partes.
    }
  }

  mostrarTarjeta(blob, url, top);
  say(t('compartir'), 0);
}

/**
 * Monta la pieza 1080x1920 para compartir desde el movil.
 *
 * La pantalla de movil NO cabe en formato historia y no es cuestion de
 * recortar: medido a 342 de ancho, el objetivo son 608 de alto y quitando el
 * titular, el «Consíguelo en Caché», el parrafo Y los acordes todavia quedan
 * 761. Lo unico que cabria es quitar la foto, que es justo lo que se comparte.
 *
 * Asi que se COMPONE con las mismas piezas: la foto con su tira de notas, el
 * nombre, la afinidad, los acordes y las respuestas. No es la tarjeta
 * dibujada a mano de antes: aqui se clonan los nodos de verdad de la pantalla
 * y se dejan dentro del documento, asi que las hojas de estilo les siguen
 * aplicando y no pueden decir una cosa distinta de la que se acaba de leer.
 *
 * Se monta fuera de la vista y lo borra quien lo llama.
 */
function montarHistoria() {
  const cuerpo = el.resultBody;
  const top = state.shown?.[0];
  const otras = (state.shown || []).slice(1, 4);

  const caja = document.createElement('div');
  caja.id = 'historiaBanco';
  /*  360x640 son 1080x1920 a escala 3. Alto FIJO y reparto con flex: la pieza
   *  es 9:16 con el perfume que sea y con el nombre de largo que sea. */
  caja.style.cssText = 'position:fixed;left:-99999px;top:0;width:360px;height:640px;'
    + 'box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;'
    + 'background:#f2efe6;font-family:Inter,sans-serif;';

  /* ---- cabecera del post: el avatar con la marca y el nombre de la cuenta */
  const cab = document.createElement('div');
  cab.style.cssText = 'flex:none;display:flex;align-items:center;gap:9px;'
    + 'padding:13px 16px;background:#fff;';
  /*  El avatar se CLONA del de la pantalla, no se construye.
   *
   *  La marca la pinta un `::before` enmascarado, y un `<img>` con el SVG no
   *  vale: metido a mano no llega a rasterizarse. Clonando el elemento de
   *  verdad, `pintarMascaras()` de captura.js lo reconoce —lee el
   *  pseudo-elemento del original y le cuelga el SVG ya coloreado— que es el
   *  mismo camino por el que sale bien en escritorio. */
  const ava = cuerpo.querySelector('.post-ava');
  if (ava) {
    const copia = ava.cloneNode(true);
    copia.style.cssText = 'width:30px;height:30px;flex:none;';
    cab.appendChild(copia);
  }
  const quien = document.createElement('span');
  quien.style.cssText = 'display:block;line-height:1.15;';
  quien.innerHTML = `
    <b style="display:block;font-size:.75rem;font-weight:600;color:#1c1a18;">cacheperfumes</b>
    <small style="display:block;font-size:.625rem;color:#6f6a63;">${esc(t('tuMatch'))}</small>`;
  cab.appendChild(quien);
  caja.appendChild(cab);

  /* ---- la foto, a sangre, con la tira de notas ------------------------- */
  const marco = document.createElement('div');
  marco.style.cssText = 'flex:none;position:relative;width:360px;'
    + 'overflow:hidden;background:#fff;';

  if (top?.image) {
    /*  Colocado EXACTAMENTE como los tres frascos de abajo: caja
     *  `position:relative`, imagen `position:absolute` con left/top/width/
     *  height en pixeles. Nada de flex, nada de `transform`, nada de `auto`.
     *
     *  Es la tercera vuelta sobre lo mismo y la leccion ya esta clara: en el
     *  movil de la tienda solo sobrevive lo que va con numeros. Con `auto` la
     *  imagen salia de tamaño cero; con `transform` se iba fuera del recorte;
     *  centrando con flex tampoco aparecia. Los de abajo siempre salieron
     *  bien, y son los unicos que estaban puestos asi desde el principio.
     *
     *  La proporcion se saca del frasco que ya esta en pantalla; si todavia
     *  no cargo, se usa 3:4, que es la de casi todas las fotos del catalogo. */
    const vivo = cuerpo.querySelector('.shot-frasco img');
    const frasco = document.createElement('img');
    frasco.src = top.image;
    frasco.alt = '';
    /*  El TAMAÑO se decide abajo, cuando ya se sabe cuanto mide el marco.
     *  Ponerlo aqui con un alto fijo lo cortaba: el marco encoge cuando la
     *  descripcion es larga, y el frasco se quedaba con su alto de antes. */
    frasco.dataset.w = String(vivo?.naturalWidth || 3);
    frasco.dataset.h = String(vivo?.naturalHeight || 4);
    frasco.style.cssText = 'position:absolute;object-fit:contain;'
      + 'mix-blend-mode:normal;display:block;';
    marco.appendChild(frasco);
  }

  const tira = document.createElement('div');
  tira.style.cssText = 'position:absolute;left:13px;top:11px;display:flex;'
    + 'flex-direction:column;gap:6px;';
  [...cuerpo.querySelectorAll('.shot-nota')].slice(0, 4).forEach(n => {
    const src = n.querySelector('img')?.getAttribute('src');
    const etq = n.querySelector('b')?.textContent || '';
    if (!src) return;
    const pieza = document.createElement('div');
    pieza.style.cssText = 'position:relative;width:52px;height:45px;'
      + 'border-radius:8px;overflow:hidden;';
    pieza.innerHTML = `<img src="${esc(src)}" alt="" style="width:100%;height:100%;`
      + `object-fit:cover;display:block;">`
      + `<b style="position:absolute;left:4px;bottom:3px;right:3px;color:#fff;`
      + `font-size:.375rem;font-weight:700;letter-spacing:.04em;`
      + `text-transform:uppercase;line-height:1.1;`
      + `text-shadow:0 1px 3px rgba(0,0,0,.55);">${esc(etq)}</b>`;
    tira.appendChild(pieza);
  });
  marco.appendChild(tira);
  caja.appendChild(marco);

  /* ---- el texto -------------------------------------------------------- */
  const texto = document.createElement('div');
  /*  `overflow:hidden` aqui es la red: si un perfume trae mas texto del
   *  previsto, lo de abajo se recorta en vez de montarse encima. Pasaba con
   *  cuatro acordes: el rotulo «También te quedan» caia sobre las etiquetas. */
  texto.style.cssText = 'flex:none;display:flex;flex-direction:column;'
    + 'gap:10px;padding:14px 18px 13px;';

  const cabecera = document.createElement('div');
  cabecera.style.cssText = 'flex:none;';
  cabecera.innerHTML = `
    <p style="margin:0;font-size:.5313rem;font-weight:500;letter-spacing:.12em;
              text-transform:uppercase;color:#9a958c;">${esc(top?.brand || '')}</p>
    <p style="margin:.1rem 0 0;font-size:1.3rem;line-height:1.02;font-weight:800;
              letter-spacing:-.02em;color:#1c1a18;">${esc(cleanName(top || {}))}</p>
    <p style="margin:.2rem 0 0;display:flex;align-items:baseline;gap:.35rem;">
      <b style="font-size:1.05rem;font-weight:800;color:#1c1a18;">${top?.score ?? ''}%</b>
      <span style="font-size:.6875rem;color:#6f6a63;">de afinidad</span>
    </p>`;
  texto.appendChild(cabecera);

  // La descripcion: la MISMA frase que se leyo en pantalla.
  const dicho = (cuerpo.querySelector('.advice')?.textContent || '').trim();
  if (dicho) {
    const desc = document.createElement('p');
    desc.style.cssText = 'flex:none;margin:0;font-size:.6563rem;line-height:1.42;'
      + 'color:#3d3a36;';
    desc.textContent = dicho;
    texto.appendChild(desc);
  }

  /* ---- los acordes, con sus ilustraciones ------------------------------
   *
   *  Van entre dos separadores flexibles: lo que sobre de alto se reparte por
   *  igual ARRIBA y ABAJO de esta fila, asi que los acordes quedan centrados
   *  en el hueco en vez de pegados al parrafo con todo el aire debajo. Sin
   *  esto, un perfume con la descripcion de dos lineas dejaba un claro enorme
   *  en un solo sitio y la pieza se veia descolgada. */
  const acs = (top?.accords || []).slice(0, 4);
  if (acs.length) {
    const fila = document.createElement('div');
    fila.style.cssText = 'flex:none;display:flex;gap:13px;';
    fila.innerHTML = acs.map(a => {
      const img = imagenDeAcorde(a);
      return `<span style="display:flex;flex-direction:column;align-items:center;gap:3px;">
        <span style="width:50px;height:50px;border-radius:50%;overflow:hidden;display:block;
                     background:${colorDeNota(a)};">${
          img ? `<img src="${esc(img)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">` : ''}</span>
        <span style="font-size:.5rem;color:#3d3a36;text-align:center;line-height:1.1;
                     text-transform:capitalize;">${esc(leible(a, true))}</span>
      </span>`;
    }).join('');
    texto.appendChild(fila);
  }

  /* ---- los otros que también le quedan, CON su foto --------------------
   *
   *  Van con foto y no solo con el nombre porque si no quedaba un hueco
   *  blanco enorme entre los acordes y ellos: la pieza mide 640 fijos y el
   *  texto no llegaba a llenarlos. Tres frascos mas llenan el sitio y de paso
   *  enseñan producto, que es de lo que va la imagen. */
  if (otras.length) {
    const mas = document.createElement('div');
    mas.style.cssText = 'flex:none;display:flex;flex-direction:column;gap:6px;';
    mas.innerHTML = `
      <div style="display:flex;gap:8px;">
        ${otras.map(o => `
        <span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
          <span style="display:block;height:72px;border-radius:10px;background:#fff;
                       overflow:hidden;position:relative;">
            ${o.image
              ? `<img src="${esc(o.image)}" alt="" style="position:absolute;inset:6px;
                   width:calc(100% - 12px);height:calc(100% - 12px);object-fit:contain;
                   mix-blend-mode:normal;">`
              : `<span style="position:absolute;inset:0;display:grid;place-items:center;
                   font-size:.8rem;font-weight:700;color:#9a958c;">${esc(initials(o))}</span>`}
          </span>
          <b style="font-size:.5625rem;font-weight:600;color:#1c1a18;line-height:1.15;
                    overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
            >${esc(cleanName(o))}</b>
          <span style="font-size:.5rem;color:#6f6a63;margin-top:-3px;display:block;
                       overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
            >${esc(o.brand)} · ${o.score}%</span>
        </span>`).join('')}
      </div>`;
    texto.appendChild(mas);
  }

  // La marca cierra la pieza: una historia sin firma no se sabe de quien es.
  const firma = document.createElement('p');
  firma.style.cssText = 'flex:none;margin:7px 0 0;text-align:center;'
    + 'font-size:.4688rem;font-weight:600;letter-spacing:.2em;'
    + 'text-transform:uppercase;color:#9a958c;';
  firma.textContent = 'Caché Perfume';
  texto.appendChild(firma);

  caja.appendChild(texto);
  //  Dentro del Match y no en el `body`: los nodos clonados necesitan que
  //  les sigan llegando sus estilos, y en la tienda esos viven en la caja.
  raiz().appendChild(caja);

  /*  El alto de la foto se decide AQUI, midiendo.
   *
   *  Antes el sobrante se repartia con separadores flexibles y quedaba aire
   *  suelto arriba y abajo de los acordes. Ahora el texto ocupa lo que
   *  necesite y **la foto se come todo lo que sobre**: la pieza siempre llena
   *  los 640 y no hay claros. Una descripcion larga encoge la foto; una corta
   *  la agranda, que es lo que se quiere en una historia.
   *
   *  Con topes: por debajo de 170 el frasco se ve ridiculo y por encima de
   *  300 se come el texto. */
  const cabAlto = cab.getBoundingClientRect().height;
  const txtAlto = texto.getBoundingClientRect().height;
  const libre = Math.round(640 - cabAlto - txtAlto);
  const altoFoto = Math.max(180, Math.min(320, libre));
  marco.style.height = altoFoto + 'px';

  /*  El frasco se dimensiona AHORA, contra el marco ya medido: ocupa el 88%
   *  de su alto, asi que crece cuando hay sitio y nunca se sale. Antes tenia
   *  un alto fijo y con la descripcion larga el marco encogia por debajo y lo
   *  cortaba por arriba y por abajo.
   *
   *  A lo ancho se centra en el hueco que deja la TIRA de notas, no en los
   *  360 enteros: la columna de la izquierda lo dejaba escorado. */
  const frasco = marco.querySelector('img[data-w]');
  if (frasco) {
    const TIRA = 13 + 52 + 10;        // margen + ancho de la pieza + aire
    const libreAncho = 360 - TIRA - 16;
    const w0 = Number(frasco.dataset.w) || 3;
    const h0 = Number(frasco.dataset.h) || 4;
    const k = Math.min(altoFoto * 0.88 / h0, libreAncho / w0);
    const aw = Math.max(1, Math.round(w0 * k));
    const ah = Math.max(1, Math.round(h0 * k));
    frasco.width = aw;
    frasco.height = ah;
    frasco.style.width = aw + 'px';
    frasco.style.height = ah + 'px';
    frasco.style.left = Math.round(TIRA + (360 - TIRA - aw) / 2) + 'px';
    frasco.style.top = Math.round((altoFoto - ah) / 2) + 'px';
  }
  return caja;
}

/**
 * «Lo que nos dijiste»: las respuestas, para la IMAGEN y solo para la imagen.
 *
 * En pantalla no hace falta —la persona acaba de contestarlas y las tiene en
 * los chips de arriba— pero en una imagen que va a ver alguien de fuera es lo
 * que le da sentido al porcentaje: sin ellas, un «87% de afinidad» no dice
 * con que encaja. Y de paso llena el hueco que quedaba bajo los acordes.
 *
 * Los estilos van EN LINEA porque este bloque se añade al clon despues de
 * copiar los estilos calculados: dentro del SVG no hay hojas de estilo y sin
 * esto saldria sin maquetar.
 */
function bloqueDeRespuestas() {
  const filas = QUESTIONS
    .filter(q => !q.multi && state.answers[q.key])
    .map(q => {
      const v = LABELS[state.answers[q.key]] || state.answers[q.key];
      // Mayuscula SOLO en la primera letra. Con `text-transform: capitalize`
      // salia "Día A Día" y "Fresco Y Limpio", con las preposiciones en alto.
      return [DIMENSION_LABELS[q.key] || q.key, v.charAt(0).toUpperCase() + v.slice(1)];
    });
  if (!filas.length) return null;

  const caja = document.createElement('div');
  caja.style.cssText = 'margin-top:1.75rem;font-family:Inter,sans-serif;';
  caja.innerHTML = `
    <p style="margin:0 0 .85rem;font-size:.6875rem;font-weight:500;
              letter-spacing:.18em;text-transform:uppercase;color:#9a958c;">
      ${esc(t('historiaDijiste'))}</p>
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
                gap:.5rem 1.5rem;">
      ${filas.map(([k, v]) => `
      <div style="display:flex;flex-direction:column;gap:.1rem;min-width:0;
                  border-top:1px solid rgba(28,26,24,.12);padding-top:.45rem;">
        <span style="font-size:.625rem;font-weight:500;letter-spacing:.12em;
                     text-transform:uppercase;color:#9a958c;">${esc(k)}</span>
        <span style="font-size:.9375rem;font-weight:500;color:#1c1a18;">${esc(v)}</span>
      </div>`).join('')}
    </div>`;
  return caja;
}

/**
 * Enseña la imagen del resultado para guardarla o compartirla a mano.
 *
 * Es la salida que funciona en todos los sitios: en escritorio se descarga
 * con el boton, y en movil se manteniene pulsada la imagen, que es el gesto
 * que la gente ya conoce para guardar una foto. Sobre todo, funciona DENTRO
 * de un iframe, donde Web Share y las descargas automaticas estan cerradas.
 */
/*  Donde entra la gente al test. Es la pagina de la tienda, no la del
 *  despliegue: el enlace que se comparte tiene que llevar a Caché, que es
 *  donde se vende, y no a cach-match.vercel.app. */
const URL_MATCH = 'https://www.cacheperfume.com/pages/match';

/**
 * El mensaje que sale al compartir.
 *
 * Lleva el perfume por su nombre y, cuando lo tiene, su enlace directo a la
 * ficha de la tienda: es lo que convierte el match en una venta. 113 de los
 * 122 del catalogo tienen ficha propia; los otros nueve se quedan sin esa
 * frase en vez de mandar a una pagina que no existe.
 */
function mensajeDeCompartir(top) {
  const nombre = top ? cleanName(top) : null;
  if (!nombre) return t('mensajeSinNombre', { url: URL_MATCH });
  const ficha = top.url ? t('mensajeConFicha', { ficha: top.url }) : '';
  return t('mensaje', { nombre, ficha, url: URL_MATCH });
}

function mostrarTarjeta(blob, url, top) {
  cerrarTarjeta();
  const src = URL.createObjectURL(blob);
  const destino = top?.url || URL_MATCH;

  /*  Aqui NO hay botones de redes, y es a proposito.
   *
   *  Los habia —WhatsApp, X, Facebook— hechos con sus enlaces de compartir
   *  (`wa.me` y compañia), y todos tienen el mismo techo: **llevan texto y
   *  direcciones, nunca un archivo**. Ninguna red admite adjuntos por URL. Asi
   *  que tocar el icono de WhatsApp mandaba el mensaje sin la pieza, que es
   *  justo lo que la gente esperaba que fuera con el.
   *
   *  Un boton que promete compartir y manda media cosa es peor que no
   *  tenerlo. Lo unico que envia imagen y texto JUNTOS es la hoja del sistema
   *  (`navigator.share` con archivos), asi que el panel ofrece eso y, cuando
   *  el marco lo bloquea, la forma de llegar a ello. Lo demas son dos
   *  utilidades que no prometen nada: guardar la imagen y copiar el enlace. */
  /*  `puedeNativo` es una APUESTA, no un dato.
   *
   *  Safari en iPhone no implementa `document.featurePolicy`, asi que dentro
   *  de un iframe que bloquea `web-share` no hay forma de saberlo de
   *  antemano: `canShare()` dice que si y solo se descubre al intentarlo,
   *  cuando `share()` lanza NotAllowedError. Y ese es justo el caso de la
   *  tienda en un iPhone.
   *
   *  Por eso se ofrece el boton igual y, si falla, se cambia por el rodeo en
   *  vez de dejar a la persona con un error y sin salida. */
  const enMarco = window.self !== window.top;
  /*  Basta con que exista `navigator.share`. `canShare` solo se consulta si
   *  esta, y como veto: no como requisito. Ver la nota de share(). */
  const puedeNativo = !!(navigator.share
    && (!navigator.canShare
        || navigator.canShare({ files: [new File([blob], 'x.png', { type: 'image/png' })] }))
    && marcoDejaCompartir());

  const caja = document.createElement('div');
  caja.className = 'tarjeta-lienzo';
  caja.id = 'tarjetaLienzo';
  caja.setAttribute('role', 'dialog');
  caja.setAttribute('aria-modal', 'true');
  caja.setAttribute('aria-label', t('compartirListo'));
  caja.innerHTML = `
    <button class="tarjeta-x" data-act="cerrar-tarjeta" aria-label="${esc(t('cerrar'))}">
      ${SVG('<path d="M18 6 6 18M6 6l12 12"/>')}
    </button>
    <div class="tarjeta-caja">
      <img class="tarjeta-img" src="${src}" alt="${esc(t('compartirAlt'))}">
      <div class="compartir-top">
        ${puedeNativo
          ? `<button class="cta compartir-ppal" type="button" data-act="nativo">
               ${esc(t('compartirConImagen'))}</button>`
          : enMarco
            ? `<a class="cta compartir-ppal" href="${esc(location.href)}"
                  target="_blank" rel="noopener" data-act="aparte">
                 ${esc(t('enviarConImagen'))}</a>`
            : ''}
        <p class="compartir-nota">${puedeNativo || enMarco
          ? t('compartirJunto')
          : t('compartirAdjunta')}</p>
      </div>
      <div class="compartir-mas">
        <a class="cta-sec" href="${src}" download="cache-match.png"
           data-act="bajar">${REDES.bajar}${esc(t('guardarImagen'))}</a>
        <button class="cta-sec" type="button" data-act="copiar">
          ${REDES.enlace}${esc(t('copiarEnlace'))}</button>
      </div>
      <p class="compartir-eco" id="compartirEco" role="status"></p>
    </div>`;
  raiz().appendChild(caja);
  //  En el `body` tambien: es lo que bloquea el scroll de la pagina detras.
  document.body.classList.add('con-tarjeta');
  raiz().classList.add('con-tarjeta');
  requestAnimationFrame(() => caja.classList.add('is-open'));

  /*  Los botones se atan aqui y no en la delegacion de `resultBody`: este
   *  panel cuelga de `body`, asi que los clics nunca pasarian por alli. */
  const eco = caja.querySelector('#compartirEco');
  const decir = txt => { eco.textContent = txt; };

  caja.querySelector('[data-act="cerrar-tarjeta"]').addEventListener('click', cerrarTarjeta);
  caja.addEventListener('click', e => { if (e.target === caja) cerrarTarjeta(); });

  caja.querySelector('[data-act="nativo"]')?.addEventListener('click', async e => {
    /*  El boton se guarda ANTES del await: pasado el `await`, el evento ya se
     *  reciclo y `e.currentTarget` es null. Sin esto el reemplazo no ocurria y
     *  la persona se quedaba mirando un boton que no hacia nada. */
    const boton = e.currentTarget;
    const file = new File([blob], 'cache-match.png', { type: 'image/png' });
    try {
      await navigator.share({ files: [file], text: mensajeDeCompartir(top) });
      trackEvent('share_red', { option_value: 'nativo' });
      cerrarTarjeta();
    } catch (err) {
      if (!err || err.name === 'AbortError') return;   // lo cerro la persona
      /*  Fallo de verdad. Si estamos dentro de un marco, casi seguro es que
       *  no le dejan: se cambia el boton por el que abre aparte, donde si
       *  funciona. Dejar un mensaje de error y nada mas es un callejon. */
      if (enMarco) {
        const a = document.createElement('a');
        a.className = 'cta compartir-ppal';
        a.href = location.href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.dataset.act = 'aparte';
        a.textContent = t('enviarConImagen');
        a.addEventListener('click', () => trackEvent('share_abrir_aparte'));
        boton.replaceWith(a);
        decir(t('compartirAparte'));
      } else {
        boton.remove();
        decir(t('compartirSinArchivos'));
      }
      trackEvent('share_nativo_bloqueado');
    }
  });

  caja.querySelector('[data-act="aparte"]')?.addEventListener('click',
    () => trackEvent('share_abrir_aparte'));

  caja.querySelector('[data-act="bajar"]').addEventListener('click', () => {
    decir(t('imagenGuardada'));
    trackEvent('share_red', { option_value: 'bajar' });
  });

  caja.querySelector('[data-act="copiar"]').addEventListener('click', () => {
    navigator.clipboard?.writeText(destino)
      .then(() => decir(t('enlaceCopiado')))
      .catch(() => decir(t('noSePudoCopiar')));
    trackEvent('share_red', { option_value: 'enlace' });
  });

  /*  Con ?debug=1 el panel dice QUE VE el navegador.
   *
   *  Cuando alguien reporta «no me sale nada para WhatsApp» no hay forma de
   *  saber si le falta `share`, si `canShare` dice que no, si el marco lo
   *  bloquea o si es un navegador incrustado —el de Instagram o el de
   *  WhatsApp— que no lo trae. Esto lo responde en una linea desde su propio
   *  telefono, sin tener que reproducirlo. */
  if (new URLSearchParams(location.search).has('debug')) {
    const fp = document.featurePolicy;
    const dx = document.createElement('p');
    dx.className = 'compartir-nota';
    dx.style.opacity = '.9';
    dx.textContent = 'share:' + (typeof navigator.share)
      + ' · canShare:' + (typeof navigator.canShare)
      + ' · archivos:' + (navigator.canShare
          ? navigator.canShare({ files: [new File([blob], 'x.png', { type: 'image/png' })] })
          : '?')
      + ' · policy:' + (fp ? fp.allowsFeature('web-share') : 'no existe')
      + ' · marco:' + enMarco
      + ' · ' + (navigator.userAgent.match(/(FBAV|FBAN|Instagram|Line|WhatsApp|GSA)/) || ['normal'])[0];
    caja.querySelector('.tarjeta-caja').appendChild(dx);
  }

  caja.querySelector('.tarjeta-x').focus();
  trackEvent('share_panel', { option_value: 'abierto' });
}

/**
 * El plano de la tienda con la vitrina del perfume encendida (mapa.js).
 *
 * Mismo esquema que el panel de compartir: cuelga de la raiz, bloquea el
 * scroll de detras y se cierra con la X, tocando fuera, con Escape o cuando
 * el tótem vuelve solo a la portada.
 */
function abrirMapa(v, perfume, sinStock) {
  cerrarMapa();
  const caja = document.createElement('div');
  caja.className = 'mapa-lienzo';
  caja.id = 'mapaLienzo';
  caja.setAttribute('role', 'dialog');
  caja.setAttribute('aria-modal', 'true');
  caja.setAttribute('aria-label', t('vitrina', { v }));
  caja.innerHTML = `
    <button class="tarjeta-x" data-act="cerrar-mapa" aria-label="${esc(t('cerrar'))}">
      ${SVG('<path d="M18 6 6 18M6 6l12 12"/>')}
    </button>
    <div class="mapa-caja">
      ${mapaPanel(v, perfume, sinStock, { llevar: true })}
      <button class="cta mapa-listo" type="button" data-act="cerrar-mapa">${esc(t('mapaListo'))}</button>
    </div>`;
  raiz().appendChild(caja);
  document.body.classList.add('con-tarjeta');
  raiz().classList.add('con-tarjeta');
  requestAnimationFrame(() => caja.classList.add('is-open'));
  caja.addEventListener('click', e => {
    if (e.target === caja || e.target.closest('[data-act="cerrar-mapa"]')) cerrarMapa();
  });
  caja.querySelector('.tarjeta-x').focus();
  trackEvent('mapa', { option_value: v });
  ponerQr(caja, v, perfume, sinStock);
}

/*  El QR para llevarse el plano en el celular (llevar.js). Llega un momento
 *  despues que el plano: hay que pedirle el enlace a Supabase. Si no
 *  contesta, el hueco se queda escondido y no pasa nada mas.
 *
 *  Volver a abrir el plano del mismo perfume reusa el enlace mientras le
 *  queden al menos 10 minutos: cada apertura no tiene que ser un registro. */
let ultimoLlevar = null;

/*  Lo que la pagina del celular enseña del match: la foto y la ficha del
 *  principal y las otras tres. Con direcciones completas: dentro de la
 *  tienda las fichas son relativas (tienda.js) y el celular no sabria de
 *  donde. */
function datosLlevar(lista) {
  const completa = u => { try { return u ? new URL(recurso(u), location.href).href : null; } catch { return null; } };
  const [top, ...resto] = lista || [];
  return {
    imagen: completa(top?.image),
    url: completa(top?.url),
    otras: resto.slice(0, 3).map(o => ({
      sku: o.sku, nombre: cleanName(o), marca: o.brand, imagen: completa(o.image),
      url: completa(o.url), vitrina: vitrinaDelProducto(o) || null, agotado: agotado(o)
    }))
  };
}
async function ponerQr(caja, v, perfume, sinStock) {
  const hueco = caja.querySelector('.mapa-llevar');
  if (!hueco) return;
  const top = state.shown[0];
  const clave = [trackSid(), v, top?.sku].join('|');
  try {
    let token;
    if (ultimoLlevar && ultimoLlevar.clave === clave && Date.now() - ultimoLlevar.en < (LLEVAR_MIN - 10) * 60000) {
      token = ultimoLlevar.token;
    } else {
      let totem = null;
      try { totem = localStorage.getItem('cm_totem'); } catch { /* modo privado */ }
      token = await crearLlevar({ sesion: trackSid(), totem, vitrina: v, sku: top?.sku,
                                  perfume, marca: top?.brand, agotado: sinStock,
                                  datos: datosLlevar(state.shown) });
      ultimoLlevar = { clave, token, en: Date.now() };
    }
    const svg = await qrSvg(enlaceLlevar(token));
    if (!caja.isConnected) return;
    hueco.innerHTML = `
      <div class="mapa-qr">${svg}</div>
      <div class="mapa-llevar-txt">
        <p class="mapa-llevar-titulo">${esc(t('mapaLlevar'))}</p>
        <p class="mapa-llevar-ayuda">${esc(t('mapaLlevarAyuda', { min: LLEVAR_MIN }))}</p>
      </div>`;
    hueco.hidden = false;
    trackEvent('mapa_qr', { option_value: v });
  } catch (e) {
    console.warn('[mapa] sin QR:', e.message);
  }
}

function cerrarMapa() {
  const n = document.getElementById('mapaLienzo');
  if (!n) return;
  n.remove();
  document.body.classList.remove('con-tarjeta');
  raiz().classList.remove('con-tarjeta');
}

function cerrarTarjeta() {
  const n = document.getElementById('tarjetaLienzo');
  if (!n) return;
  const img = n.querySelector('.tarjeta-img');
  if (img && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  n.remove();
  document.body.classList.remove('con-tarjeta');
  raiz().classList.remove('con-tarjeta');
}

/* --------------------------------------------------------------- eventos -- */

/** El aviso de abajo en el tótem, cuando algo querria sacarte del Match. */
function avisoTotem(texto) {
  let n = raiz().querySelector('.totem-aviso');
  if (!n) {
    n = document.createElement('p');
    n.className = 'totem-aviso';
    n.setAttribute('role', 'status');
    raiz().appendChild(n);
  }
  n.textContent = texto;
  n.classList.add('is-on');
  clearTimeout(avisoTotem.t);
  avisoTotem.t = setTimeout(() => n.classList.remove('is-on'), 3500);
}

function armarTotem() {
  // Ningun enlace saca del Match: ni la ficha, ni Fragrantica, ni la tienda.
  raiz().addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || a.hasAttribute('download')) return;
    e.preventDefault();
    e.stopPropagation();
    avisoTotem(t('pideloAdentroAyuda'));
  }, true);

  // Vuelta sola a la portada. Cuenta cualquier toque, tecla o scroll.
  let ultimo = Date.now();
  const toque = () => { ultimo = Date.now(); };
  ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(ev =>
    document.addEventListener(ev, toque, { passive: true, capture: true }));
  setInterval(() => {
    if (!el.heroView.hidden || Date.now() - ultimo < TOTEM_QUIETO_MS) return;
    trackEvent('totem_reinicio', { step: state.step });
    cerrarTarjeta();
    cerrarMapa();
    reset();
    ultimo = Date.now();
  }, 5000);
}

function bind() {
  if (TOTEM) armarTotem();
  el.startBtn.addEventListener('click', start);
  el.backBtn.addEventListener('click', back);
  el.skipBtn.addEventListener('click', skip);
  el.confirmBtn.addEventListener('click', advance);

  el.pills.addEventListener('click', e => {
    const badge = e.target.closest('[data-act="hint"]');
    if (badge) {
      e.stopPropagation();
      toggleHint(badge);
      return;
    }
    const b = e.target.closest('.pill');
    if (b) pick(b.dataset.key, b.dataset.value, b.dataset.multi === '1');
  });

  el.resultBody.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'reset') reset();
    if (b.dataset.act === 'share') share();
    if (b.dataset.act === 'mapa') abrirMapa(b.dataset.vitrina, b.dataset.perfume, b.dataset.agotado === '1');
    if (b.dataset.act === 'promote') promote(b.dataset.sku);
    // El badge es un <a>: solo se registra, no se intercepta la navegacion.
    if (b.dataset.act === 'shop') trackEvent('shop_click', { option_value: b.dataset.sku });
    if (b.dataset.act === 'fra') trackEvent('fra_click', { option_value: b.dataset.sku });
    if (b.dataset.act === 'flip') {
      const card = el.resultBody.querySelector('.flip');
      const vuelta = card.classList.toggle('is-flipped');
      b.setAttribute('aria-expanded', vuelta ? 'true' : 'false');
      const etiqueta = b.lastChild;   // el nodo de texto, no el icono
      etiqueta.nodeValue = vuelta ? t('volver') : t('porQueEste');
      b.classList.remove('nudge');
      card.classList.remove('is-nudging', 'is-peek');
      clearTimeout(empujon);
      // La cara oculta no debe ser alcanzable con el tabulador ni leida por
      // un lector de pantalla: sin esto el foco se va a un texto invisible.
      card.querySelector('.face-a').setAttribute('aria-hidden', vuelta ? 'true' : 'false');
      card.querySelector('.face-b').setAttribute('aria-hidden', vuelta ? 'false' : 'true');
      // `top` es local a renderResult: aqui el ganador se lee del estado.
      if (vuelta) trackEvent('por_que', { option_value: state.shown?.[0]?.sku ?? null });
    }
    if (b.dataset.act === 'bajar') {
      const destino = el.resultBody.querySelector('.otras');
      if (destino) {
        // Se oculta ya, sin esperar al evento de scroll: quien lo toca esta
        // pidiendo bajar, asi que el aviso ya cumplio.
        raiz().classList.add('ya-bajo');
        const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
        destino.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
      }
    }
    if (b.dataset.act === 'comentar')   abrirComentario();
    if (b.dataset.act === 'rate')       votar(Number(b.dataset.n));
    if (b.dataset.act === 'rate-edit')  estadoVoto('limpio');
    if (b.dataset.act === 'rate-retry') enviarVoto();
    if (b.dataset.act === 'expand') {
      // Abrir una alternativa no la elige: solo muestra su ficha. Elegirla es
      // el boton que aparece dentro, que sigue llamando a promote().
      const card = b.closest('.pick');
      const abierto = card.classList.toggle('is-open');
      b.setAttribute('aria-expanded', abierto ? 'true' : 'false');
      if (abierto) trackEvent('pick_expand', { option_value: b.dataset.sku });
    }
    if (b.dataset.act === 'goto') {
      // Editar una respuesta no es rehacer el test: se vuelve a esa pregunta
      // y, en cuanto conteste, se regresa directo al resultado.
      state.editing = true;
      state.step = Number(b.dataset.step);
      const kEdit = QUESTIONS[state.step - 1]?.key;
      const vEdit = kEdit ? state.answers[kEdit] : null;
      trackEvent('edit_answer', {
        step: state.step,
        question_key: kEdit || null,
        // option_value es text: una multi-seleccion se aplana.
        option_value: Array.isArray(vEdit) ? vEdit.join(',') : (vEdit ?? null)
      });
      transition('back', renderQuestion);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    // El panel de compartir se cierra primero: esta por encima de todo.
    if (document.getElementById('tarjetaLienzo')) { cerrarTarjeta(); return; }
    if (document.getElementById('mapaLienzo')) { cerrarMapa(); return; }
    if (state.step > 0) back();
  });
}

/* ----------------------------------------------------------------- boot --- */

/**
 * Lo poco del HTML que no se puede duplicar como la portada.
 *
 * El titulo de la pestana, los `aria-label` de la barra y el boton de
 * multi-seleccion no admiten dos versiones a la vez: no son texto visible que
 * el CSS pueda esconder. Se escriben aqui, y en espanol no se toca ninguno
 * porque el HTML ya trae lo correcto.
 *
 * Tambien se monta el selector: ensena el idioma CONTRARIO al activo, que es
 * lo que el visitante viene a buscar. Aparece siempre, tambien en espanol:
 * quien entra desde la tienda inglesa y no lee espanol necesita verlo, y
 * quien no lo necesita no lo mira.
 */
function idiomaEnLaPagina() {
  if (IDIOMA !== 'es') {
    document.title = t('tituloPagina', { n: QUESTIONS.length });
    const d = document.querySelector('meta[name="description"]');
    if (d) d.setAttribute('content', t('metaDescripcion'));
    if (el.backBtn) el.backBtn.setAttribute('aria-label', t('volver'));
    if (el.track)   el.track.setAttribute('aria-label', t('progreso'));
    if (el.skipBtn) el.skipBtn.textContent = t('saltar');
    if (el.confirmBtn) el.confirmBtn.textContent = t('verMiMatch');
  }

  const b = el.langBtn;
  if (!b) return;
  const otro = IDIOMA === 'en' ? 'es' : 'en';
  b.textContent = t('idiomaOtro');
  b.setAttribute('aria-label', t('idiomaCambiar'));
  b.setAttribute('lang', otro);
  b.hidden = false;
  b.addEventListener('click', () => {
    trackEvent('idioma_cambiado', { payload: { de: IDIOMA, a: otro } });
    cambiarIdioma(otro);
  });
}

async function boot() {
  if (SHOPIFY) {
    medirAlto();
    addEventListener('resize', medirAlto, { passive: true });
  }
  cache();
  bind();
  idiomaEnLaPagina();
  // Si esto es una recarga, la pasada sigue: se recuperan sus votos.
  cargarVotos();

  /*  El numero de preguntas sale de QUESTIONS, que ya esta cargado: se
   *  escribe ANTES del fetch. Puesto despues, la portada se pintaba con el
   *  numero del HTML y saltaba al de verdad cuando volvia la red -- el
   *  parpadeo se veia siempre, porque el HTML solo acierta mientras nadie
   *  agregue ni quite una pregunta. El HTML lleva el valor correcto igual,
   *  para que el primer pintado ya sea el bueno. */
  /*  Solo los del idioma activo. La portada lleva las dos versiones en el
   *  HTML y el CSS esconde la que no toca, pero escondida sigue estando: sin
   *  este filtro, el titular español oculto acababa diciendo "Eight
   *  preguntas". No se ve, y por eso mismo nadie lo habria notado. */
  const mio = IDIOMA === 'en' ? '.solo-es' : '.solo-en';
  document.querySelectorAll('[data-question-word]').forEach(n => {
    if (n.closest(mio)) return;
    const val = numero(QUESTIONS.length, n.hasAttribute('data-cap'));
    if (n.textContent !== val) n.textContent = val;
  });

  const res = await fetch(recurso('data/catalog.json'));
  const data = await res.json();
  data.products.forEach(p => { if (p.image) p.image = recurso(p.image); });
  engine.loadCatalog(data.products);

  /*  En la tienda, el catalogo se pone al dia con lo que hay ahora mismo:
   *  agotados, precios, lo que se quito y lo que entro nuevo. Va en segundo
   *  plano y no frena la portada; el resultado lo espera un momento (ver
   *  `esperarTienda`). Si falla, se sigue con el catalogo tal cual. */
  if (SHOPIFY) {
    tiendaPendiente = true;
    tiendaLista = sincronizarConTienda(data, SHOPIFY)
      .then(productos => { if (productos) engine.loadCatalog(productos); })
      .catch(e => console.warn('[tienda]', e))
      .finally(() => { tiendaPendiente = false; });
  }

  /*  Este si depende del catalogo, asi que no puede subir del fetch. El
   *  HTML lo trae sellado por build-catalog.py, y solo se reescribe si
   *  cambio: si no, tocar el nodo repinta y se ve el salto. */
  const total = data.count.toLocaleString('es-MX');
  document.querySelectorAll('[data-catalog-count]')
    .forEach(n => { if (n.textContent !== total) n.textContent = total; });

  // Un enlace compartido reconstruye el resultado sin pasar por el flujo.
  const m = location.hash.match(/^#\/m\/(.+)$/);
  if (m && decode(m[1])) {
    trackEvent('abrir_enlace_compartido');
    await esperarTienda();
    renderResult(null, { track: 'shared_link' });
    return;
  }

  // Recargar a mitad del flujo retoma donde iba, con lo ya contestado.
  const q = location.hash.match(/^#\/q\/(\d+)(?:\/(.+))?$/);
  if (q) {
    const step = Math.max(1, Math.min(QUESTIONS.length, Number(q[1])));
    if (q[2]) { decodePartial(q[2]); limpiarSinCatalogo(); }
    state.step = step;
    renderQuestion();
    return;
  }

  trackEvent('hero_view', { payload: { catalogo: data.count } });
  renderHero();
}

boot();
