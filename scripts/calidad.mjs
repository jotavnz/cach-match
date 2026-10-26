/**
 * ¿Recomendamos perfumes que gustan, o los raros?
 *
 * Con el catalogo completo hay muchos perfumes que cumplen las mismas
 * respuestas, y lo que decide entre ellos ya no es el encaje sino el
 * desempate. Esto mide a quien elige ese desempate: la nota y los votos de
 * Fragrantica del #1, sobre el mismo banco exhaustivo que compliance.mjs.
 *
 * Se compara contra el catalogo elegible: si el #1 tiene menos votos que la
 * mediana del catalogo, el motor esta prefiriendo lo desconocido.
 *
 * Uso: node scripts/calidad.mjs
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
  if(i===single.length){out.push({...acc});return}
  for(const opt of single[i].options)rec(i+1,{...acc,[single[i].key]:opt.value});};rec(0,{});return out}
const B=bank();
const med=a=>{a=[...a].sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:NaN};
const pct=x=>String(Math.round(x*100))+'%';

const elegibles=d.products.filter(p=>Number(p.stock||0)>0&&(p.kind||'perfume')==='perfume'&&(p.accords||[]).length>=2);
const conVotos=elegibles.filter(p=>p.votos);
o.push(`CALIDAD DEL #1  (${B.length} perfiles del banco exhaustivo)`);
o.push('─'.repeat(62));
o.push(`  catalogo elegible ..... ${elegibles.length}, con votos ${conVotos.length}`);
o.push(`    nota mediana ${med(conVotos.map(p=>p.rating)).toFixed(2)} · votos mediana ${med(conVotos.map(p=>p.votos))}`);

const win=new Map(); let todo=0, sinDato=0, pocos=0, agotado=0;
const por={safe:{n:[],v:[]},strong:{n:[],v:[]}};
const notas=[], votos=[];
for(const a of B){
  const w=engine.rank(a,4)[0];
  if(!w)continue;
  win.set(w.sku,(win.get(w.sku)||0)+1);
  if(!engine.unmet(w,a).length)todo++;
  if(!w.available)agotado++;
  if(!w.votos){sinDato++;continue}
  notas.push(w.rating); votos.push(w.votos);
  if(w.votos<300)pocos++;
  if(por[a.risk]){por[a.risk].n.push(w.rating); por[a.risk].v.push(w.votos)}
}
o.push(`  #1 ...................  nota mediana ${med(notas).toFixed(2)} · votos mediana ${med(votos)}`);
for(const [k,x] of Object.entries(por))
  if(x.v.length)o.push(`    pidio ${k.padEnd(7)}      nota ${med(x.n).toFixed(2)} · votos ${med(x.v)}`);
o.push(`  #1 con menos de 300 votos ... ${pct(pocos/B.length)}`);
o.push(`  #1 sin ficha de Fragrantica . ${pct(sinDato/B.length)}`);
o.push(`  #1 agotado .................. ${pct(agotado/B.length)}`);
o.push(`  ganadores distintos ......... ${win.size}`);
o.push(`  share del mas repetido ...... ${pct(Math.max(...win.values())/B.length)}`);
o.push(`  perfiles que honran TODO .... ${pct(todo/B.length)}`);
}catch(e){o.push('ERROR: '+e.message+'\n'+e.stack)}
flush();
