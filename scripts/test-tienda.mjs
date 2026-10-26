/**
 * ¿tienda.js arma un perfume igual que build-catalog.py?
 *
 * Los perfumes que entran a la tienda despues del ultimo armado se arman en
 * el navegador (assets/js/tienda.js) con las mismas reglas que el armado de
 * Python. Esta prueba lo comprueba sobre los que HOY ya salen de la
 * descripcion de la tienda: se arman otra vez en JavaScript, desde su fila
 * de data/shopify-catalog.tsv, y se comparan campo a campo con lo que dejo
 * el Python en data/catalog.json.
 *
 * Tiene que dar cero diferencias. Si da alguna, se toco una regla en un lado
 * y no en el otro.
 *
 * Uso: node scripts/test-tienda.mjs
 */
import fs from 'node:fs';
import { armarDesdeTienda } from '../assets/js/tienda.js';
const o=[]; const flush=()=>console.log(o.join('\n'));
let fallos=0;
try{
const leer=f=>fs.readFileSync(new URL('../data/'+f, import.meta.url),'utf8');
const catalogo=JSON.parse(leer('catalog.json')).products;
const reglas=JSON.parse(leer('reglas-tienda.json'));

const lineas=leer('shopify-catalog.tsv').split('\n').filter(l=>l&&!l.startsWith('#'));
const cab=lineas[0].split('\t');
const filas=lineas.slice(1).map(l=>Object.fromEntries(l.split('\t').map((v,i)=>[cab[i],v])));
const porHandle=new Map(filas.map(f=>[f.handle,f]));
// las estelas revisadas a mano, como read_corrections() en el armado
const revisadas=new Map(leer('tag-corrections.tsv').split('\n')
  .map(l=>l.split('#')[0].trim()).filter(Boolean).map(l=>l.split('\t').map(x=>x.trim())));

const CAMPOS=['brand','model','sku','part','gender','available','salePrice','listPrice',
              'conc','school','kind','notes','accords','tags','image','url','lasts','risk'];
const deTienda=catalogo.filter(p=>p.fragSource==='Descripcion de la tienda');
const porCampo={};
for(const p of deTienda){
  const h=p.url.split('/products/')[1];
  const js=armarDesdeTienda(porHandle.get(h),reglas,revisadas.get(p.part)||null);
  if(!js){fallos++;o.push(`  ${h}: el JS no lo armo`);continue}
  for(const c of CAMPOS){
    const a=JSON.stringify(p[c]), b=JSON.stringify(js[c]);
    if(a!==b){
      fallos++; porCampo[c]=(porCampo[c]||0)+1;
      if(porCampo[c]<=3)o.push(`  ${h} · ${c}\n    python ${a}\n    js     ${b}`);
    }
  }
}
o.unshift(`TIENDA.JS CONTRA BUILD-CATALOG.PY  (${deTienda.length} perfumes de la descripcion)`,'─'.repeat(62));
o.push(fallos?`  ${fallos} diferencias: ${JSON.stringify(porCampo)}`:'  0 diferencias: el navegador arma igual que el Python');
}catch(e){fallos++;o.push('ERROR: '+e.message+'\n'+e.stack)}
flush();
process.exitCode=fallos?1:0;
