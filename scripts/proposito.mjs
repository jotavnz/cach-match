/**
 * ¿Cada pregunta sirve para algo, o es decorado?
 *
 * Una pregunta honesta tiene que pasar cinco pruebas. Este script las corre
 * todas sobre el banco exhaustivo de perfiles, sin muestreo aleatorio:
 *
 *   1. INFLUENCIA     cambiar la respuesta, ¿cambia el resultado?
 *   2. RESPALDO       ¿cuántos perfumes puede cumplir cada opción?
 *   3. ALCANCE        ¿cuántos perfumes distintos llega a ganar cada opción?
 *   4. DISTINCIÓN     ¿dos opciones distintas dan resultados distintos?
 *   5. HONESTIDAD     el ganador, ¿cumple lo que la opción prometió?
 *
 * Y una prueba entre preguntas: si dos miden lo mismo, sobra una.
 */
import fs from 'node:fs';
import { QUESTIONS } from '../assets/js/questions.js';
import * as engine from '../assets/js/engine.js';

const d = JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const perfumes = d.products.filter(p => (p.kind || 'perfume') === 'perfume');
engine.loadCatalog(d.products);

const Q = QUESTIONS.filter(q => !q.multi);
const pct = x => (x * 100).toFixed(0) + '%';

// "no tengo preferencia" y "me da igual" apagan la dimension a proposito: que
// coincidan con las demas opciones es el comportamiento correcto, no un fallo.
const NEUTRAL = { school: 'none', concentration: 'any', style: 'any' };
const esNeutral = (k, v) => NEUTRAL[k] === v;
const o = [];
const say = s => o.push(s);

// ---------------------------------------------------------------- banco ---
function bank() {
  const out = [];
  const rec = (i, acc) => {
    if (i === Q.length) { out.push(acc); return; }
    for (const opt of Q[i].options) rec(i + 1, { ...acc, [Q[i].key]: opt.value });
  };
  rec(0, {});
  return out;
}
const BANK = bank();
const winner = a => { const r = engine.rank(a, 1); return r.length ? r[0].sku : null; };

// cache: el mismo perfil se consulta muchas veces al variar una pregunta
const memo = new Map();
const win = a => {
  const k = Q.map(q => a[q.key]).join('|');
  if (!memo.has(k)) memo.set(k, winner(a));
  return memo.get(k);
};

// ------------------------------------------------- 1,3,4: variar una q ----
/**
 * Agrupa el banco por "todo menos esta pregunta". Cada grupo es el mismo
 * cliente cambiando de opinión en una sola respuesta.
 */
function analizarPregunta(q) {
  const otras = Q.filter(x => x.key !== q.key);
  const grupos = new Map();
  for (const a of BANK) {
    const k = otras.map(x => a[x.key]).join('|');
    if (!grupos.has(k)) grupos.set(k, a);
  }

  let cambia = 0, total = 0;
  const ganadoresPorOpcion = new Map(q.options.map(x => [x.value, new Set()]));
  const coincide = new Map();   // par de opciones -> veces que dan el mismo #1

  for (const base of grupos.values()) {
    const res = {};
    for (const opt of q.options) res[opt.value] = win({ ...base, [q.key]: opt.value });
    const vistos = Object.values(res).filter(Boolean);
    if (!vistos.length) continue;
    total++;
    if (new Set(vistos).size > 1) cambia++;
    for (const opt of q.options) if (res[opt.value]) ganadoresPorOpcion.get(opt.value).add(res[opt.value]);
    for (let i = 0; i < q.options.length; i++)
      for (let j = i + 1; j < q.options.length; j++) {
        const a = q.options[i].value, b = q.options[j].value;
        if (esNeutral(q.key, a) || esNeutral(q.key, b)) continue;
        const k = a + ' / ' + b;
        if (!coincide.has(k)) coincide.set(k, { igual: 0, n: 0 });
        const c = coincide.get(k);
        if (res[a] && res[b]) { c.n++; if (res[a] === res[b]) c.igual++; }
      }
  }
  return { influencia: cambia / total, grupos: total, ganadoresPorOpcion, coincide };
}

// ------------------------------------------------------- 2: respaldo -----
/** Perfumes del catálogo que pueden cumplir cada opción. */
function respaldo(q, valor) {
  const base = { person: 'unisex' };
  return perfumes.filter(p => {
    const a = { ...base, [q.key]: valor };
    return !engine.unmet(p, a).includes(q.key);
  }).length;
}

// ----------------------------------------------------- 5: honestidad -----
function honestidad(q, valor) {
  let ok = 0, n = 0;
  for (const a of BANK) {
    if (a[q.key] !== valor) continue;
    const r = engine.rank(a, 1);
    if (!r.length) continue;
    n++;
    if (!engine.unmet(r[0], a).includes(q.key)) ok++;
  }
  return n ? ok / n : 0;
}

// ============================================================== informe ===
say('¿CADA PREGUNTA SIRVE PARA ALGO?');
say(`banco exhaustivo: ${BANK.length} perfiles · ${perfumes.length} perfumes · sin muestreo`);
say('');

