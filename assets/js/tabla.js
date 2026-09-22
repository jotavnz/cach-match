/**
 * Caché Match — tabla del panel: buscador, orden, filtros y paginación.
 *
 * Las seis tablas del panel necesitaban lo mismo, asi que esto se escribe una
 * vez y no seis. Cada tabla trae sus columnas y sus filtros; el resto
 * (buscar, ordenar, paginar, estados vacios) es igual para todas y se comporta
 * igual, que es lo que hace que el panel se pueda usar sin aprenderselo.
 *
 * El filtrado es en memoria a proposito: el panel ya se trae las filas de
 * Supabase de una vez, y con estos volumenes (miles, no millones) buscar en el
 * navegador es instantaneo y no gasta una peticion por tecla.
 */

const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Texto plano de una fila, para el buscador. Sin acentos ni mayusculas. */
function normalizar(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * @param {HTMLElement} wrap  contenedor vacio; aqui dentro se monta todo
 * @param {object} cfg
 *   cols      [{k, v, num, cls, sort, ancho}]  k = titulo, v = f => html
 *   buscarEn  f => string   lo que mira el buscador de esa fila
 *   orden     {col, dir}    columna inicial ('' = sin ordenar) y 'asc'|'desc'
 *   filtros   [{id, label, opciones:[{v,txt}], test:(fila,valor)=>bool}]
 *   porPagina numero de filas por pagina
 *   onClick   f => void     si se pasa, las filas son clicables
 *   sel       f => bool     marca la fila seleccionada
 *   vacio     texto cuando no hay ninguna fila
 *   sinCoincidencias texto cuando el filtro deja la tabla vacia
 */
export function crearTabla(wrap, cfg) {
  const estado = {
    filas: [],
    q: '',
    orden: cfg.orden ? { ...cfg.orden } : { col: '', dir: 'desc' },
    filtros: {},
    pagina: 0,
    porPagina: cfg.porPagina || 10,
    // El texto de "no hay nada" puede cambiar desde fuera: si el panel esta
    // acotado por fechas, "todavia no hay matches" seria mentira —los hay,
    // pero no en ese rango—.
    vacio: cfg.vacio || 'Todavía no hay datos.'
  };
  (cfg.filtros || []).forEach(f => { estado.filtros[f.id] = ''; });

  wrap.innerHTML = `
    <div class="tools">
      <label class="buscador">
        <span class="lupa" aria-hidden="true">⌕</span>
        <input type="search" placeholder="${esc(cfg.buscarTxt || 'Buscar…')}"
               aria-label="Buscar en la tabla">
      </label>
      ${(cfg.filtros || []).map(f => `
        <label class="filtro">
          <span>${esc(f.label)}</span>
          <select data-filtro="${esc(f.id)}">
            <option value="">Todos</option>
            ${f.opciones.map(o => `<option value="${esc(o.v)}">${esc(o.txt)}</option>`).join('')}
          </select>
        </label>`).join('')}
      <span class="tools-n" data-n></span>
    </div>
    <div class="scroll-x"><table class="tbl"></table></div>
    <div class="pager">
      <button class="btn ghost" data-pg="-1" type="button">Anterior</button>
      <span class="pager-n" data-pgn></span>
      <button class="btn ghost" data-pg="1" type="button">Siguiente</button>
      <label class="pager-tam">
        <span>Filas</span>
        <select data-tam>
          ${[10, 25, 50, 100].map(n =>
            `<option value="${n}"${n === (cfg.porPagina || 10) ? ' selected' : ''}>${n}</option>`).join('')}
        </select>
      </label>
    </div>`;

  const inputBuscar = wrap.querySelector('.buscador input');
  const tabla = wrap.querySelector('.tbl');
  const pager = wrap.querySelector('.pager');
  const pagerN = wrap.querySelector('[data-pgn]');
  const totalN = wrap.querySelector('[data-n]');

  inputBuscar.addEventListener('input', () => {
    estado.q = inputBuscar.value.trim();
    estado.pagina = 0;
    pintar();
  });

  wrap.querySelectorAll('[data-filtro]').forEach(sel => {
    sel.addEventListener('change', () => {
      estado.filtros[sel.dataset.filtro] = sel.value;
      estado.pagina = 0;
      pintar();
    });
  });

  wrap.querySelectorAll('[data-pg]').forEach(b => {
    b.addEventListener('click', () => {
      estado.pagina += Number(b.dataset.pg);
      pintar();
      wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  /*  Cuantas filas se ven. Por defecto diez: una tabla de veinticinco obliga a
   *  bajar para ver donde acaba, y con siete tablas en la pagina eso era todo
   *  el rato. Quien quiera mas, lo sube aqui. */
  wrap.querySelector('[data-tam]').addEventListener('change', e => {
    estado.porPagina = Number(e.target.value) || 10;
    estado.pagina = 0;
    pintar();
  });

  /** Las filas que sobreviven al buscador y a los filtros, ya ordenadas. */
  function visibles() {
    let f = estado.filas;

    for (const def of (cfg.filtros || [])) {
      const v = estado.filtros[def.id];
      if (v) f = f.filter(fila => def.test(fila, v));
    }

    if (estado.q) {
      // Cada palabra por separado: "maria dior" encuentra las filas que
      // tienen las dos, en cualquier orden.
      const terminos = normalizar(estado.q).split(/\s+/).filter(Boolean);
      f = f.filter(fila => {
        const heno = normalizar(cfg.buscarEn ? cfg.buscarEn(fila) : JSON.stringify(fila));
        return terminos.every(t => heno.includes(t));
      });
    }

    const col = cfg.cols.find(c => c.k === estado.orden.col);
    if (col && col.sort) {
      const dir = estado.orden.dir === 'asc' ? 1 : -1;
      f = [...f].sort((a, b) => {
        const x = col.sort(a), y = col.sort(b);
        // Lo que falta siempre al final, se ordene como se ordene: si no, una
        // columna con huecos se llena de vacios arriba y no se ve nada.
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        if (typeof x === 'string' || typeof y === 'string') {
          return String(x).localeCompare(String(y), 'es') * dir;
        }
        return (x - y) * dir;
      });
    }
    return f;
  }

  function pintar() {
    const filas = visibles();
    const paginas = Math.max(1, Math.ceil(filas.length / estado.porPagina));
    estado.pagina = Math.max(0, Math.min(estado.pagina, paginas - 1));
    const desde = estado.pagina * estado.porPagina;
    const vista = filas.slice(desde, desde + estado.porPagina);

    const filtrando = estado.q || Object.values(estado.filtros).some(Boolean);
    totalN.textContent = filtrando
      ? `${filas.length} de ${estado.filas.length}`
      : `${estado.filas.length}`;

    if (!estado.filas.length) {
      tabla.innerHTML = `<tbody><tr><td class="vacio">${esc(estado.vacio)}</td></tr></tbody>`;
      pager.querySelector('[data-pg="-1"]').hidden = true;
      pager.querySelector('[data-pg="1"]').hidden = true;
      pagerN.hidden = true;
      return;
    }
    if (!filas.length) {
      tabla.innerHTML = `<tbody><tr><td class="vacio">${
        esc(cfg.sinCoincidencias || 'Nada coincide con lo que buscas.')}</td></tr></tbody>`;
      pager.querySelector('[data-pg="-1"]').hidden = true;
      pager.querySelector('[data-pg="1"]').hidden = true;
      pagerN.hidden = true;
      return;
    }

    tabla.innerHTML =
      `<thead><tr>${cfg.cols.map(c => {
        const activa = estado.orden.col === c.k;
        const flecha = activa ? (estado.orden.dir === 'asc' ? ' ↑' : ' ↓') : '';
        return `<th class="${c.num ? 'num' : ''}${c.sort ? ' orden' : ''}${activa ? ' is-orden' : ''}"
          ${c.sort ? `data-col="${esc(c.k)}" role="button" tabindex="0"
             aria-label="Ordenar por ${esc(c.k)}"` : ''}>${esc(c.k)}${flecha}</th>`;
      }).join('')}</tr></thead>`
      + `<tbody>${vista.map((f, i) => {
          const marcada = cfg.sel && cfg.sel(f) ? ' is-sel' : '';
          const clase = cfg.onClick ? ` class="clickable${marcada}"` : (marcada ? ` class="is-sel"` : '');
          return `<tr${clase} data-i="${desde + i}">${cfg.cols.map(c =>
            `<td class="${c.num ? 'num ' : ''}${c.cls || ''}">${c.v(f)}</td>`).join('')}</tr>`;
        }).join('')}</tbody>`;

    tabla.querySelectorAll('th.orden').forEach(th => {
      const activar = () => {
        const c = th.dataset.col;
        if (estado.orden.col === c) {
          estado.orden.dir = estado.orden.dir === 'asc' ? 'desc' : 'asc';
        } else {
          estado.orden = { col: c, dir: 'desc' };
        }
        estado.pagina = 0;
        pintar();
      };
      th.addEventListener('click', activar);
      th.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activar(); }
      });
    });

    if (cfg.onClick) {
      tabla.querySelectorAll('tbody tr').forEach(tr => {
        tr.addEventListener('click', () => cfg.onClick(filas[Number(tr.dataset.i)]));
      });
    }

    // El pager no se esconde aunque haya una sola pagina: el selector de
    // filas vive aqui y tiene que poder tocarse igual.
    pager.querySelector('[data-pg="-1"]').hidden = paginas <= 1;
    pager.querySelector('[data-pg="1"]').hidden = paginas <= 1;
    pagerN.hidden = paginas <= 1;
    pagerN.textContent = `Página ${estado.pagina + 1} de ${paginas}`;
    pager.querySelector('[data-pg="-1"]').disabled = estado.pagina === 0;
    pager.querySelector('[data-pg="1"]').disabled = estado.pagina >= paginas - 1;
  }

  return {
    /** Cambia los datos conservando lo que el usuario estaba mirando. */
    datos(filas) { estado.filas = filas || []; pintar(); },
    repintar: pintar,
    /** Fija un filtro desde fuera (por ejemplo, al tocar una persona). */
    filtrar(id, valor) {
      estado.filtros[id] = valor || '';
      const sel = wrap.querySelector(`[data-filtro="${id}"]`);
      if (sel) sel.value = valor || '';
      estado.pagina = 0;
      pintar();
    },
    /** Cambia el texto de "no hay nada" (lo usa el rango de fechas). */
    vacioEs(txt) { estado.vacio = txt; pintar(); },
    buscar(texto) {
      estado.q = texto || '';
      inputBuscar.value = estado.q;
      estado.pagina = 0;
      pintar();
    },
    nodo: wrap
  };
}

export { esc, normalizar };
