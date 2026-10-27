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
import { SHOPIFY } from './recursos.js';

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
  /*  El avion de papel del post tambien comparte (data-act="share"), pero es
   *  parte del dibujo de la publicacion: se queda. */
  copia.querySelectorAll('.rate, .hay-mas, .flip-btn, [data-act="share"]:not(.post-enviar),'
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
      /*  Se coloca con numeros dentro de su caja, no confiando en la maqueta
       *  del padre. El pseudo-elemento iba centrado por un `grid`, y al
       *  meterlo como hijo de verdad quedaba descolgado fuera del circulo.
       *  Con `position:absolute` y left/top calculados cae donde tiene que
       *  caer, mida lo que mida el contenedor. */
      const caja = a[i].getBoundingClientRect();
      const anchoM = parseFloat(cs.width) || 0;
      const altoM = parseFloat(cs.height) || 0;
      const img = document.createElement('img');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pintado);
      img.alt = '';
      img.width = Math.round(anchoM);
      img.height = Math.round(altoM);
      img.style.cssText = 'position:absolute;display:block;'
        + `left:${Math.round((caja.width - anchoM) / 2)}px;`
        + `top:${Math.round((caja.height - altoM) / 2)}px;`
        + `width:${Math.round(anchoM)}px;height:${Math.round(altoM)}px;`;
      b[i].style.position = 'relative';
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
      /*  En la tienda, solo las fuentes del Match. El theme declara las suyas
       *  y entre ellas un "DM Sans" con solo dos grosores (500 y 800): se
       *  incrustaban, el texto de 400 salia con el de 500, mas ancho, y en la
       *  imagen "de afinidad" se partia en dos lineas encima del parrafo. La
       *  hoja de Google se pide con crossorigin para poder leerla. */
      if (SHOPIFY && !/fonts\.googleapis\.com|cache-match/.test(hoja.href || '')) continue;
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
/**
 * Saca las imagenes del SVG y apunta donde hay que dibujarlas.
 *
 * **Safari no pinta imagenes dentro de `foreignObject`.** El marco llegaba con
 * su texto y sus fondos y sin una sola foto: ni el frasco, ni las notas, ni
 * los acordes. Es un fallo viejo de WebKit y no hay forma de rodearlo desde el
 * SVG, ni siquiera incrustandolas como `data:`.
 *
 * Asi que no se le pide al SVG que las pinte. Se mide donde cae cada una, se
 * quitan del clon, y despues se dibujan sobre el lienzo con `drawImage`, que
 * funciona en todas partes. El SVG se queda con lo que si sabe hacer: texto,
 * fondos y bordes.
 */
function apuntarImagenes(raiz) {
  const base = raiz.getBoundingClientRect();
  const fichas = [];
  for (const img of [...raiz.querySelectorAll('img')]) {
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height) { img.remove(); continue; }
    const cs = getComputedStyle(img);

    /*  El redondeo casi nunca esta en la imagen: esta en la caja que la
     *  recorta —la pieza de nota, el circulo del acorde— con `overflow:
     *  hidden`. Se busca hacia arriba el primer ancestro que recorte y se usa
     *  su forma, que es la que se ve. */
    let clip = null;
    let n = img.parentElement;
    while (n && n !== raiz.parentElement) {
      const c = getComputedStyle(n);
      if (/hidden|clip/.test(c.overflow + c.overflowX + c.overflowY)) {
        const nr = n.getBoundingClientRect();
        clip = { x: nr.left - base.left, y: nr.top - base.top,
                 w: nr.width, h: nr.height, radio: parseFloat(c.borderRadius) || 0 };
        break;
      }
      n = n.parentElement;
    }

    fichas.push({
      src: img.currentSrc || img.src,
      x: r.left - base.left,
      y: r.top - base.top,
      w: r.width,
      h: r.height,
      ajuste: cs.objectFit || 'fill',
      radio: parseFloat(cs.borderRadius) || 0,
      // el frasco va en `multiply` para comerse su fondo blanco: sin esto, en
      // la imagen salia con el cuadro blanco encima del fondo de la foto
      mezcla: cs.mixBlendMode && cs.mixBlendMode !== 'normal' ? cs.mixBlendMode : null,
      clip
    });
    img.remove();
  }
  return fichas;
}

/**
 * Los textos que van ENCIMA de una imagen, para repintarlos despues.
 *
 * Las imagenes se dibujan sobre el lienzo ya rasterizado, asi que tapan lo que
 * el SVG hubiera pintado en su sitio. En la pieza solo pasa con las etiquetas
 * de la tira de notas —LAUREL, MANZANA ROJA— que van sobre la foto: sin esto
 * desaparecian.
 *
 * Se apuntan los que se solapan con alguna imagen y se vuelven a pintar a
 * mano al final, con su misma tipografia y su sombra.
 */
