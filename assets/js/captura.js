/**
 * Caché Match — captura de la pantalla de resultado.
 *
 * Convierte el resultado TAL COMO SE VE en una imagen: la maqueta de
 * escritorio en escritorio y la de movil en movil. No es una composicion
 * aparte que haya que mantener en paralelo, que es lo que pasaba con la
 * tarjeta 1080x1920: la pantalla cambiaba y la tarjeta se quedaba diciendo
 * cosas de una maqueta anterior.
 *
 * Como: se clona el nodo, se le pegan los estilos ya calculados, se meten las
 * imagenes y la tipografia dentro como datos, y todo eso se pinta en un
 * <canvas> a traves de un SVG con <foreignObject>. Sin librerias.
 *
 * Lo delicado, y por que cada paso esta donde esta:
 *
 *  - Los estilos hay que CALCULARLOS y pegarlos uno a uno. Dentro del SVG no
 *    existen las hojas de estilo de la pagina, asi que un clon a secas sale
 *    sin maquetar.
 *  - Las imagenes tienen que ir como `data:`. Una URL externa no se carga
 *    dentro del SVG, y aunque se cargara dejaria el canvas contaminado y no
 *    se podria exportar.
 *  - La tipografia igual: se incrusta el woff2 en base64. Si no, el texto
 *    sale con la fuente del sistema y no se parece a la pantalla.
 */

/** Propiedades que NO se copian: o no pintan, o estorban dentro del SVG. */
const FUERA = new Set([
  'animation', 'animation-name', 'animation-duration', 'animation-delay',
  'transition', 'transition-property', 'transition-duration',
  'cursor', 'pointer-events', 'scroll-behavior', 'user-select',
  '-webkit-user-select', 'touch-action', 'will-change', 'contain',
  'view-transition-name', 'overflow-anchor'
]);

/** Copia los estilos ya calculados de `origen` a `copia`, rama por rama. */
function pegarEstilos(origen, copia) {
  const a = origen.querySelectorAll('*');
  const b = copia.querySelectorAll('*');
  const uno = (o, c) => {
    const cs = getComputedStyle(o);
    let txt = '';
    for (const prop of cs) {
      if (FUERA.has(prop)) continue;
      const v = cs.getPropertyValue(prop);
      if (v) txt += prop + ':' + v + ';';
    }
    c.setAttribute('style', txt);
  };
  uno(origen, copia);
  for (let i = 0; i < a.length && i < b.length; i++) uno(a[i], b[i]);
}

/**
 * Aplana la tarjeta que gira.
 *
 * `foreignObject` no respeta `backface-visibility` ni las rotaciones 3D: la
 * cara de detras —«Por qué este y no otro»— salia ENCIMA y con el texto en
 * espejo, y la de delante no salia. Aqui se tira la trasera y se le quitan
 * a la delantera el posicionamiento y las transformaciones, que es lo que la
 * dejaba fuera de sitio.
 */
function aplanar(copia) {
  copia.querySelectorAll('.face-b').forEach(n => n.remove());
  /*  Fuera lo que se toca. Una imagen para mandar por WhatsApp con un boton
   *  de «Compartir mi match» dentro se lee como una captura de pantalla mal
   *  hecha; y las estrellas vacias parecen una valoracion de cero. Se van los
   *  botones de la aplicacion y la fila de votar, y se queda todo lo que
   *  cuenta algo: el perfume, la afinidad, el motivo y los acordes. El boton
   *  de la pieza compartible —«Consíguelo en Caché»— SI se queda: ese es
   *  parte de lo que se comparte, no de la interfaz. */
  copia.querySelectorAll('.rate, .hay-mas, .flip-btn, [data-act="share"],'
    + ' [data-act="reset"], [data-act="flip"], .acordes-ayuda, .acordes-tip,'
    /*  Lo de comentar tampoco: un campo de «Añade un comentario…» y un globo
     *  de «Deja tu feedback» dentro de una imagen que se manda por WhatsApp
     *  se leen como una captura de pantalla, no como una pieza. */
    + ' .coment-form, .coment-eco, .fb-tip, .fb-tip-txt')
    .forEach(n => n.remove());

  /*  OJO con `mix-blend-mode`: dentro del SVG se rasteriza a NADA.
   *
   *  Aqui NO se toca, a proposito. Las fotos de frasco llevan `multiply` para
   *  que su recuadro blanco desaparezca contra la tarjeta, y en la captura de
   *  la pantalla eso funciona: el frasco sale recortado como debe.
   *
   *  Se probo a apagarlo para todo y fue peor: el escritorio salia con un
   *  rectangulo blanco detras del frasco. Donde si hay que apagarlo es en las
   *  piezas que se componen a mano —la de historia—, y ahi se hace en el
   *  propio elemento, con el fondo en blanco para que no se note. */
  copia.querySelectorAll('.flip, .flip-in, .face, .face-a').forEach(n => {
    n.style.transform = 'none';
    n.style.transformStyle = 'flat';
    n.style.backfaceVisibility = 'visible';
    n.style.perspective = 'none';
    n.style.position = 'static';
    n.style.visibility = 'visible';
    n.style.opacity = '1';
    n.style.height = 'auto';
  });
}

