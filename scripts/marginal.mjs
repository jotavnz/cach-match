/**
 * ¿Cuanto aporta cada pregunta por si sola?
 *
 * Recorre el mismo banco exhaustivo que benchmark.mjs y, para cada pregunta,
 * agrupa los perfiles que difieren SOLO en esa respuesta. Dentro de cada
 * grupo compara opcion contra opcion, con las otras siete respuestas fijas.
 * Asi lo que se mide es el efecto de esa pregunta y nada mas.
 *
 * Cuatro medidas, de la mas gruesa a la mas fina:
 *   #1 CAMBIA    en que % de los contextos cambiar la respuesta cambia el ganador
 *   GANADORES    ganadores distintos sobre el maximo posible (0 = siempre el
 *                mismo pase lo que pase; 1 = cada opcion tiene el suyo)
 *   ROT TOP 4    que fraccion del top 4 se renueva, promediando todos los pares
 *   SWING        cuanto se mueve la puntuacion mostrada del #1 entre opciones
 *
 * Una pregunta decorativa da ~0 en las cuatro: la puedas contestar como la
 * contestes, sale lo mismo. Una que manda de verdad se acerca a 1.
 *
 * El rank() de cada perfil se calcula UNA sola vez y se cachea por firma:
 * los ocho agrupamientos reparten el mismo banco de 7290, no lo recalculan.
 */
import { QUESTIONS } from '../assets/js/questions.js';
import fs from 'node:fs';
import * as engine from '../assets/js/engine.js';
const o=[]; const flush=()=>console.log(o.join('\n'));
try{
const d=JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url),'utf8'));
engine.loadCatalog(d.products);

const single=QUESTIONS.filter(q=>!q.multi);
const KEYS=single.map(q=>q.key);

// producto cartesiano de todas las opciones de opcion unica
function bank(){const out=[];const rec=(i,acc)=>{
  if(i===single.length){out.push({...acc});return}
  for(const opt of single[i].options)rec(i+1,{...acc,[single[i].key]:opt.value});};rec(0,{});return out}
const B=bank();

const sig=a=>KEYS.map(k=>a[k]).join('|');
const cache=new Map();
function top(a){
  const s=sig(a);
  let t=cache.get(s);
  if(t===undefined){
    const r=engine.rank(a,4);
    t={skus:r.map(p=>p.sku), win:r.length?r[0].sku:null, score:r.length?r[0].score:0};
    cache.set(s,t);
  }
  return t;
}
for(const a of B) top(a);

/** Fraccion de la lista que se renueva entre dos tops. */
function rotacion(A,C){
  const s=new Set(A); let comunes=0;
  for(const x of C) if(s.has(x)) comunes++;
  const u=Math.max(A.length,C.length)||1;
  return 1-comunes/u;
}

const filas=[];
for(const q of single){
  const opts=q.options.map(x=>x.value);
  const otras=KEYS.filter(k=>k!==q.key);
  const grupos=new Map();
  for(const a of B){
    const g=otras.map(k=>a[k]).join('|');
    if(!grupos.has(g))grupos.set(g,{});
    grupos.get(g)[a[q.key]]=top(a);
  }
  let nCtx=0, cambia=0, sumPoder=0, sumRot=0, nPares=0, sumSwing=0;
  const huella={}; for(const v of opts) huella[v]=[0,0];
  for(const g of grupos.values()){
    const presentes=opts.filter(v=>g[v]);
    if(presentes.length<2)continue;
    nCtx++;
    const wins=presentes.map(v=>g[v].win);
    const distintos=new Set(wins).size;
    sumPoder+=(distintos-1)/(presentes.length-1);
    if(distintos>1)cambia++;
    for(let i=0;i<presentes.length;i++)for(let j=i+1;j<presentes.length;j++){
      sumRot+=rotacion(g[presentes[i]].skus,g[presentes[j]].skus); nPares++;
    }
    const sc=presentes.map(v=>g[v].score);
    sumSwing+=Math.max(...sc)-Math.min(...sc);
    // huella propia: el ganador de esta opcion no lo produce ninguna otra
    for(const v of presentes){
      huella[v][1]++;
      const ajenos=presentes.filter(x=>x!==v).map(x=>g[x].win);
      if(!ajenos.includes(g[v].win)) huella[v][0]++;
    }
  }
  filas.push({key:q.key, nCtx, opciones:opts.length,
              cambia:cambia/nCtx, poder:sumPoder/nCtx,
              rot:sumRot/nPares, swing:sumSwing/nCtx, opts, huella});
}
filas.sort((a,b)=>b.cambia-a.cambia);

function huellaPct(f,v){const [a,b]=f.huella[v];return b?a/b*100:0}
const pct=x=>String(Math.round(x*100)).padStart(3)+'%';
o.push(`APORTE MARGINAL POR PREGUNTA  (banco exhaustivo de ${B.length} perfiles)`);
o.push('se cambia UNA respuesta y se dejan las otras siete fijas');
o.push('─'.repeat(66));
o.push('  pregunta         #1 CAMBIA  GANADORES  ROT TOP 4   SWING   contextos');
for(const f of filas){
  const flag=f.cambia<0.35?'  ← flojo':f.cambia<0.6?'  ← medio':'';
  o.push(`  ${f.key.padEnd(15)} ${pct(f.cambia)}       ${f.poder.toFixed(2)}      ${pct(f.rot)}    ${f.swing.toFixed(1)} pts   ${String(f.nCtx).padStart(4)}${flag}`);
  o.push('    ganador propio por opcion: ' +
    f.opts.map(v=>`${v} ${Math.round(huellaPct(f,v))}%`).join(' · '));
}
o.push('');
o.push('  #1 CAMBIA .. % de contextos donde cambiar esa respuesta cambia el ganador');
o.push('  GANADORES .. 0 = da igual lo que contestes · 1 = cada opcion tiene su ganador');
o.push('  ROT TOP 4 .. % del top 4 que se renueva al cambiar la respuesta');
o.push('  SWING ...... cuanto se mueve la puntuacion del #1 (escala 61-98)');
}catch(e){o.push('ERROR: '+e.message+'\n'+e.stack)}
flush();
