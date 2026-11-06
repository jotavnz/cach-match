/**
 * Caché Match — el catalogo, al dia con la tienda.
 *
 * El catalogo (data/catalog.json) se arma de vez en cuando con
 * scripts/build-catalog.py y trae lo que no cambia: notas, acordes y los
 * votos de Fragrantica. Lo que cambia cada dia vive en la tienda, y dentro
 * de Shopify se le pregunta a ella al abrir el Match:
 *
 *   1. Disponible y precio de cada perfume, de los que ya conocemos.
 *   2. Lo que se quito de la tienda deja de competir.
 *   3. Si el tamaño que el catalogo eligio se agoto y otro sigue a la venta,
 *      se enseña el otro (`hermanos`, ver una_por_perfume en el armado). El
 *      SKU del frasco que se enseña va en `skuTienda`: es el que se anota en
 *      la telemetria, para que el asesor le ponga al cliente ese frasco y no
 *      el agotado. `sku` sigue siendo el del perfume (votos, comentarios).
 *   4. Lo que entro DESPUES del armado se arma aqui con la descripcion del
 *      producto, que en el 81% de la tienda trae "Main accords / Top notes /
 *      Middle notes / Base notes". Medido contra Fragrantica, el primer
 *      acorde coincide el 89% y las notas el 88%. Sin votos: su clima, su
 *      momento y su duracion salen de los acordes, como antes de oct. 2026.
 *
 * Las reglas de (4) son las de build-catalog.py y frag_merge.py, copiadas.
 * Las TABLAS no se copian: vienen en data/reglas-tienda.json, que escribe el
 * mismo armado. scripts/test-tienda.mjs comprueba que este archivo arma
 * igual que el Python los 186 perfumes que hoy salen de la descripcion. Si
 * se toca una regla alla, se toca aqui y se vuelve a correr la prueba.
 *
 * Lo que se lee de la tienda es una plantilla minima del theme
 * (templates/collection.cm-datos.liquid), no /products.json: aquel trae la
 * descripcion entera de cada producto y pesa unos 470 KB por visita.
 */

/*  Si la tienda devuelve menos de esto respecto del catalogo, algo fallo a
 *  medio camino (una pagina que no llego) y no se toca nada: mejor un
 *  catalogo de ayer que uno al que le faltan la mitad de los perfumes. */
const TIENDA_MINIMO = 0.6;

/*  Cuantos nuevos se piden uno a uno por visita. Lo normal es que entren de a
 *  pocos; si un dia entran muchos de golpe, el resto espera al siguiente
 *  armado completo en vez de hacer cien peticiones por cliente. */
const TIENDA_MAX_NUEVOS = 30;

const TIENDA_URL = 'https://www.cacheperfume.com/products/';

/** El handle de la tienda, que es el final de la URL del producto. */
function handleDeUrl(url) {
  const s = String(url || '');
  const i = s.lastIndexOf('/products/');
  return i < 0 ? '' : s.slice(i + '/products/'.length).split(/[?#]/)[0];
}

/** routes.root_url es "/" o "/es": sin barra final fuera del idioma principal. */
function raizDeTienda(cfg) {
  return String(cfg.raiz || '/').replace(/\/?$/, '/');
}

/** Lo que hay ahora mismo en la tienda: handle -> {a, p, c, t, s}. */
async function leerTienda(cfg) {
  const url = n => cfg.tienda + (cfg.tienda.includes('?') ? '&' : '?') + 'page=' + n;
  const pagina = async n => {
    const r = await fetch(url(n), { credentials: 'same-origin' });
    if (!r.ok) throw new Error('tienda ' + r.status);
    return r.json();
  };
  const primera = await pagina(1);
  const resto = [];
  for (let n = 2; n <= (primera.paginas || 1); n++) resto.push(pagina(n));
  const todas = [primera, ...(await Promise.all(resto))];
  const vivos = new Map();
  for (const pg of todas) for (const x of pg.productos || []) vivos.set(x.h, x);
  return vivos;
}

/** El producto `p` con lo que dice la tienda hoy, o null si ya no se vende. */
function alDia(p, vivos) {
  const propio = vivos.get(handleDeUrl(p.url));
  const otros = (p.hermanos || []).map(h => [h, vivos.get(h)]).filter(([, v]) => v);
  if (!propio && !otros.length) return null;

  const q = { ...p };
  const poner = (h, v) => {
    q.available = !!v.a;
    q.salePrice = v.p / 100;
    q.listPrice = (v.c || v.p) / 100;
    if (h) {
      q.url = TIENDA_URL + h;
      if (v.t) q.model = v.t;
      // Sin el "CP_" de Shopify, como los SKU del catalogo.
      if (v.s) q.skuTienda = String(v.s).replace(/^CP_/i, '');
    }
  };
  if (propio) poner(null, propio);
  if (!propio || !propio.a) {
    const disponible = otros.find(([, v]) => v.a);
    if (disponible) poner(...disponible);
    else if (!propio) poner(...otros[0]);
  }
  return q;
}

/* ---------------------------------------- armar un perfume desde la tienda */

/*  html.unescape de Python, lo justo: las descripciones traen &amp;, &nbsp;
 *  y poco mas. Sin DOM, para que la prueba corra en Node. */
const TIENDA_ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
                           '#39': "'" };
function desescapar(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return TIENDA_ENTIDADES[e.toLowerCase()] ?? m;
  });
}

