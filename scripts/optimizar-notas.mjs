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

/** Nombre de archivo desde el de la nota: sin tildes y con guiones. */
const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const fuentes = fs.readdirSync(ORIGEN)
  .filter(f => /\.(jpe?g|png|webp)$/i.test(f))
  .sort();

let antes = 0, despues = 0;
for (const f of fuentes) {
  const entrada = path.join(ORIGEN, f);
  const salida = path.join(DESTINO, slug(path.parse(f).name) + '.webp');
  antes += fs.statSync(entrada).size;
  await sharp(entrada)
    .resize(ANCHO, ALTO, { fit: 'cover', position: 'centre' })
    .webp({ quality: CALIDAD })
    .toFile(salida);
  despues += fs.statSync(salida).size;
}

const mb = b => (b / 1024 / 1024).toFixed(1);
console.log(`${fuentes.length} imagenes -> ${ANCHO}x${ALTO} webp q${CALIDAD}`);
console.log(`  ${mb(antes)} MB  ->  ${mb(despues)} MB   (${(100 - 100 * despues / antes).toFixed(0)}% menos)`);
console.log(`  media por imagen: ${Math.round(despues / fuentes.length / 1024)} KB`);