const resumen = [];
for (const q of Q) {
  const r = analizarPregunta(q);
  say('═'.repeat(74));
  say(`${q.key.toUpperCase()}  «${q.title}»`);
  say(`  INFLUENCIA ... ${pct(r.influencia)} de los clientes cambia de perfume al cambiar esta respuesta`);
  say('');
  say('  opción         respaldo    alcance   exclusivos   honestidad');
  const alcances = [];
  for (const opt of q.options) {
    const g = r.ganadoresPorOpcion.get(opt.value);
    const otrosG = new Set();
    for (const [v, s] of r.ganadoresPorOpcion) if (v !== opt.value) for (const x of s) otrosG.add(x);
    const excl = [...g].filter(x => !otrosG.has(x)).length;
    const resp = respaldo(q, opt.value);
    const hon = honestidad(q, opt.value);
    alcances.push({ v: opt.value, label: opt.label, resp, alcance: g.size, excl, hon });
    say(`  ${opt.label.slice(0, 13).padEnd(13)}  ${String(resp).padStart(4)}/${perfumes.length}` +
        `   ${String(g.size).padStart(6)}   ${String(excl).padStart(8)}   ${pct(hon).padStart(9)}`);
  }
  say('');
  say('  ¿se distinguen entre sí? (veces que dos opciones dan el MISMO perfume)');
  for (const [par, c] of [...r.coincide].sort((a, b) => b[1].igual / b[1].n - a[1].igual / a[1].n)) {
    const share = c.igual / c.n;
    const flag = share > .6 ? '  ← casi la misma pregunta' : share > .35 ? '  ← se parecen' : '';
    say(`    ${par.padEnd(26)} ${pct(share).padStart(4)}${flag}`);
  }
  say('');
  resumen.push({ q, ...r, alcances });
}

// --------------------------------------- ¿aporta algo que no den las otras? ---
/**
 * La prueba definitiva de si una pregunta sobra: apagarla y ver si el
 * resultado cambia.
 *
 * No basta con que una pregunta "influya": puede mover el resultado y aun
 * asi ser redundante, si la informacion que aporta ya venia en otras.
 * Aqui se compara el ganador con las 8 preguntas contra el ganador sin esa
 * pregunta. Si casi nunca cambia, el cliente esta contestando de gratis.
 *
 * El solapamiento de vocabulario NO sirve para esto: un perfume fresco es
 * de calor y uno de fiesta proyecta. Esa correlacion es de la perfumeria,
 * no del cuestionario, y penalizarla llevaria a hacer preguntas peores.
 */
say('═'.repeat(74));
say('SI QUITO LA PREGUNTA, ¿CAMBIA EL RESULTADO?');
say('  el ganador con las 8 preguntas, contra el ganador sin esta');
say('');
const aportes = [];
for (const q of Q) {
  let cambia = 0, n = 0;
  for (const a of BANK) {
    const sin = { ...a }; delete sin[q.key];
    const w1 = win(a), w2 = winner(sin);
    if (!w1 || !w2) continue;
    n++;
    if (w1 !== w2) cambia++;
  }
  aportes.push({ key: q.key, aporte: cambia / n });
}
for (const a of aportes.sort((x, y) => y.aporte - x.aporte)) {
  const flag = a.aporte < .25 ? '  ← APORTA POCO' : a.aporte < .4 ? '  ← vigilar' : '';
  say(`  ${a.key.padEnd(15)} ${pct(a.aporte).padStart(4)} de los clientes recibe otro perfume${flag}`);
}
say('');

// ------------------------------------------------------- veredicto -------
say('═'.repeat(74));
say('VEREDICTO POR PREGUNTA');
say('');
for (const r of resumen) {
  const problemas = [];
  const ap = aportes.find(a => a.key === r.q.key).aporte;
  if (r.influencia < .5) problemas.push(`solo mueve el resultado al ${pct(r.influencia)} de los clientes`);
  if (ap < .25) problemas.push(`quitarla solo cambiaria el resultado al ${pct(ap)}: su informacion ya la dan otras`);
  for (const a of r.alcances) {
    if (a.resp < perfumes.length * .08) problemas.push(`«${a.label}» solo tiene ${a.resp} perfumes detrás`);
    if (a.hon < .6) problemas.push(`«${a.label}» se cumple solo el ${pct(a.hon)} de las veces`);
    // Cero exclusivos solo delata un problema si ademas la opcion alcanza
    // poco catalogo: cuando cada opcion llega a 80 de 111 perfumes, no tener
    // exclusivos es aritmetica, no engaño.
    if (a.excl === 0 && a.alcance < perfumes.length * .5)
      problemas.push(`«${a.label}» no lleva a ningún perfume propio`);
  }
  for (const [par, c] of r.coincide) if (c.igual / c.n > .6) problemas.push(`${par} dan lo mismo el ${pct(c.igual / c.n)} de las veces`);
  const estado = problemas.length === 0 ? 'LIMPIA' : problemas.length <= 1 ? 'ACEPTABLE' : 'REVISAR';
  say(`  ${r.q.key.padEnd(14)} ${estado}`);
  for (const p of problemas) say(`      · ${p}`);
}

console.log(o.join('\n'));
