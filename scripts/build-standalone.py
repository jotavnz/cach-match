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

# Orden de dependencias: share-card.js usa format.js, y ui.js usa todos.
# track.js no depende de nadie y ui.js lo llama desde el primer render.
MODULES = ["track.js", "format.js", "questions.js", "engine.js",
           "share-card.js", "ui.js"]
NAMESPACED = "engine.js"     # ui.js lo usa como `engine.foo(...)`

def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
        return fh.read()

def strip_modules(src):
    """Quita import/export y devuelve (codigo, nombres exportados)."""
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
    ACCORD_COLORS, duplicado en ui.js y share-card.js.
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
    css = read("assets", "css", "tokens.css") + "\n" + read("assets", "css", "app.css")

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
        r'<link rel="stylesheet" href="assets/css/app\.css">',
        "<style>\n" + css + "\n</style>", html)
    html = html.replace(
        '<script type="module" src="assets/js/ui.js"></script>',
        "<script>\n" + js + "\n</script>")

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