/** fetch-shopify-catalog.ficha_descripcion: acordes y notas de la descripcion. */
export function fichaDeDescripcion(html, reglas) {
  let texto = String(html || '').replace(/<sup[\s\S]*?<\/sup>/g, '');
  texto = desescapar(texto.replace(/<[^>]+>/g, '\n'));
  const ficha = {};
  for (const [col, rotulo] of reglas.rotulos) {
    const m = texto.match(new RegExp(rotulo + ':\\s*\\n?\\s*([^\\n]+)', 'i'));
    const partes = m ? m[1].split(/[;,]/) : [];
    const limpias = partes.map(x => x.trim().replace(/^\.+|\.+$/g, '').trim().toLowerCase());
    ficha[col] = limpias.some(x => x.includes(':')) ? '' : limpias.filter(Boolean).join('|');
  }
  return ficha;
}

const conjunto = l => new Set(l);
const corta = (a, s) => [...a].some(x => s.has(x));
const cuenta = (a, s) => [...a].filter(x => s.has(x)).length;

/** Prepara las tablas una vez: listas -> Set, patrones -> RegExp. */
function prepararReglas(r) {
  if (r._listas) return r;
  const sets = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, conjunto(v)]));
  r._listas = {
    pesado: conjunto(r.pesado), volatilEstela: conjunto(r.volatilEstela),
    estilo: sets(r.estilo), clima: sets(r.clima), ocasion: sets(r.ocasion),
    riesgo: sets(r.riesgo), fondo: conjunto(r.fondo), volatil: conjunto(r.volatil),
    conc: r.concentracion.map(([k, p]) => [k, new RegExp(p)]),
    set: new RegExp(r.set, 'i'), mist: new RegExp(r.mist, 'i'),
    genero: r.generoNombre.map(([g, p]) => [g, new RegExp(p)])
  };
  return r;
}

/** frag_merge.canon + sin_repetir + el recorte a MAX_ACORDES. */
function acordesDe(nombres, r) {
  const out = [];
  for (const n of nombres) {
    const a = r.acordeFragrantica[n];
    if (a && !out.includes(a)) out.push(a);
  }
  const canon = out.map(a => { const x = a.trim().toLowerCase(); return r.canon[x] || x; });
  return canon.filter((a, i) => canon.indexOf(a) === i).slice(0, r.maxAcordes);
}

function estelaEstimada(acordes, L) {
  const a = conjunto(acordes);
  const peso = cuenta(a, L.pesado) - cuenta(a, L.volatilEstela);
  return peso >= 3 ? 'strong' : peso >= 1 ? 'medium' : 'soft';
}

function climasDe(a, L) {
  const hits = new Set(Object.keys(L.clima).filter(c => corta(a, L.clima[c])));
  if (hits.has('heat') && hits.has('cool')) hits.add('warm');
  return hits.size ? hits : new Set(['warm']);
}

