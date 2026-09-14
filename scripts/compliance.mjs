// Generado desde compliance.html para correrlo sin navegador.

/**
 * ¿El ganador honra cada respuesta del usuario?
 *
 * IMPORTANTE: usa engine.unmet(), la definicion del propio motor. Antes
 * este arnes tenia su propia copia de las reglas y divergieron: al ampliar
 * "solo para mi" a suave+medio en el motor, el arnes seguia midiendo solo
 * suave y reportaba un cumplimiento peor que el real. Nunca duplicar las
 * reglas aqui.
 */
import { QUESTIONS } from '../assets/js/questions.js';
import fs from 'node:fs';
import * as engine from '../assets/js/engine.js';
 const o=[]; const flush=()=>console.log(o.join('\n'));
try{
const d=JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url),'utf8'));
engine.loadCatalog(d.products);
const single=QUESTIONS.filter(q=>!q.multi);
function bank(){const out=[];const rec=(i,acc)=>{
  if(i===single.length){out.push({...acc,signature:[]});return}
  for(const opt of single[i].options)rec(i+1,{...acc,[single[i].key]:opt.value});};rec(0,{});return out}
const B=bank();
const DIMS=single.map(q=>q.key);

const ok={}, evaluado={}, porOpcion={};
DIMS.forEach(k=>{ok[k]=0; evaluado[k]=0; porOpcion[k]={}});
let n=0, todas=0, sumHon=0, sumEval=0;
const reparto={};

for(const a of B){
  const r=engine.rank(a,4);
  if(!r.length)continue;
  n++;
  const falla=new Set(engine.unmet(r[0],a));
  const max=engine.maxFit(a);
  let hon=0, ev=0;
  for(const k of DIMS){
    const v=a[k];
    // el motor salta las respuestas neutras: se detectan porque ni cumplen
    // ni fallan, asi que se comparan con maxFit
    if(v==='none'||v==='any')continue;
    ev++; evaluado[k]++;
    porOpcion[k][v]=porOpcion[k][v]||[0,0];
    porOpcion[k][v][1]++;
    if(!falla.has(k)){ hon++; ok[k]++; porOpcion[k][v][0]++; }
  }
  sumHon+=hon; sumEval+=ev;
  if(hon===ev)todas++;
  reparto[hon]=(reparto[hon]||0)+1;
}
const pct=x=>String(Math.round(x*100)).padStart(3)+'%';
o.push(`¿EL GANADOR HONRA TU RESPUESTA?  (${n} perfiles del banco exhaustivo)`);
o.push('medido con engine.unmet(), la definicion del propio motor');
o.push('─'.repeat(62));
for(const k of DIMS){
  if(!evaluado[k])continue;
  const r=ok[k]/evaluado[k];
  const flag=r<0.55?'  ← flojo':r<0.75?'  ← mejorable':'';
  o.push(`  ${k.padEnd(15)} ${pct(r)}${flag}`);
  o.push('    ' + Object.entries(porOpcion[k]).map(([v,[a,b]])=>`${v} ${Math.round(a/b*100)}%`).join(' · '));
}
o.push('');
o.push(`  dimensiones honradas de media .... ${(sumHon/n).toFixed(2)} de ${(sumEval/n).toFixed(2)}`);
o.push(`  perfiles que honran TODO .......... ${pct(todas/n)}`);
o.push('  reparto:');
for(const k of Object.keys(reparto).sort((a,b)=>b-a))
  o.push(`    ${k} honradas  ${String(reparto[k]).padStart(4)}  ${pct(reparto[k]/n)}`);
}catch(e){o.push('ERROR: '+e.message+'\n'+e.stack)}
flush();

