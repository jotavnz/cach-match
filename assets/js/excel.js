/**
 * Caché Match — un Excel (.xlsx) con varias pestañas, armado en el navegador.
 *
 * Lo usa la Telemetria para su descarga (admin.js). Un CSV no puede tener
 * pestañas, y para separar la web de los tótems hacian falta. No se carga
 * ninguna libreria: un .xlsx es un zip de unos pocos XML, y aqui se escriben
 * esos XML y el zip sin comprimir (metodo «store», con su CRC32), que Excel,
 * Numbers y Google Sheets abren igual.
 *
 * Cada hoja es { nombre, anchos, filas, fijar }. Cada fila es una lista de
 * celdas; una celda es un texto, un numero, null (vacia) o
 * { v, estilo } con estilo 'titulo', 'encabezado', 'seccion' o 'nota'.
 * `fijar` deja quieta la fila de encabezados (y le pone filtros) al bajar.
 */

const XL_ESTILOS = { normal: 0, encabezado: 1, titulo: 2, seccion: 3, nota: 4 };

/** Texto valido dentro del XML: sin caracteres de control y con lo especial escapado. */
function xlTexto(s) {
  return String(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

/** A1, B1 … Z1, AA1: la columna de Excel de la posicion i (desde 0). */
function xlColumna(i) {
  let s = '';
  for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
  return s;
}

function xlHoja(hoja) {
  const filas = hoja.filas.map((fila, r) => {
    const celdas = fila.map((celda, c) => {
      if (celda === null || celda === undefined || celda === '') return '';
      const v = typeof celda === 'object' ? celda.v : celda;
      const s = typeof celda === 'object' ? XL_ESTILOS[celda.estilo] || 0 : 0;
      const ref = xlColumna(c) + (r + 1);
      const estilo = s ? ` s="${s}"` : '';
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${estilo}><v>${v}</v></c>`;
      return `<c r="${ref}"${estilo} t="inlineStr"><is><t xml:space="preserve">${xlTexto(v)}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${celdas}</row>`;
  }).join('');
  const columnas = (hoja.anchos || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const ancho = Math.max(1, ...hoja.filas.map(f => f.length));
  const fijar = hoja.fijar
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${hoja.fijar}" topLeftCell="A${hoja.fijar + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const filtro = hoja.fijar && hoja.filas.length > hoja.fijar
    ? `<autoFilter ref="A${hoja.fijar}:${xlColumna(ancho - 1)}${hoja.filas.length}"/>` : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + fijar + (columnas ? `<cols>${columnas}</cols>` : '') + `<sheetData>${filas}</sheetData>` + filtro + '</worksheet>';
}

/*  Fuentes: normal, negrita, titulo grande, gris para notas. Rellenos: los
 *  dos que Excel exige y uno suave para los encabezados. */
const XL_ESTILOS_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font>'
  + '<font><b/><sz val="16"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF6B6B6B"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFEFE9DF"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="5">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top"/></xf>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="top" wrapText="1"/></xf>'
  + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
  + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/* ------------------------------------------------------------------ zip */

const XL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function xlCrc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = XL_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** Un zip sin comprimir con estos archivos ({ nombre: texto }). */
function xlZip(archivos) {
  const cod = new TextEncoder();
  const partes = [], centrales = [];
  let desplazamiento = 0;
  for (const [nombre, texto] of Object.entries(archivos)) {
    const n = cod.encode(nombre), datos = cod.encode(texto), crc = xlCrc32(datos);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint32(14, crc, true); local.setUint32(18, datos.length, true); local.setUint32(22, datos.length, true);
    local.setUint16(26, n.length, true);
    partes.push(local, n, datos);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true); central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true); central.setUint32(16, crc, true);
    central.setUint32(20, datos.length, true); central.setUint32(24, datos.length, true);
    central.setUint16(28, n.length, true); central.setUint32(42, desplazamiento, true);
    centrales.push(central, n);
    desplazamiento += 30 + n.length + datos.length;
  }
  const tamCentral = centrales.reduce((t, p) => t + p.byteLength, 0);
  const fin = new DataView(new ArrayBuffer(22));
  const total = Object.keys(archivos).length;
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, total, true); fin.setUint16(10, total, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, desplazamiento, true);
  return new Blob([...partes, ...centrales, fin], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** El libro: una pestaña por hoja, en el orden dado. Devuelve un Blob. */
export function crearExcel(hojas) {
  // Excel no admite en el nombre de una pestaña : \ / ? * [ ] ni más de 31 letras.
  const nombres = hojas.map(h => String(h.nombre).replace(/[:\\/?*[\]]/g, ' ').slice(0, 31));
  const archivos = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '</Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
      + '</Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + '<sheets>' + nombres.map((n, i) => `<sheet name="${xlTexto(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
      + '</Relationships>',
    'xl/styles.xml': XL_ESTILOS_XML
  };
  hojas.forEach((h, i) => { archivos[`xl/worksheets/sheet${i + 1}.xml`] = xlHoja(h); });
  return xlZip(archivos);
}
