// Generado desde benchmark.html para poder correrlo sin navegador.
// Misma logica, mismas metricas; solo cambia de donde sale el catalogo.

/**
 * Banco de perfiles FIJO para comparar versiones (V0, V1, V2, V3).
 *
 * No usa muestreo aleatorio: recorre EXHAUSTIVAMENTE todas las
 * combinaciones de las preguntas de opcion unica. Asi dos corridas del
 * mismo codigo dan exactamente el mismo numero, y cualquier diferencia
 * entre versiones es una diferencia real y no ruido de muestreo.
 *
 * Las notas (multi-seleccion) se derivan del indice del perfil de forma
 * determinista, para que tambien entren sin introducir azar.
 */
import { QUESTIONS } from '../assets/js/questions.js';
import fs from 'node:fs';
import * as engine from '../assets/js/engine.js';
const o=[]; const flush=()=>console.log(o.join('\n'));
try{
const d=JSON.parse(fs.readFileSync(new URL('../data/catalog.json', import.meta.url),'utf8'));
const elegibles=d.products.filter(p=>(p.kind||'perfume')==='perfume');
engine.loadCatalog(d.products);

const single=QUESTIONS.filter(q=>!q.multi);
const MULTI=QUESTIONS.find(q=>q.multi);

// producto cartesiano de todas las opciones
function bank(withNotes){
  const out=[];
  const rec=(i,acc)=>{
    if(i===single.length){ out.push({...acc}); return; }
    for(const opt of single[i].options) rec(i+1,{...acc,[single[i].key]:opt.value});
  };
  rec(0,{});
  if(MULTI) out.forEach((a,i)=>{
    a[MULTI.key]= withNotes
      ? MULTI.options.filter((_,j)=>(i>>j)&1).slice(0,2).map(x=>x.value)
      : [];
  });
  return out;
}

function run(profiles){
  const win=new Map(), t4=new Map();
  let gaps=0, n=0, gender=0, school=0, schoolAsked=0;
  const byGender={}, bySchool={};
  for(const a of profiles){
    const r=engine.rank(a,4);
    if(!r.length) continue;
    n++;
    win.set(r[0].sku,(win.get(r[0].sku)||0)+1);
    for(const p of r) t4.set(p.sku,(t4.get(p.sku)||0)+1);
    if(r.length>1) gaps += r[0].score - r[1].score;
    if(engine.productGender(r[0])===a.person) gender++;
    // 'none' significa sin preferencia: no cuenta ni a favor ni en contra
    if(a.school && a.school!=='none'){ schoolAsked++; if(r[0].school===a.school) school++; }
    byGender[a.person]=(byGender[a.person]||0)+1;
    bySchool[r[0].school||'?']=(bySchool[r[0].school||'?']||0)+1;
  }
  const shares=[...win.entries()].sort((x,y)=>y[1]-x[1]);
  return {
    n, elegibles: elegibles.length,
    ganadores: win.size,
    cobertura: win.size/elegibles.length,
    enTop4: t4.size,
    coberturaTop4: t4.size/elegibles.length,
    top10: shares.slice(0,10).reduce((s,x)=>s+x[1],0)/n,
    maxShare: shares[0][1]/n,
    lider: shares[0][0],
    gapMedio: gaps/n,
    genderCompliance: gender/n,
    schoolCompliance: schoolAsked? school/schoolAsked : 0,
    muertos: elegibles.length - t4.size,
    shares, byGender, bySchool,
  };
}

const A=bank(false), B=bank(true);
o.push(`BANCO FIJO · ${A.length} perfiles exhaustivos (8 preguntas x sus opciones)`);
o.push('');

for(const [label,profiles] of [['SIN notas elegidas', A], ['CON notas (deterministas)', B]]){
  const r=run(profiles);
  const pct=x=>String(Math.round(x*100))+'%';
  o.push(`── ${label} ──`);
  o.push(`  perfiles con resultado ...... ${r.n}`);
  o.push(`  perfumes elegibles .......... ${r.elegibles}`);
  o.push(`  ganadores distintos (#1) .... ${r.ganadores}`);
  o.push(`  COBERTURA #1 ................ ${pct(r.cobertura)}`);
  o.push(`  aparecen en top 4 ........... ${r.enTop4}  (${pct(r.coberturaTop4)})`);
  o.push(`  nunca aparecen .............. ${r.muertos}`);
  o.push(`  TOP 10 CONCENTRA ............ ${pct(r.top10)}`);
  o.push(`  SHARE MAXIMO ................ ${pct(r.maxShare)}`);
  o.push(`  gap medio #1 vs #2 .......... ${r.gapMedio.toFixed(2)} puntos`);
  o.push(`  gender compliance ........... ${pct(r.genderCompliance)}`);
  o.push(`  school compliance ........... ${pct(r.schoolCompliance)}`);
  o.push('  los 6 mas repetidos:');
  for(const [sku,c] of r.shares.slice(0,6)){
    const p=elegibles.find(x=>x.sku===sku);
    o.push(`    ${pct(c/r.n).padStart(4)}  ${p.brand} — ${p.model.slice(0,40)}`);
  }
  o.push(`  reparto de escuela en el #1 . ${JSON.stringify(r.bySchool)}`);
  o.push('');
}

}catch(e){o.push('ERROR: '+e.message+'\n'+e.stack)}
flush();
