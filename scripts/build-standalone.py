#!/usr/bin/env python3
"""
Genera cache-match.html: un archivo unico autocontenido.

Por que existe: los modulos ES y fetch() estan bloqueados por CORS bajo
file://, asi que index.html solo funciona servido por HTTP. Esta version
inlinea CSS, JS y catalogo para poder abrirla con doble clic o enviarla
por correo, igual que el deck original.

index.html sigue siendo la version de produccion.

Uso: python3 scripts/build-standalone.py
"""
import base64, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "cache-match.html")

# De donde cuelgan las fotos y el resto de lo que no va inline. Tiene que
# ser absoluto: este archivo se incrusta en otras paginas y las rutas
# relativas se resolverian contra el dominio de ellas.
BASE = "https://cach-match.vercel.app"

# Orden de dependencias: engine.js y ui.js usan notas.js, y ui.js usa todos.
# track.js no depende de nadie y ui.js lo llama desde el primer render.
# notas.js va antes que engine.js y ui.js porque las dos importan de ella.
# Faltaba, y el archivo unico salia sin colorDeNota ni imagenDeNota: el
# resultado reventaba al pintarse y no se veia nada.
# El orden es el de dependencia: al aplanarse los modulos en un solo script
# no quedan imports que ordenen nada, asi que quien define va antes que quien
# usa. idioma.js no depende de nadie y vocabulario.js solo de notas.js.
# recursos.js va primero: idioma, track y notas lo importan. tienda.js no
# depende de nadie y ui.js lo usa.
MODULES = ["recursos.js", "vitrinas.js", "idioma.js", "mapa.js", "llevar.js", "track.js", "format.js", "notas.js",
           "vocabulario.js", "questions.js", "engine.js", "captura.js",
           "tienda.js", "ui.js"]
NAMESPACED = "engine.js"     # ui.js lo usa como `engine.foo(...)`

def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
        return fh.read()

def strip_modules(src):
    """Quita import/export y devuelve (codigo, nombres exportados).

    Los `import` se quitan ANTES de recorrer las lineas, porque uno puede
    ocupar varias:

        import { trackEvent, trackMatch,
                 trackVote } from './track.js';

    Yendo linea a linea solo se iba la primera, la segunda se quedaba suelta
    y el archivo unico moria entero con "Cannot use import statement outside
    a module". Sin nada en pantalla y sin pista de por que.
    """
    src = re.sub(r"^\s*import\s[^;]*?from\s+['\"][^'\"]*['\"];?[ \t]*$",
                 "", src, flags=re.M | re.S)
    names = []
    out = []
    for line in src.split("\n"):
        if re.match(r"\s*import\s.*from\s+['\"].*['\"];?\s*$", line):
            continue
        m = re.match(r"\s*export\s+(async\s+)?function\s+(\w+)", line)
        if m:
            names.append(m.group(2))
            out.append(re.sub(r"^(\s*)export\s+", r"\1", line))
            continue
        m = re.match(r"\s*export\s+(const|let|var)\s+(\w+)", line)
        if m:
            names.append(m.group(2))
            out.append(re.sub(r"^(\s*)export\s+", r"\1", line))
            continue
        if re.match(r"\s*export\s*\{", line):
            names += re.findall(r"\w+", line.split("{")[1].split("}")[0])
            continue
        out.append(line)
    return "\n".join(out), names

def check_no_redeclarations(js):
    """
    Los modulos se aplanan en un solo scope, asi que dos archivos que
    declaren el mismo nombre de nivel superior producen un SyntaxError en
    tiempo de carga y el archivo unico queda muerto sin aviso. Paso esto con
    ACCORD_COLORS, duplicado en dos modulos.
    """
    names = {}
    for line in js.split("\n"):
        m = re.match(r"(?:const|let|var|function|async function|class)\s+(\w+)", line)
        if m:
            names.setdefault(m.group(1), 0)
            names[m.group(1)] += 1
    dupes = sorted(n for n, c in names.items() if c > 1)
    if dupes:
        raise SystemExit(
            "Declaraciones duplicadas entre modulos: " + ", ".join(dupes) +
            "\nMuevelas a un modulo compartido antes de construir."
        )


