/**
 * Pasa las imagenes de acorde de assets/acordes/ a assets/img/acordes/, en
 * WebP y cuadradas, que es como se ven: dentro de un circulo.
 *
 * Los originales son PNG de 69 MB en total. En pantalla el circulo mas grande
 * mide 109 unidades de lienzo (unos 110 CSS) y en movil 60, asi que 340 de
 * lado sobra para una pantalla 3x.
 *
 * El nombre del archivo trae un numero delante —01-amaderado.png— que es el
 * orden de frecuencia en el catalogo. Se quita: la clave es el acorde.
 *
 * Uso:  npm i sharp && node scripts/optimizar-acordes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, '..');
const ORIGEN = path.join(RAIZ, 'assets', 'acordes');
const DESTINO = path.join(RAIZ, 'assets', 'img', 'acordes');

const LADO = 340, CALIDAD = 80;

/** '09-Aromatico.png' -> 'aromatico' */
const clave = f => path.parse(f).name
  .replace(/^\d+\s*[-_]\s*/, '')
  .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

fs.mkdirSync(DESTINO, { recursive: true });
const fuentes = fs.readdirSync(ORIGEN).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).sort();

let antes = 0, despues = 0;
const hechos = [];
for (const f of fuentes) {
  const k = clave(f);
  const salida = path.join(DESTINO, k + '.webp');
  antes += fs.statSync(path.join(ORIGEN, f)).size;
  await sharp(path.join(ORIGEN, f))
    .resize(LADO, LADO, { fit: 'cover', position: 'centre' })
    .webp({ quality: CALIDAD })
    .toFile(salida);
  despues += fs.statSync(salida).size;
  hechos.push(k);
}

const mb = b => (b / 1024 / 1024).toFixed(1);
console.log(`${fuentes.length} acordes -> ${LADO}x${LADO} webp q${CALIDAD}`);
console.log(`  ${mb(antes)} MB  ->  ${mb(despues)} MB   (${(100 - 100 * despues / antes).toFixed(0)}% menos)`);
console.log(`  media: ${Math.round(despues / fuentes.length / 1024)} KB`);
console.log('\n  ' + hechos.join(', '));