/** frag_merge.ocasiones sin votos de dia/noche: los nuevos no traen. */
function ocasionesDe(a, estela, L) {
  const o = L.ocasion;
  const suave = estela === 'soft' || estela === 'medium';
  const hits = new Set();
  if (suave && corta(a, o.AMABLE) && !corta(a, o.NOCTURNO) && !a.has('gourmand')) hits.add('daily');
  if (corta(a, o.SOBRIO_OFICINA) && !corta(a, o.NOCTURNO) && !corta(a, o.AZUCAR)
      && estela !== 'intense') hits.add('office');
  if (corta(a, o.MAGNETICO) && ['medium', 'strong', 'intense'].includes(estela)
      && !a.has('citrico')) hits.add('date');
  if (corta(a, o.FIESTA) && estela !== 'soft') { hits.add('party'); hits.add('night'); }
  if (!hits.size) hits.add(suave ? 'daily' : 'night');
  return hits;
}

function riesgosDe(a, escuela, L) {
  const r = L.riesgo;
  const hits = new Set();
  if (corta(a, r.COMPLACIENTE) && !corta(a, new Set(['oud', 'cuero', 'ahumado']))) hits.add('safe');
  if (corta(a, r.ELABORADO) || escuela === 'designer') hits.add('premium');
  if (corta(a, r.POLARIZANTE)) hits.add('bold');
  return hits.size ? hits : new Set(['safe']);
}

function duracionDe(a, estela, conc, L) {
  let puntos = cuenta(a, L.fondo) * 2 - cuenta(a, L.volatil);
  if (conc === 'lasting' || conc === 'max') puntos += 1;
  else if (conc === 'light') puntos -= 1;
  if (estela === 'strong' || estela === 'intense') puntos += 1;
  else if (estela === 'soft') puntos -= 1;
  return puntos >= 3 ? 'lasting' : 'light';
}

function nucleoDe(sku) {
  const m = String(sku || '').match(/(PE-[A-Z0-9]+-[A-Z]-\d+)/);
  return m ? m[1] : null;
}

function anchoDeFoto(url) {
  if (!url) return '';
  const u = url.startsWith('//') ? 'https:' + url : url;
  const [base, cola] = u.split('?');
  const v = (cola || '').split('&').filter(x => x.startsWith('v='));
  return base + '?' + [...v, 'width=800'].join('&');
}

/**
 * build-catalog.construir() para un producto que solo tiene la tienda.
 *
 * `fila` tiene la forma de una fila de data/shopify-catalog.tsv: handle,
 * title, vendor, type, sku, price, compare, available, image, y accords /
 * top / middle / base ya separados por `|`. Devuelve null si la descripcion
 * no trae acordes: sin ellos no hay a que huele y el motor no podria
 * juzgarlo (tampoco compite en el armado completo).
 *
 * `presencia` es la estela revisada a mano (data/tag-corrections.tsv), como
 * `presencia_revisada` en frag_merge.aplicar. Un perfume nuevo no la tiene;
 * existe para que la prueba compare con lo que hizo el armado.
 */
export function armarDesdeTienda(fila, reglas, presencia = null) {
  if (!fila.accords) return null;
  const r = prepararReglas(reglas);
  const L = r._listas;

  const notas = [];
  for (const col of ['top', 'middle', 'base']) {
    for (const en of String(fila[col] || '').split('|').filter(Boolean)) {
      const es = r.notas[en];
      if (!es || es === '-') continue;
      if (!notas.includes(es)) notas.push(es);
    }
  }
  const acordes = acordesDe(fila.accords.split('|').filter(Boolean), r);
  const estela = presencia || estelaEstimada(acordes, L);

  const titulo = String(fila.title || '');
  const t = titulo.toLowerCase();
  const genero = (L.genero.find(([, re]) => re.test(t)) || [])[0]
              || r.generoTienda[fila.type] || 'unisex';
  const marca = String(fila.vendor || '');
  const b = marca.toLowerCase();
  const escuela = r.arabes.some(h => b.includes(h)) ? 'arabic'
                : r.disenador.some(h => b.includes(h)) ? 'designer' : '';
  const conc = (L.conc.find(([, re]) => re.test(t)) || ['unknown'])[0];
  const tipo = L.set.test(titulo) ? 'set' : L.mist.test(titulo) ? 'mist' : 'perfume';

  const a = conjunto(acordes);
  const tags = new Set([estela]);
  for (const [tag, disparan] of Object.entries(L.estilo)) if (corta(a, disparan)) tags.add(tag);
  for (const x of climasDe(a, L)) tags.add(x);
  for (const x of ocasionesDe(a, estela, L)) tags.add(x);
  for (const x of riesgosDe(a, escuela, L)) tags.add(x);

  const sku = String(fila.sku || '').replace(/^CP_/, '');
  const n = nucleoDe(sku);
  const precio = Number(fila.price || 0);
  /*  build-catalog.assign_risk parte por la mediana de (-consenso, sku). Un
   *  nuevo no trae votos, asi que nunca es "viral". */
  const consenso = (tags.has('safe') ? 1 : 0) - (tags.has('bold') ? 1 : 0);
  const corte = r.riesgoCorte;
  const seguro = consenso > corte.consenso || (consenso === corte.consenso && sku <= corte.sku);

  return {
    brand: marca, model: titulo, sku,
    part: n ? 'ZX_' + n : 'H_' + fila.handle,
    gender: genero, stock: 1, available: fila.available === true || fila.available === '1',
    salePrice: Math.round(precio * 100) / 100,
    listPrice: Math.round((Number(fila.compare || 0) || precio) * 100) / 100,
    conc, school: escuela, kind: tipo, notes: notas, accords: acordes,
    tags: [...tags].sort(), image: anchoDeFoto(fila.image),
    url: TIENDA_URL + fila.handle, sheet: false, retouched: false,
    fragSource: 'Descripcion de la tienda',
    lasts: duracionDe(a, estela, conc, L),
    risk: seguro ? 'safe' : 'strong',
    nuevo: true
  };
}

