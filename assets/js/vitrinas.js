/**
 * Caché Match — en que vitrina de la tienda esta cada perfume.
 *
 * La de verdad la pone build-catalog.py desde data/vitrinas.tsv, en
 * `vitrina`. La usan el resultado del tótem (ui.js) y el admin en vivo
 * (vivo.js), y los dos tienen que decir lo mismo: por eso esta aqui y no
 * repetida en cada uno.
 *
 * MODO DEMO (oct. 2026): en la tienda todavia no hay vitrinas numeradas, pero
 * se quiere enseñar como se veria. Con VITRINAS_DEMO cada perfume sin vitrina
 * recibe una inventada del 1 al VITRINAS_DEMO_N, sacada de su SKU: siempre la
 * misma para el mismo perfume, en el tótem y en el admin. Lo que si venga en
 * vitrinas.tsv manda sobre lo inventado. Para quitarlo: false y volver a
 * correr scripts/build-shopify.py.
 */
export const VITRINAS_DEMO = true;
const VITRINAS_DEMO_N = 6;

/** La vitrina del producto, real o de demo; '' si no tiene. */
export function vitrinaDelProducto(p) {
  if (!p) return '';
  if (p.vitrina) return p.vitrina;
  if (!VITRINAS_DEMO || !p.sku) return '';
  let h = 0;
  for (const c of String(p.sku)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String(h % VITRINAS_DEMO_N + 1);
}
