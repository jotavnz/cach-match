/**
 * ¿El perfume que sale huele de verdad a lo que pediste?
 *
 * La pregunta del olor es la que decide si te gusta el resultado, y era la
 * que peor dato leia: las etiquetas de estilo se derivan con `set(accords)`
 * y un `set` tira el orden, asi que un perfume con la madera de tercer
 * acorde reclamaba madera igual que uno que abre con ella.
 *
 * Como el resto de arneses: importa las reglas del motor, nunca las copia.
 */
import fs from 'node:fs';
import { QUESTIONS } from '../assets/js/questions.js';
import * as E from '../assets/js/engine.js';

const d = JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
E.loadCatalog(d.products);
const PERF = d.products.filter(p => p.kind === 'perfume');

console.log('COBERTURA — cuantos perfumes pueden servir cada olor');
console.log('─'.repeat(58));
console.log('  olor      acorde #1   entre los 2   en cualquier sitio');
for (const k of Object.keys(E.ACORDES_ESTILO)) {
  const c = n => PERF.filter(p => { const r = E.rangoDelOlor(p, k); return r >= 0 && r < n; }).length;
  console.log('  ' + k.padEnd(9), String(c(1)).padStart(7), String(c(E.OLOR_DOMINANTE)).padStart(12),
              String(PERF.filter(p => E.rangoDelOlor(p, k) >= 0).length).padStart(17));
}

const single = QUESTIONS.filter(q => !q.multi);
const bank = [];
(function rec(i, acc) {
  if (i === single.length) return void bank.push({ ...acc });
  for (const o of single[i].options) rec(i + 1, { ...acc, [single[i].key]: o.value });
})(0, {});

const dist = {};
let n = 0, sin = 0, mentira = 0;
for (const a of bank) {
  if (a.style === 'any') continue;
  const r = E.rank(a, 1);
  if (!r.length) continue;
  n++;
  const pos = E.rangoDelOlor(r[0], a.style);
  if (pos < 0) {
    sin++; dist['ninguno'] = (dist['ninguno'] || 0) + 1;
    // lo grave no es fallar, es fallar sin decirlo
    if (!E.unmet(r[0], a).includes('style')) mentira++;
  } else dist['#' + (pos + 1)] = (dist['#' + (pos + 1)] || 0) + 1;
}
const pct = x => (100 * x / n).toFixed(1).padStart(5) + '%';
console.log(`\n¿DONDE CAE EL OLOR PEDIDO EN EL GANADOR?  (${n} perfiles)`);
console.log('─'.repeat(58));
['#1', '#2', '#3', '#4', '#5', '#6', 'ninguno'].forEach(k => {
  if (dist[k]) console.log('  ', k.padEnd(9), String(dist[k]).padStart(5), pct(dist[k]));
});
console.log(`\n  huele a eso de verdad (acorde 1 o 2): ${pct((dist['#1']||0)+(dist['#2']||0))}`);
console.log(`  no lo lleva en ningun acorde:         ${pct(sin)}`);
console.log(`  ...y encima no lo avisa:              ${pct(mentira)}  <-- esto es lo que no puede pasar`);
