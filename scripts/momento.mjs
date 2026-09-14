/**
 * ¿La pregunta del momento significa algo?
 *
 * Que cambie el perfume no basta: si al pasar de "trabajo" a "noche" te sale
 * otro perfume igual de dulce y de la misma intensidad, la pregunta movio una
 * ficha pero no dijo nada. Aqui se mira QUE cambia, no solo SI cambia.
 */
import fs from 'node:fs';
import { QUESTIONS } from '../assets/js/questions.js';
import * as engine from '../assets/js/engine.js';

const d = JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const perfumes = d.products.filter(p => (p.kind || 'perfume') === 'perfume');
engine.loadCatalog(d.products);
const byS = new Map(perfumes.map(p => [p.sku, p]));

const Q = QUESTIONS.filter(q => !q.multi);
const OCC = Q.find(q => q.key === 'occasion');
const otras = Q.filter(q => q.key !== 'occasion');
const pct = x => (x * 100).toFixed(0) + '%';

// todos los perfiles posibles de las OTRAS siete preguntas
const bases = [];
(function rec(i, acc) {
  if (i === otras.length) { bases.push(acc); return; }
  for (const o of otras[i].options) rec(i + 1, { ...acc, [otras[i].key]: o.value });
})(0, {});

const ESTELA = { soft: 1, medium: 2, strong: 3, intense: 4 };
const perfil = p => ({
  dulce:     p.accords.some(a => ['dulce','gourmand','cremoso','caramelo','vainilla','frutal'].includes(a)),
  sobrio:    p.accords.some(a => ['fresco','citrico','limpio','aromatico','verde','atalcado','acuatico'].includes(a)),
  oscuro:    p.accords.some(a => ['oud','cuero','tabaco','ahumado','incienso','cafe','café','cacao'].includes(a)),
  amaderado: p.accords.some(a => a === 'amaderado'),
  estela:    ESTELA[['soft','medium','strong','intense'].find(e => p.tags.includes(e))] || 2,
});

// ---------------------------------------------------- 1. perfil del ganador
console.log('1 · ¿QUÉ TIPO DE PERFUME TE DA CADA OPCIÓN?');
console.log('   perfil del ganador, promediado sobre los ' + bases.length + ' perfiles restantes\n');
console.log('   opción            dulce   sobrio  oscuro  amaderado   estela media');
const stats = {};
for (const opt of OCC.options) {
  let n = 0, acc = { dulce: 0, sobrio: 0, oscuro: 0, amaderado: 0, estela: 0 };
  for (const b of bases) {
    const r = engine.rank({ ...b, occasion: opt.value }, 1);
    if (!r.length) continue;
    n++;
    const f = perfil(byS.get(r[0].sku));
    for (const k of Object.keys(acc)) acc[k] += f[k] ? (k === 'estela' ? f[k] : 1) : 0;
  }
  stats[opt.value] = { n, ...Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v / n])) };
  const s = stats[opt.value];
  console.log(`   ${opt.label.slice(0,16).padEnd(16)}  ${pct(s.dulce).padStart(5)}   ${pct(s.sobrio).padStart(5)}   ${pct(s.oscuro).padStart(5)}    ${pct(s.amaderado).padStart(6)}      ${s.estela.toFixed(2)}`);
}

// ------------------------------------- 2. al cambiar la respuesta, ¿que cambia?
console.log('\n2 · AL CAMBIAR SOLO ESTA RESPUESTA, ¿QUÉ CAMBIA?');
console.log('   de cada par de opciones: veces que el perfume cambia, y de esas,');
console.log('   veces que ademas cambia de caracter (dulzor, sobriedad u oscuridad)\n');
for (let i = 0; i < OCC.options.length; i++)
  for (let j = i + 1; j < OCC.options.length; j++) {
    const a = OCC.options[i], b = OCC.options[j];
    let n = 0, distinto = 0, otroCaracter = 0;
    for (const base of bases) {
      const ra = engine.rank({ ...base, occasion: a.value }, 1);
      const rb = engine.rank({ ...base, occasion: b.value }, 1);
      if (!ra.length || !rb.length) continue;
      n++;
      if (ra[0].sku === rb[0].sku) continue;
      distinto++;
      const fa = perfil(byS.get(ra[0].sku)), fb = perfil(byS.get(rb[0].sku));
      if (fa.dulce !== fb.dulce || fa.sobrio !== fb.sobrio || fa.oscuro !== fb.oscuro) otroCaracter++;
    }
    const etq = `${a.label.slice(0,12)} → ${b.label.slice(0,12)}`;
    console.log(`   ${etq.padEnd(30)} cambia ${pct(distinto/n).padStart(4)}   de otro carácter ${pct(otroCaracter/n).padStart(4)}`);
  }

// ------------------------------------------- 3. ¿un perfume gana con todo?
console.log('\n3 · ¿HAY PERFUMES QUE GANAN DIGAS LO QUE DIGAS?');
let inmunes = 0, sensibles = 0;
for (const base of bases) {
  const w = OCC.options.map(o => { const r = engine.rank({ ...base, occasion: o.value }, 1); return r.length ? r[0].sku : null; });
  if (w.some(x => !x)) continue;
  if (new Set(w).size === 1) inmunes++; else sensibles++;
}
console.log(`   el mismo perfume gana con las 4 respuestas .... ${pct(inmunes/(inmunes+sensibles))} de los clientes`);
console.log(`   la respuesta cambia algo ...................... ${pct(sensibles/(inmunes+sensibles))}`);

// ------------------------------------------------ 4. peso real en el score
console.log('\n4 · ¿CUÁNTO PESA EN LA DECISIÓN?');
let conFit = 0, total = 0;
for (const base of bases) {
  for (const o of OCC.options) {
    const a = { ...base, occasion: o.value };
    const r = engine.rank(a, 1);
    if (!r.length) continue;
    total++;
    if (!engine.unmet(r[0], a).includes('occasion')) conFit++;
  }
}
console.log(`   el ganador honra el momento pedido ............ ${pct(conFit/total)}`);

// ------------------------------- 5. ¿quienes son los que reciben lo mismo?
console.log('\n5 · LOS CLIENTES A LOS QUE NO LES CAMBIA NADA');
const inmunesPorResp = {};
let tot = 0;
for (const base of bases) {
  const w = OCC.options.map(o => { const r = engine.rank({ ...base, occasion: o.value }, 1); return r.length ? r[0].sku : null; });
  if (w.some(x => !x) || new Set(w).size !== 1) continue;
  tot++;
  for (const [k, v] of Object.entries(base)) {
    inmunesPorResp[k] = inmunesPorResp[k] || {};
    inmunesPorResp[k][v] = (inmunesPorResp[k][v] || 0) + 1;
  }
}
console.log(`   ${tot} perfiles de ${bases.length}. Qué contestaron en las otras preguntas:`);
for (const q of otras) {
  const d = inmunesPorResp[q.key] || {};
  const esperado = tot / q.options.length;
  const linea = q.options.map(o => {
    const v = d[o.value] || 0;
    const ratio = v / esperado;
    const marca = ratio > 1.6 ? ' ◀' : '';
    return `${o.label.slice(0,14)} ${pct(v/tot)}${marca}`;
  }).join(' · ');
  console.log(`   ${q.key.padEnd(14)} ${linea}`);
}