function apuntarTextosEncima(raiz, fichas) {
  const base = raiz.getBoundingClientRect();
  const out = [];
  for (const n of raiz.querySelectorAll('*')) {
    if (n.children.length) continue;                 // solo hojas con texto
    const txt = (n.textContent || '').trim();
    if (!txt) continue;
    const r = n.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const x = r.left - base.left, y = r.top - base.top;
    const encima = fichas.some(f =>
      !(x + r.width < f.x || x > f.x + f.w || y + r.height < f.y || y > f.y + f.h));
    if (!encima) continue;
    const cs = getComputedStyle(n);
    out.push({
      txt: cs.textTransform === 'uppercase' ? txt.toUpperCase() : txt,
      x, y, w: r.width,
      fuente: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily}`,
      alto: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2,
      tam: parseFloat(cs.fontSize) || 10,
      color: cs.color,
      espaciado: parseFloat(cs.letterSpacing) || 0,
      sombra: cs.textShadow && cs.textShadow !== 'none' ? cs.textShadow : null
    });
    n.textContent = '';    // que el SVG no lo pinte dos veces
  }
  return out;
}

/** Pinta un texto con separacion entre letras, que canvas no sabe solo. */
function textoConEspaciado(ctx, txt, x, y, sep) {
  if (!sep) { ctx.fillText(txt, x, y); return; }
  let cx = x;
  for (const ch of txt) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + sep; }
}

/** Ancho de un texto contando la separacion entre letras. */
function anchoCon(ctx, txt, sep) {
  return ctx.measureText(txt).width + (sep ? sep * Math.max(0, txt.length - 1) : 0);
}

/** Repinta los textos que quedaron debajo de las imagenes. */
function dibujarTextos(ctx, textos, dx, dy) {
  for (const t of textos) {
    ctx.save();
    ctx.font = t.fuente;
    ctx.fillStyle = t.color;
    ctx.textBaseline = 'top';
    if (t.sombra) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1; }

    // Se parte en lineas igual que lo haria la caja.
    const palabras = t.txt.split(/\s+/);
    const lineas = [];
    let linea = '';
    for (const w of palabras) {
      const prueba = linea ? linea + ' ' + w : w;
      if (linea && anchoCon(ctx, prueba, t.espaciado) > t.w) { lineas.push(linea); linea = w; }
      else linea = prueba;
    }
    if (linea) lineas.push(linea);

    // El hueco sobrante se reparte: la caja centra su contenido en vertical.
    const alto = lineas.length * t.alto;
    let y = t.y + dy + Math.max(0, (t.altoCaja || alto) - alto) / 2;
    for (const l of lineas) {
      textoConEspaciado(ctx, l, t.x + dx, y + (t.alto - t.tam) / 2, t.espaciado);
      y += t.alto;
    }
    ctx.restore();
  }
}

/** Un rectangulo con las esquinas redondeadas, para recortar. */
function caminoRedondo(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, rr); return; }
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Dibuja las imagenes apuntadas sobre el lienzo, respetando `object-fit`. */
async function dibujarImagenes(ctx, fichas, dx, dy) {
  for (const f of fichas) {
    const img = await new Promise(res => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = f.src;
      setTimeout(() => res(null), 6000);
    });
    if (!img || !img.naturalWidth) continue;

    ctx.save();
    if (f.clip) {
      caminoRedondo(ctx, f.clip.x + dx, f.clip.y + dy, f.clip.w, f.clip.h, f.clip.radio);
      ctx.clip();
    } else if (f.radio) {
      caminoRedondo(ctx, f.x + dx, f.y + dy, f.w, f.h, f.radio);
      ctx.clip();
    }

    const ar = img.naturalWidth / img.naturalHeight;
    let w = f.w, h = f.h, x = f.x + dx, y = f.y + dy;
    if (f.ajuste === 'cover' || f.ajuste === 'contain') {
      const k = f.ajuste === 'cover'
        ? Math.max(f.w / img.naturalWidth, f.h / img.naturalHeight)
        : Math.min(f.w / img.naturalWidth, f.h / img.naturalHeight);
      w = img.naturalWidth * k;
      h = img.naturalHeight * k;
      x += (f.w - w) / 2;
      y += (f.h - h) / 2;
    }
    void ar;
    if (f.mezcla) ctx.globalCompositeOperation = f.mezcla;
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
  }
}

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
  //  Dentro del Match: en la tienda, sus estilos solo llegan ahi.
  (document.querySelector('[data-cache-match]') || document.body).appendChild(banco);
  const alto = Math.ceil(envoltorio.getBoundingClientRect().height);

  /*  Las imagenes salen del SVG y se dibujan luego sobre el lienzo. Se apuntan
   *  AQUI, con el envoltorio todavia montado: fuera del documento no tienen
   *  medidas. Ver `apuntarImagenes`. */
  const fichas = apuntarImagenes(envoltorio);
  const textos = apuntarTextosEncima(envoltorio, fichas);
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
  await dibujarImagenes(ctx, fichas, 0, 0);
  dibujarTextos(ctx, textos, 0, 0);

  return new Promise((res, rej) => {
    canvas.toBlob(b => b ? res(b) : rej(new Error('canvas vacio')), 'image/png');
  });
}
