/**
 * Pasa las fotos de nota de assets/notas/ a assets/img/notas/, en WebP y al
 * tamaño al que de verdad se ven.
 *
 * Las originales vienen a 900x1125 y ~180 KB. En pantalla la pieza mas
 * grande de la tira mide 97x112 CSS y los circulos de acorde 73x73, medido
 * sobre la interfaz real. A 340 de ancho sobra para una pantalla 3x (haria
 * falta 291) y son 30 KB: las 207 pasan de 36 MB a unos 6.
 *
 * Los masters se quedan en assets/notas/, fuera de git y fuera del deploy:
 * son la fuente, no lo que sirve el navegador.
 *
 * Uso:  npm i sharp && node scripts/optimizar-notas.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const AQUI = path.dirname(fileURLToPath(import.meta.url));   // .../scripts
const RAIZ = path.join(AQUI, '..');
const ORIGEN = path.join(RAIZ, 'assets', 'notas');
const DESTINO = path.join(RAIZ, 'assets', 'img', 'notas');

/*  El ancho sale de medir, no de redondear: 97 CSS x 3 = 291. 340 deja
 *  margen sin pagarlo en peso. La proporcion 4:5 es la de los originales. */
const ANCHO = 340, ALTO = 425, CALIDAD = 80;

/**
 * Cuanto se corta por abajo antes de nada.
 *
 * Las fotos vienen con el nombre de la nota QUEMADO en la imagen, en blanco
 * sobre la esquina inferior izquierda. Y la tarjeta pinta encima su propia
 * etiqueta, asi que el nombre salia dos veces, una de ellas torcida respecto
 * a la otra.
 *
 * Medido sobre las 207: el texto empieza siempre entre el 91,2% y el 91,7%
 * de la altura, porque salen de la misma plantilla. Cortando el 12% se va
 * entero con unos 40 px de margen, y el encuadre no se resiente: lo que se
 * pierde es el borde de abajo, donde nunca esta el motivo.
 *
 * Se aplica a todas por igual, tambien a los marcadores generados. Ahi no
 * hay texto que quitar, pero son degradados planos y no pierden nada; una
 * regla sola se mantiene mejor que una con excepciones.
 */
const RECORTE_INFERIOR = 0.12;

/** Nombre de archivo desde el de la nota: sin tildes y con guiones. */
const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const todas = fs.readdirSync(ORIGEN)
  .filter(f => /\.(jpe?g|png|webp)$/i.test(f))
  .sort();

/*  Dos archivos distintos pueden dar el mismo slug —'ámbar.jpg' y
 *  'ambar.jpg', 'nuez moscada.jpg' y 'nuez-moscada.jpg'—, y antes el segundo
 *  pisaba al primero sin decir nada. Paso: se quedaron cinco fotos viejas de
 *  66 KB sobre las nuevas de 230. Ahora gana la mas reciente y se avisa. */
const porSlug = new Map();
const choques = [];
for (const f of todas) {
  const k = slug(path.parse(f).name);
  const previo = porSlug.get(k);
  if (!previo) { porSlug.set(k, f); continue; }
  const mtime = x => fs.statSync(path.join(ORIGEN, x)).mtimeMs;
  const gana = mtime(f) > mtime(previo) ? f : previo;
  choques.push({ k, pierde: gana === f ? previo : f, gana });
  porSlug.set(k, gana);
}

const fuentes = [...porSlug.values()].sort();

let antes = 0, despues = 0;
const escritas = [];
for (const f of fuentes) {
  const entrada = path.join(ORIGEN, f);
  const salida = path.join(DESTINO, slug(path.parse(f).name) + '.webp');
  const previo = fs.existsSync(salida) ? fs.readFileSync(salida) : null;
  antes += fs.statSync(entrada).size;
  const { width, height } = await sharp(entrada).metadata();
  await sharp(entrada)
    .extract({ left: 0, top: 0, width, height: Math.round(height * (1 - RECORTE_INFERIOR)) })
    .resize(ANCHO, ALTO, { fit: 'cover', position: 'centre' })
    .webp({ quality: CALIDAD })
    .toFile(salida);
  const ahora = fs.readFileSync(salida);
  if (!previo) escritas.push(['nueva', f]);
  else if (!previo.equals(ahora)) escritas.push(['cambia', f]);
  despues += ahora.length;
}

const mb = b => (b / 1024 / 1024).toFixed(1);
console.log(`${fuentes.length} imagenes -> corte del ${RECORTE_INFERIOR * 100}% por abajo, ${ANCHO}x${ALTO} webp q${CALIDAD}`);
console.log(`  ${mb(antes)} MB  ->  ${mb(despues)} MB   (${(100 - 100 * despues / antes).toFixed(0)}% menos)`);
console.log(`  media por imagen: ${Math.round(despues / fuentes.length / 1024)} KB`);

if (choques.length) {
  console.log(`\n  MISMO NOMBRE, DOS ARCHIVOS (${choques.length}) -- gana el mas reciente:`);
  for (const c of choques) console.log(`    ${c.k}: ${c.gana}  (se ignora ${c.pierde})`);
}
const nuevas  = escritas.filter(e => e[0] === 'nueva');
const cambian = escritas.filter(e => e[0] === 'cambia');
console.log(`\n  nuevas: ${nuevas.length}   ·   redibujadas: ${cambian.length}   ·   iguales: ${fuentes.length - escritas.length}`);
for (const [, f] of nuevas)  console.log(`    + ${f}`);
for (const [, f] of cambian) console.log(`    ~ ${f}`);
