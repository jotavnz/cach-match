/**
 * Caché Match — paginar una lista.
 *
 * Lo usan el admin en vivo (las tarjetas) y la telemetria de los tótems (los
 * perfumes, las vitrinas, los tótems y la tabla de dias). Todas son listas
 * que hoy son cortas y que crecen solas: un dia con mucha gente en la tienda
 * eran cientos de tarjetas una debajo de otra.
 *
 * Solo dos piezas: el trozo de la lista que toca y los controles. Quien la
 * usa guarda en que pagina va cada lista y repinta al tocar un control
 * (data-pag-lista + data-pag).
 */

/** El trozo de `lista` de la pagina `pagina` (desde 1), ya acotada. */
export function paginar(lista, pagina, porPagina) {
  const total = lista.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const p = Math.min(Math.max(1, pagina || 1), paginas);
  const desde = (p - 1) * porPagina;
  return { items: lista.slice(desde, desde + porPagina), pagina: p, paginas, total,
           desde: total ? desde + 1 : 0, hasta: Math.min(total, desde + porPagina) };
}

/** Los controles: «13–24 de 43» y ‹ ›. Nada si cabe todo en una pagina. */
export function controlesPagina(nombre, info) {
  if (info.paginas <= 1) return '';
  const boton = (pag, txt, etq, apagado) => `<button type="button" class="pag-btn" data-pag-lista="${nombre}"
      data-pag="${pag}" aria-label="${etq}"${apagado ? ' disabled' : ''}>${txt}</button>`;
  return `<nav class="pag" aria-label="Páginas">
    <span class="pag-txt">${info.desde.toLocaleString('es')}–${info.hasta.toLocaleString('es')}
      de ${info.total.toLocaleString('es')}</span>
    <span class="pag-btns">
      ${boton(info.pagina - 1, '‹', 'Página anterior', info.pagina <= 1)}
      <span class="pag-num">${info.pagina} / ${info.paginas}</span>
      ${boton(info.pagina + 1, '›', 'Página siguiente', info.pagina >= info.paginas)}
    </span>
  </nav>`;
}
