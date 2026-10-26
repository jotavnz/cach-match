/**
 * ¿"Qué olor no soportas" se respeta, y cuanto cuesta?
 *
 * La pregunta es multiple y los demas bancos la dejan vacia, asi que se mide
 * aparte: cada perfil del banco exhaustivo se repite con cada opcion marcada
 * sola, y se compara contra el mismo perfil sin marcar nada.
 *
 *   RESPETADO  el #1 no lleva lo que no soportas
 *   CAMBIA     marcarla cambia el #1 (si no cambia, el ganador ya lo evitaba)
 *   CUESTA     de los que cumplian todo sin marcarla, cuantos dejan de
 *              cumplir alguna de las demas respuestas al marcarla
 *
 * Uso: node scripts/evitar.mjs
 */
import { QUESTIONS } from '../assets/js/questions.js';
import fs from 'node:fs';
import * as engine from '../assets/js/engine.js';
const o=[]; const flush=()=>console.log(o.join('\n'));
try{
const d=JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url),'utf8'));
engine.loadCatalog(d.products);
const single=QUESTIONS.filter(q=>!q.multi);
const MULTI=QUESTIONS.find(q=>q.multi);
function bank(){const out=[];const rec=(i,acc)=>{
  if(i===single.length){out.push({...acc});return}
  for(const opt of single[i].options)rec(i+1,{...acc,[single[i].key]:opt.value});};rec(0,{});return out}
const B=bank();
const pct=x=>String(Math.round(x*100)).padStart(3)+'%';
const resto=(p,a)=>engine.unmet(p,a).filter(k=>k!==MULTI.key);

o.push(`¿SE RESPETA LO QUE NO SOPORTAS?  (${B.length} perfiles x ${MULTI.options.length} opciones)`);
o.push('─'.repeat(62));
o.push('  opcion          RESPETADO   CAMBIA   CUESTA   apagada');
const base=new Map(B.map((a,i)=>[i,engine.rank({...a,[MULTI.key]:[]},1)[0]]));
for(const opt of MULTI.options){
  let n=0, ok=0, cambia=0, antes=0, pierde=0, apagada=0;
  B.forEach((a,i)=>{
    if(engine.catalogoDe(MULTI.key,opt.value,a)===0){apagada++;return}
    const b={...a,[MULTI.key]:[opt.value]};
    const w=engine.rank(b,1)[0], w0=base.get(i);
    n++;
    if(!engine.evitadosQueTiene(w,[opt.value]).length)ok++;
    if(w.sku!==w0.sku)cambia++;
    if(!resto(w0,a).length){antes++; if(resto(w,b).length)pierde++;}
  });
  o.push(`  ${opt.value.padEnd(14)}  ${pct(ok/n)}       ${pct(cambia/n)}    ${pct(antes?pierde/antes:0)}    ${pct(apagada/B.length)}`);
}
}catch(e){o.push('ERROR: '+e.message+'\n'+e.stack)}
flush();