/** La ficha de /products/<handle>.js en la forma de una fila del armado. */
function filaDeProducto(js, reglas) {
  const v = (js.variants || [])[0] || {};
  return {
    handle: js.handle, title: js.title, vendor: js.vendor, type: js.type,
    sku: v.sku || '', price: (js.price || 0) / 100,
    compare: (js.compare_at_price || 0) / 100, available: !!js.available,
    image: js.featured_image || (js.images || [])[0] || '',
    ...fichaDeDescripcion(js.description, reglas)
  };
}

/**
 * Pone `data` al dia con la tienda. Devuelve la lista nueva de productos, o
 * null si la tienda no contesto como se esperaba (y entonces no se toca nada).
 */
export async function sincronizarConTienda(data, cfg) {
  if (!cfg || !cfg.tienda) return null;
  const vivos = await leerTienda(cfg);
  if (vivos.size < data.products.length * TIENDA_MINIMO) return null;

  const productos = [];
  for (const p of data.products) {
    const q = alDia(p, vivos);
    if (q) productos.push(q);
  }

  const conocidos = new Set([
    ...data.products.map(p => handleDeUrl(p.url)),
    ...data.products.flatMap(p => p.hermanos || []),
    ...(data.otros || [])
  ]);
  /*  Solo los que hoy se pueden comprar: un agotado no compite en el motor
   *  (engine.baseEligible), asi que pedir su ficha seria una peticion
   *  perdida. Si le vuelve a entrar stock, se arma en esa visita. */
  const nuevos = [...vivos.values()].filter(x => !conocidos.has(x.h) && x.a)
    .slice(0, TIENDA_MAX_NUEVOS);
  if (nuevos.length && cfg.reglas) {
    const reglas = await (await fetch(cfg.reglas)).json();
    const fichas = await Promise.all(nuevos.map(x =>
      fetch(raizDeTienda(cfg) + 'products/' + encodeURIComponent(x.h) + '.js')
        .then(r => (r.ok ? r.json() : null)).catch(() => null)));
    for (const js of fichas) {
      if (!js) continue;
      const p = armarDesdeTienda(filaDeProducto(js, reglas), reglas);
      if (p) productos.push(p);
    }
  }
  /*  Dentro de la tienda, la ficha se abre en el MISMO sitio: el catalogo
   *  trae www.cacheperfume.com y el dominio principal es otro (redirige a
   *  www.cacheperfumes.com), asi que cada clic daba un salto de mas y, con
   *  la tienda en otro idioma, caia en el principal. Relativa a
   *  routes.root_url se queda en el dominio y el idioma de la pagina. */
  const aqui = raizDeTienda(cfg) + 'products/';
  for (const p of productos) {
    const h = handleDeUrl(p.url);
    if (h) p.url = aqui + h;
  }
  return productos;
}