/**
 * Un `data:` a partir de una URL, o null si no se deja.
 *
 * Dos caminos, y el segundo importa: hay navegadores —Safari en iPhone sobre
 * todo— donde el `fetch` a otro dominio falla aunque la imagen se este viendo
 * en pantalla. Cuando eso pasa, la foto del frasco desaparecia de la imagen
 * compartida y quedaba un hueco blanco, que es justo lo que se reporto desde
 * un movil mientras en el escritorio salia bien.
 *
 * El respaldo carga la imagen como `<img crossOrigin>` y la pasa por un
 * canvas: es otra via distinta, con sus propias reglas, y suele funcionar
 * donde el `fetch` no.
 */
async function aDatos(url) {
  try {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (r.ok) {
      const blob = await r.blob();
      const d = await new Promise(res => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = () => res(null);
        fr.readAsDataURL(blob);
      });
      if (d) return d;
    }
  } catch { /* se prueba el otro camino */ }
  return porCanvas(url);
}

/** Respaldo: cargar la imagen y sacarla del canvas. */
function porCanvas(url) {
  return new Promise(res => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const fin = () => res(null);
    img.onerror = fin;
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        res(c.toDataURL('image/png'));
      } catch { fin(); }      // SecurityError: el canvas quedo contaminado
    };
    img.src = url;
    setTimeout(fin, 6000);
  });
}

/** El texto de un archivo, o null. */
async function textoDe(url) {
  try {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
    return r.ok ? await r.text() : null;
  } catch { return null; }
}

/**
 * Devuelve las marcas que la pagina pinta con un `::before` enmascarado.
 *
 * Los PSEUDO-ELEMENTOS no se clonan: `cloneNode` copia elementos, y los
 * estilos se pegan elemento a elemento. Asi que todo lo que la pagina dibuja
 * con `::before` o `::after` desaparece de la captura sin avisar. Aqui se
 * notaba en el avatar del post: el circulo salia vacio, sin la marca CACHÉ,
 * que es justo la firma de la pieza que se comparte.
 *
 * Se resuelve poniendo un elemento DE VERDAD con el mismo SVG. Y como la
 * mascara solo usa la silueta y el color lo pone `currentColor`, hay que
 * recolorearlo: se le mete una regla dentro que pinta todo del color que
 * tenia el original.
 */
async function pintarMascaras(origen, copia) {
  const a = [origen, ...origen.querySelectorAll('*')];
  const b = [copia, ...copia.querySelectorAll('*')];
  for (let i = 0; i < a.length && i < b.length; i++) {
    for (const pseudo of ['::before', '::after']) {
      const cs = getComputedStyle(a[i], pseudo);
      const fuente = cs.maskImage && cs.maskImage !== 'none'
        ? cs.maskImage : cs.webkitMaskImage;
      const m = /url\(["']?([^)"']+)["']?\)/.exec(fuente || '');
      if (!m) continue;
      const svg = await textoDe(m[1]);
      if (!svg) continue;
      const color = getComputedStyle(a[i]).color || '#000';
      const pintado = svg.replace(/<svg([^>]*)>/i,
        `<svg$1><style>*{fill:${color};stroke:${color}}</style>`);
      const img = document.createElement('img');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pintado);
      img.alt = '';
      img.style.cssText = `width:${cs.width};height:${cs.height};display:block;`;
      b[i].appendChild(img);
    }
  }
}

/** Mete dentro las fotos. Las que no se dejan, se quitan. */
async function meterImagenes(copia) {
  const imgs = [...copia.querySelectorAll('img')];
  await Promise.all(imgs.map(async img => {
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith('data:')) return;
    const d = await aDatos(src);
    if (d) img.setAttribute('src', d);
    else img.remove();          // mejor sin foto que con el hueco roto
  }));
}