def main():
    html = read("index.html")
    css = "\n".join(read("assets", "css", f) for f in ("tokens.css", "app.css", "mapa.css"))

    js_parts = []
    for name in MODULES:
        code, exported = strip_modules(read("assets", "js", name))
        js_parts.append(f"/* ===== {name} ===== */\n{code}")
        if name == NAMESPACED and exported:
            ns = ", ".join(sorted(set(exported)))
            js_parts.append(
                f"/* ui.js llama a estas como engine.foo(): se reconstruye el namespace. */\n"
                f"const engine = {{ {ns} }};"
            )

    js = "\n\n".join(js_parts)
    check_no_redeclarations(js)

    # El catalogo entra inline y sustituye al fetch.
    catalog = json.loads(read("data", "catalog.json"))

    # Las fotos que servimos nosotros se incrustan: el standalone es un
    # archivo suelto y una ruta relativa a assets/img/ no existiria.
    incrustadas = 0
    for prod in catalog["products"]:
        img = prod.get("image", "")
        if img.startswith("assets/img/"):
            ruta = os.path.join(ROOT, img)
            if os.path.exists(ruta):
                b64 = base64.b64encode(open(ruta, "rb").read()).decode()
                prod["image"] = f"data:image/jpeg;base64,{b64}"
                incrustadas += 1
    js = js.replace(
        "  const res = await fetch('data/catalog.json');\n  const data = await res.json();",
        "  const data = CATALOG;"
    )
    js = ("const CATALOG = " + json.dumps(catalog, ensure_ascii=False,
                                          separators=(",", ":")) + ";\n\n" + js)

    # El catalogo de referencia tambien va inline. Pesa, pero sin el las dos
    # piezas que lo usan no se dibujan y el archivo suelto pareceria roto.
    fra_kb = 0
    fra_path = os.path.join(ROOT, "data", "fragrantica.json")
    if os.path.exists(fra_path):
        fra = read("data", "fragrantica.json")
        fra_kb = len(fra.encode()) // 1024
        js = "const FRAGRANTICA_INLINE = " + fra + ";\n\n" + js

    # Sustituir los <link> de CSS y el <script type=module>.
    html = re.sub(
        r'<link rel="stylesheet" href="assets/css/tokens\.css">\s*'
        r'<link rel="stylesheet" href="assets/css/app\.css">\s*'
        r'<link rel="stylesheet" href="assets/css/mapa\.css">',
        "<style>\n" + css + "\n</style>", html)
    html = html.replace(
        '<script type="module" src="assets/js/ui.js"></script>',
        "<script>\n" + js + "\n</script>")

    #  Las rutas relativas se vuelven absolutas contra produccion.
    #
    #  Hacen falta para el EMBED. El archivo unico lleva el catalogo dentro,
    #  pero NO las 227 fotos de nota —serian 7 MB en base64— ni la marca ni el
    #  fondo, y esas siguen pidiendose por su ruta. Incrustado en otra pagina,
    #  `assets/img/notas/rosa.webp` se resuelve contra ESE dominio y da 404:
    #  el resultado sale sin ninguna foto.
    #
    #  El CSS ademas se inlinea dentro del HTML, asi que sus `url('../img/…')`
    #  —relativas a assets/css/— acaban apuntando un nivel por encima de la
    #  pagina. La marca de la tarjeta daba ERR_FILE_NOT_FOUND por esto.
    html = html.replace("url('../img/", "url('" + BASE + "/assets/img/")
    html = html.replace("url('../",     "url('" + BASE + "/assets/")
    for cita in ("'", '"'):
        html = html.replace(cita + "assets/", cita + BASE + "/assets/")
        html = html.replace(cita + "data/",   cita + BASE + "/data/")

    # Aviso de procedencia para quien abra el archivo.
    html = html.replace("<head>",
        "<head>\n<!-- Generado por scripts/build-standalone.py. "
        "No editar a mano: la fuente esta en index.html + assets/. -->")

    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write(html)

    assert "type=\"module\"" not in html, "quedo un script de modulo"
    assert "assets/css" not in html, "quedo un link de CSS"
    print(f"cache-match.html: {os.path.getsize(OUT)/1024:.0f} KB "
          f"({catalog['count']} productos inline, {incrustadas} fotos incrustadas"
          + (f", {fra_kb} KB de catalogo de referencia)" if fra_kb else ")"))

if __name__ == "__main__":
    main()