/** El woff2 de Inter, en una regla @font-face lista para incrustar. */
let fuenteCache = null;
async function reglaDeFuente() {
  if (fuenteCache !== null) return fuenteCache;
  fuenteCache = '';
  try {
    for (const hoja of document.styleSheets) {
      let reglas;
      try { reglas = hoja.cssRules; } catch { continue; }   // hoja de otro origen
      for (const r of reglas || []) {
        if (r.type !== CSSRule.FONT_FACE_RULE) continue;
        const m = /url\(["']?([^)"']+)["']?\)/.exec(r.style.getPropertyValue('src'));
        if (!m) continue;
        const d = await aDatos(new URL(m[1], hoja.href || location.href).href);
        if (!d) continue;
        fuenteCache += `@font-face{font-family:${r.style.getPropertyValue('font-family')};`
          + `font-style:${r.style.getPropertyValue('font-style') || 'normal'};`
          + `font-weight:${r.style.getPropertyValue('font-weight') || '400'};`
          + `src:url(${d});}`;
      }
    }
  } catch { /* se dibuja con la fuente del sistema */ }
  return fuenteCache;
}

/**
 * Captura un nodo y devuelve un PNG.
 *
 * `escala` 2 da una imagen nitida en pantallas normales sin dispararse de
 * peso; en movil el nodo es estrecho, asi que se sube a 3.
 */
export async function capturar(nodo, {
  escala = 2,
  fondo = '#f2efe6',
  relleno = 0,          // margen alrededor, solo en la imagen
  extra = null,         // bloque que se añade dentro, solo en la imagen
  dondeExtra = '.face-a'
} = {}) {
  const rect = nodo.getBoundingClientRect();
  const w = Math.ceil(rect.width);

  const copia = nodo.cloneNode(true);
  pegarEstilos(nodo, copia);
  aplanar(copia);

  /*  `extra` se añade DESPUES de pegar los estilos, a proposito: no tiene
   *  pareja en el original, asi que el recorrido en paralelo se desalinearia
   *  y todo lo de despues saldria con los estilos del vecino. Por eso viene
   *  ya con sus estilos en linea. */
  if (extra) {
    const destino = copia.querySelector(dondeExtra) || copia;
    destino.appendChild(extra);
  }

  await pintarMascaras(nodo, copia);
  await meterImagenes(copia);

  /*  El clon se mide solo: se le fija el ancho y se deja que crezca a lo alto.
   *
   *  `position: static` no es un adorno. Si el nodo original estaba fuera de
   *  la vista con `position: fixed` —como el banco donde se monta la pieza de
   *  historia— el clon heredaba ese `fixed`, salia del flujo, el envoltorio
   *  medía CERO y el canvas quedaba vacio. El error que daba, «canvas vacio»,
   *  no apuntaba a nada de esto. */
  copia.style.width = w + 'px';
  copia.style.margin = '0';
  copia.style.position = 'static';
  copia.style.left = 'auto';
  copia.style.top = 'auto';
  copia.style.transform = 'none';
  copia.style.opacity = '1';
  copia.style.visibility = 'visible';

  const css = await reglaDeFuente();
  const envoltorio = document.createElement('div');
  envoltorio.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  envoltorio.style.cssText = `width:${w + relleno * 2}px;background:${fondo};`
    + `padding:${relleno}px;box-sizing:border-box;`;
  if (css) {
    const st = document.createElement('style');
    st.textContent = css;
    envoltorio.appendChild(st);
  }
  envoltorio.appendChild(copia);

  /*  El alto se MIDE, no se hereda del original: el bloque añadido y el
   *  margen cambian cuanto ocupa. Se monta fuera de la vista, se mide y se
   *  quita. Heredando el alto del nodo, la imagen salia cortada por abajo. */
  const banco = document.createElement('div');
  banco.style.cssText = 'position:fixed;left:-99999px;top:0;visibility:hidden;';
  banco.appendChild(envoltorio);
  document.body.appendChild(banco);
  const alto = Math.ceil(envoltorio.getBoundingClientRect().height);
  banco.remove();

  const W = w + relleno * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${alto}">`
    + `<foreignObject width="100%" height="100%">`
    + new XMLSerializer().serializeToString(envoltorio)
    + `</foreignObject></svg>`;

  const img = new Image();
  img.decoding = 'sync';
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = () => rej(new Error('el SVG de la captura no se pudo pintar'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });

  const canvas = document.createElement('canvas');
  canvas.width = W * escala;
  canvas.height = alto * escala;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.drawImage(img, 0, 0);

  return new Promise((res, rej) => {
    canvas.toBlob(b => b ? res(b) : rej(new Error('canvas vacio')), 'image/png');
  });
}
