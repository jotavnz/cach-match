#!/usr/bin/env python3
"""
Empaqueta el Match para vivir DENTRO del theme de Shopify, sin iframe.

Hasta oct. 2026 la tienda lo mostraba en un iframe (sections/
cache-match-embed.liquid) que apuntaba a Vercel. Esto genera lo mismo como
parte del theme, en la carpeta local del theme (por defecto ~/shopify/cache):

  assets/cache-match-app.js  todo el codigo en un archivo, dentro de un cierre
  assets/cache-match-app.css los estilos, ENCERRADOS en .cache-match (abajo)

  (No "cache-match.js" a secas: asi se llamaban los de una version vieja que
  se borraron del theme a proposito el 23 de octubre de 2026.)
  assets/cm-catalogo.json    data/catalog.json
  assets/cm-fragrantica.json data/fragrantica.json
  assets/cm-reglas.json      data/reglas-tienda.json (lo usa tienda.js)
  assets/cm-*.webp|svg|jpg   las fotos, aplanadas: el theme no admite
                             subcarpetas en assets/
  sections/cache-match-app.liquid       el Match como seccion
  templates/collection.cm-datos.liquid  lo que hay en la tienda, en JSON
                                        minimo, para tienda.js

Y el MATCH DE LOS TÓTEMS de la tienda, una pagina aparte del de la web:

  layout/cm-totem.liquid                pantalla completa: sin header, menu
                                        ni footer de la tienda
  sections/cache-match-totem.liquid     la misma seccion del Match, con
                                        `totem: true` (ver TOTEM en ui.js)
  templates/page.totem.json             /pages/totem?totem=entrada

Y la TELEMETRIA (admin.html, lo que hasta oct. 2026 se llamaba «el panel»),
como pagina escondida de la tienda:

  layout/cm-telemetria.liquid           su propia pagina entera: sin header
                                        ni footer de la tienda y sin su CSS
  sections/cache-telemetria.liquid      el marcado de admin.html
  templates/page.telemetria.json        la pagina que usa ese layout
  assets/cache-telemetria.js / .css     admin.js + tabla.js, tokens + admin.css

Y el ADMIN EN VIVO (vivo.html), otra pagina escondida y aparte de la
Telemetria: quien esta haciendo el Match en los tótems de la tienda, en vivo.

  layout/cm-admin.liquid                pagina entera, igual que la Telemetria
  sections/cache-admin.liquid           el marcado de vivo.html
  templates/page.admin.json             la pagina que usa ese layout
  assets/cache-admin.js / .css          vivo.js (con recursos, idioma y
                                        questions) y tokens + vivo.css
  assets/cm-supabase.js                 supabase-js, para Realtime: copia de
                                        assets/vendor/, sin depender de un CDN

Y el MAPA PARA LLEVAR: la pagina del celular a la que lleva el QR del plano
del tótem (mapa.html; ver llevar.js). Sin crear otra pagina en Shopify: es
la plantilla alternativa de la del Match, /pages/match?view=mapa&m=<token>.

  layout/cm-mapa.liquid                 pagina entera, sin header ni footer
  sections/cache-mapa.liquid            el marcado de mapa.html
  templates/page.mapa.json              la plantilla alternativa (?view=mapa)
  assets/cache-mapa.js / .css           movil.js (con recursos, vitrinas,
                                        idioma, mapa y llevar) y tokens +
                                        mapa.css + llevar.css
  assets/cm-qr.js                       qrcode-generator (MIT), para el QR del
                                        tótem: ui.js lo pide al abrir el plano

Y la TELEMETRIA DE LOS TÓTEMS (totems.html), aparte de la de la web: pocos
numeros, solo de los tótems. Plantilla alternativa de la Telemetria,
/pages/telemetria?view=totems, sin crear otra pagina en Shopify.

  layout/cm-totems.liquid               pagina entera, como la del admin
  sections/cache-totems.liquid          el marcado de totems.html
  templates/page.totems.json            la plantilla alternativa (?view=totems)
  assets/cache-totems.js / .css         totems.js (con recursos, vitrinas,
                                        idioma y questions) y tokens +
                                        vivo.css + totems.css

Las dos van con layout propio y no dentro del theme como el Match porque son
herramientas de trabajo, no parte de la tienda. La de la Telemetria:

Va con layout propio y no dentro del theme como el Match porque es una
herramienta de trabajo, no parte de la tienda: asi no necesita nada de lo de
abajo (ni encerrar estilos ni rem ni vh) y se ve igual que el admin.html de
siempre. Los datos los protege el login de Supabase, no la pagina.

No sube nada a la tienda: solo escribe en la carpeta local. Probar con
`shopify theme dev` y subir con `--only`, como dice el CLAUDE.md del theme.

POR QUE LOS ESTILOS SE TRANSFORMAN

Dentro del iframe el Match tenia la pagina para el solo. Dentro del theme
comparte pagina con el CSS de la tienda, y tres cosas se rompian:

  1. Los selectores globales (html, body, button, img, *) del Match
     pisarian a la tienda, y los de la tienda al Match. Cada regla se
     prefija con .cache-match; html, body y :root pasan a ser la propia
     caja. Un `all: revert` al principio devuelve cada elemento del Match a
     los estilos del navegador, que es justo lo que tenia en el iframe: lo
     que el theme ponga a `h1` o `button` deja de llegarle.

  2. En este theme 1rem = 10px (html { font-size: 62.5% }, herencia de
     Dawn) y el Match esta hecho con 1rem = 16px: todo saldria al 62%.
     Cada `rem` se mide contra --cm-rem, que vale el tamaño de letra del
     navegador (1.6rem / --font-body-scale), como dentro del iframe. Los de
     las media queries no se tocan: ahi el rem ya es el del navegador.

  3. El resultado esta pensado como un lienzo de pantalla completa y se
     escala con `vh`. Fuera del iframe 100vh es la ventana entera, header
     incluido, y la tarjeta se saldria por abajo. Cada `vh` se mide contra
     --cm-vh, que recursos.medirAlto() pone a lo que queda bajo el header.

Uso: python3 scripts/build-shopify.py [carpeta/del/theme]
"""
import importlib.util
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THEME = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.expanduser("~/shopify/cache")
CAJA = ".cache-match"

#: Lo que el JavaScript pide por su ruta y tiene otro nombre en el theme. Las
#: fotos no van aqui: se aplanan con aplanar_ruta().
DATOS = {
    "data/catalog.json": "cm-catalogo.json",
    "data/fragrantica.json": "cm-fragrantica.json",
    "data/reglas-tienda.json": "cm-reglas.json",
}


def aplanar_ruta(ruta):
    """El nombre en el theme. Gemela de recursos.rutaAplanada(): si se toca
    una, se toca la otra."""
    r = re.sub(r"^\.?/", "", ruta)
    for de, a in (("assets/img/notas/", "cm-nota-"), ("assets/img/acordes/", "cm-acorde-"),
                  ("assets/img/", "cm-img-"), ("assets/", "cm-")):
        if r.startswith(de):
            return (a + r[len(de):]).lower()
    return r.lower()


def leer(*partes):
    with open(os.path.join(ROOT, *partes), encoding="utf-8") as fh:
        return fh.read()


def escribir(destino, texto):
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    with open(destino, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(texto)


# ------------------------------------------------------------------- js --

def standalone():
    """build-standalone.py ya sabe aplanar los modulos: se reusa tal cual."""
    spec = importlib.util.spec_from_file_location(
        "standalone", os.path.join(ROOT, "scripts", "build-standalone.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


#: Con signo: `-.25rem` tambien. La mirada atras va ANTES del signo, para no
#: partir un nombre como `--gap-1rem`.
REM = re.compile(r"(?<![\w.-])(-?\d*\.?\d+)rem\b")
VH = re.compile(r"(?<![\w.-])(-?\d*\.?\d+)(?:vh|dvh|svh|lvh)\b")


def rem_a_caja(texto):
    return REM.sub(lambda m: f"calc({m.group(1)} * var(--cm-rem))", texto)


def rem_a_px(texto):
    """Los estilos en linea del JS son de la pieza para compartir, que se
    dibuja dentro de un SVG donde --cm-rem no existe: un var() sin definir
    dejaba el texto al tamaño heredado, enorme. Ahi van a 16px el rem, que es
    lo que valia en el iframe."""
    return REM.sub(lambda m: f"{float(m.group(1)) * 16:g}px", texto)


def construir_js():
    sa = standalone()
    partes = []
    for nombre in sa.MODULES:
        codigo, exportados = sa.strip_modules(leer("assets", "js", nombre))
        partes.append(f"/* ===== {nombre} ===== */\n{codigo}")
        if nombre == sa.NAMESPACED and exportados:
            ns = ", ".join(sorted(set(exportados)))
            partes.append(f"const engine = {{ {ns} }};")
    js = "\n\n".join(partes)
    sa.check_no_redeclarations(js)
    # Los estilos que el JS escribe en linea (la pieza para compartir) traen
    # rem: con 1rem = 10px saldrian al 62%, igual que el CSS.
    js = rem_a_px(js)
    return ("/* Generado por scripts/build-shopify.py desde assets/js/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n"
            "(() => {\n'use strict';\n" + js + "\n})();\n")


# ------------------------------------------------------------------ css --

def sin_comentarios(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def bloques(css):
    """Parte el CSS en (preludio, cuerpo) de primer nivel. Cuerpo None para
    las reglas sin llaves (@charset, @import)."""
    i, n, out = 0, len(css), []
    while i < n:
        while i < n and css[i].isspace():
            i += 1
        if i >= n:
            break
        j = i
        while j < n and css[j] not in "{;":
            if css[j] in "'\"":
                j = css.index(css[j], j + 1)
            j += 1
        if j >= n:
            break
        if css[j] == ";":
            out.append((css[i:j].strip(), None))
            i = j + 1
            continue
        prof, k = 1, j + 1
        while k < n and prof:
            c = css[k]
            if c in "'\"":
                k = css.index(c, k + 1)
            elif c == "{":
                prof += 1
            elif c == "}":
                prof -= 1
            k += 1
        out.append((css[i:j].strip(), css[j + 1:k - 1]))
        i = k
    return out


def partir_selectores(sel):
    """Separa por comas de primer nivel: dentro de :where(a, b) no se parte."""
    partes, prof, actual = [], 0, ""
    for c in sel:
        if c == "(":
            prof += 1
        elif c == ")":
            prof -= 1
        if c == "," and prof == 0:
            partes.append(actual.strip())
            actual = ""
        else:
            actual += c
    if actual.strip():
        partes.append(actual.strip())
    return partes


RAIZ_SEL = re.compile(r"^(:root|html|body)(?![\w-])")


def raiz_por(m):
    """`html` y `body` son ELEMENTOS y pesaban (0,0,1): pasan a `div.cache-match`
    y no a `.cache-match` a secas, para que sigan pesando un elemento mas que
    una regla de clase. Con `.cache-match` a secas,
    `html[lang="es"] :where(.solo-en)` empataba con `.meta-line` y perdia por
    orden: salian las dos lineas de la portada, en español y en ingles.
    `:root` es una pseudoclase (0,1,0) y pasa a la clase sin mas."""
    return CAJA if m.group(1) == ":root" else "div" + CAJA


def prefijar(sel):
    """`.pill` -> `.cache-match .pill`; `body.on-result x` -> `div.cache-match.on-result x`."""
    fuera = []
    for s in partir_selectores(sel):
        if RAIZ_SEL.match(s):
            if s == "body.con-tarjeta":
                # bloquea el scroll de la PAGINA detras del panel: va en el body
                # de verdad, ademas de en la caja
                fuera.append(s)
            fuera.append(RAIZ_SEL.sub(raiz_por, s))
        else:
            fuera.append(f"{CAJA} {s}")
    return ", ".join(fuera)


def declaraciones(cuerpo, animaciones):
    def url(m):
        return f"url('{aplanar_ruta('assets/' + m.group(2))}')"
    cuerpo = re.sub(r"url\(\s*(['\"]?)\.\./([^'\")]+)\1\s*\)", url, cuerpo)
    cuerpo = VH.sub(lambda m: f"calc({m.group(1)} * var(--cm-vh, 1vh))", cuerpo)
    cuerpo = rem_a_caja(cuerpo)
    if animaciones:
        nombres = "|".join(sorted(map(re.escape, animaciones), key=len, reverse=True))
        def anim(m):
            return re.sub(rf"(?<![\w-])({nombres})(?![\w-])", r"cm-\1", m.group(0))
        cuerpo = re.sub(r"animation(?:-name)?\s*:[^;}]*", anim, cuerpo)
    return cuerpo


def transformar(css, animaciones):
    out = []
    for pre, cuerpo in bloques(css):
        if cuerpo is None:
            out.append(pre + ";")
        elif re.match(r"@(media|supports|container|layer)\b", pre):
            out.append(pre + " {\n" + transformar(cuerpo, animaciones) + "\n}")
        elif pre.startswith("@keyframes"):
            nombre = pre.split()[1]
            out.append(f"@keyframes cm-{nombre} {{{declaraciones(cuerpo, set())}}}")
        elif pre.startswith("@"):
            out.append(pre + " {" + cuerpo + "}")
        else:
            out.append(prefijar(pre) + " {" + declaraciones(cuerpo, animaciones) + "}")
    return "\n".join(out)


LAYOUT_TOTEM = """<!doctype html>
{%- comment -%}
  El Match de los tótems de la tienda, a pantalla completa.
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.

  Sin header, menu ni footer de la tienda: desde un tótem nadie tiene que
  poder irse a navegar el sitio y dejarlo en otra pagina para el siguiente.

  html a 62.5%, como el theme: los estilos del Match miden el rem contra eso
  (--cm-rem en cache-match-app.css) y asi salen igual que en /pages/match.
{%- endcomment -%}
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#e5e2d5">
  <title>Caché Match</title>
  <link rel="icon" type="image/svg+xml" href="{{ 'cache-favicon.svg' | asset_url }}">
  <link rel="icon" type="image/png" sizes="32x32" href="{{ 'cache-favicon-32.png' | asset_url }}">
  <style>html { font-size: 62.5%; } body { margin: 0; background: #f2ede4; }</style>
  {{ content_for_header }}
</head>
<body>
  {{ content_for_layout }}
</body>
</html>
"""

PAGINA_TOTEM = """{
  "layout": "cm-totem",
  "sections": {
    "match": {
      "type": "cache-match-totem",
      "settings": {}
    }
  },
  "order": ["match"]
}
"""


def seccion_totem(seccion):
    """La seccion del Match, en version tótem."""
    pares = [
        ("  Caché Match, dentro del theme (sin iframe).\n",
         "  Caché Match para los TÓTEMS de la tienda (/pages/totem?totem=entrada).\n"
         "  Es la misma seccion que cache-match-app con `totem: true`: sin ficha,\n"
         "  sin enlaces que saquen del Match y vuelta sola a la portada.\n\n"),
        ("    idioma: {{ idioma | json }},\n", "    idioma: {{ idioma | json }},\n    totem: true,\n"),
        ('  "name": "Caché Match",', '  "name": "Caché Match (tótem)",'),
        # sin header de la tienda no hay nada fijo arriba: sin valor por defecto
        ('      "default": ".chdr-bar",\n', ''),
        # sin preset: solo vive en templates/page.totem.json
        ('  ],\n  "presets": [ { "name": "Caché Match" } ]\n', '  ]\n'),
    ]
    for a, b in pares:
        assert seccion.count(a) == 1, a
        seccion = seccion.replace(a, b)
    return seccion


TELEMETRIA_MODULOS = ["tabla.js", "admin.js"]


def construir_js_telemetria():
    sa = standalone()
    partes = []
    for nombre in TELEMETRIA_MODULOS:
        codigo, _ = sa.strip_modules(leer("assets", "js", nombre))
        partes.append(f"/* ===== {nombre} ===== */\n{codigo}")
    js = "\n\n".join(partes)
    sa.check_no_redeclarations(js)
    return ("/* Generado por scripts/build-shopify.py desde assets/js/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n"
            "(() => {\n'use strict';\n" + js + "\n})();\n")


def construir_css_telemetria():
    """Sin encerrar: la Telemetria tiene la pagina para ella sola."""
    css = leer("assets", "css", "tokens.css") + "\n" + leer("assets", "css", "admin.css")
    css = re.sub(r"url\(\s*(['\"]?)\.\./([^'\")]+)\1\s*\)",
                 lambda m: f"url('{aplanar_ruta('assets/' + m.group(2))}')", css)
    return ("/* Generado por scripts/build-shopify.py desde assets/css/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n" + css)


def cuerpo_telemetria():
    html = leer("admin.html")
    i = html.index("<!-- ------------------------------------------------------------- entrada -->")
    j = html.index('<script type="module"')
    return html[i:j].rstrip()


LAYOUT_TELEMETRIA = """<!doctype html>
{%- comment -%}
  La Telemetria del Caché Match, en una pagina entera para ella sola.
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.
  Sin header, footer ni CSS de la tienda: es una herramienta de trabajo.
{%- endcomment -%}
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <title>Caché Match · Telemetría</title>
  {%- comment -%} los mismos iconos que layout/theme.liquid {%- endcomment -%}
  <link rel="icon" type="image/svg+xml" href="{{ 'cache-favicon.svg' | asset_url }}">
  <link rel="icon" type="image/png" sizes="32x32" href="{{ 'cache-favicon-32.png' | asset_url }}">
  <link rel="apple-touch-icon" href="{{ 'cache-apple-touch-icon.png' | asset_url }}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;800&display=swap" rel="stylesheet">
  {{ 'cache-telemetria.css' | asset_url | stylesheet_tag }}
  {{ content_for_header }}
</head>
<body>
  {{ content_for_layout }}
  <script src="{{ 'cache-telemetria.js' | asset_url }}" defer></script>
</body>
</html>
"""

SECCION_TELEMETRIA = """{%- comment -%}
  La Telemetria del Caché Match (lo que fue admin.html).
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.
  Solo tiene sentido dentro de templates/page.telemetria.json, que la pone en
  su propio layout (layout/cm-telemetria.liquid).
{%- endcomment -%}
__CUERPO__

{% schema %}
{
  "name": "Telemetría",
  "settings": []
}
{% endschema %}
"""

PAGINA_TELEMETRIA = """{
  "layout": "cm-telemetria",
  "sections": {
    "panel": {
      "type": "cache-telemetria",
      "settings": {}
    }
  },
  "order": ["panel"]
}
"""


ADMIN_MODULOS = ["recursos.js", "vitrinas.js", "idioma.js", "questions.js", "paginar.js", "vivo.js"]
SUPABASE_JS = "assets/vendor/supabase-js-2.45.4.js"


def construir_js_admin():
    sa = standalone()
    partes = []
    for nombre in ADMIN_MODULOS:
        codigo, _ = sa.strip_modules(leer("assets", "js", nombre))
        partes.append(f"/* ===== {nombre} ===== */\n{codigo}")
    js = "\n\n".join(partes)
    sa.check_no_redeclarations(js)
    return ("/* Generado por scripts/build-shopify.py desde assets/js/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n"
            "(() => {\n'use strict';\n" + js + "\n})();\n")


def construir_css_admin():
    css = leer("assets", "css", "tokens.css") + "\n" + leer("assets", "css", "vivo.css")
    css = re.sub(r"url\(\s*(['\"]?)\.\./([^'\")]+)\1\s*\)",
                 lambda m: f"url('{aplanar_ruta('assets/' + m.group(2))}')", css)
    return ("/* Generado por scripts/build-shopify.py desde assets/css/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n" + css)


def cuerpo_admin():
    html = leer("vivo.html")
    i = html.index("<!-- ------------------------------------------------------------- entrada -->")
    j = html.index('<script src="assets/vendor/')
    return html[i:j].rstrip()


LAYOUT_ADMIN = """<!doctype html>
{%- comment -%}
  El admin en vivo del Caché Match: quien esta haciendo el Match en los
  tótems de la tienda. Aparte de la Telemetria.
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.
{%- endcomment -%}
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#f2ede4">
  <title>Caché Match · Admin en vivo</title>
  <link rel="icon" type="image/svg+xml" href="{{ 'cache-favicon.svg' | asset_url }}">
  <link rel="icon" type="image/png" sizes="32x32" href="{{ 'cache-favicon-32.png' | asset_url }}">
  <link rel="apple-touch-icon" href="{{ 'cache-apple-touch-icon.png' | asset_url }}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  {{ 'cache-admin.css' | asset_url | stylesheet_tag }}
  {{ content_for_header }}
</head>
<body>
  {{ content_for_layout }}
  <script src="{{ 'cm-supabase.js' | asset_url }}" defer></script>
  <script src="{{ 'cache-admin.js' | asset_url }}" defer></script>
</body>
</html>
"""

SECCION_ADMIN = """{%- comment -%}
  El admin en vivo del Caché Match (vivo.html).
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.
  Solo tiene sentido dentro de templates/page.admin.json, con su layout
  propio (layout/cm-admin.liquid).
{%- endcomment -%}
{%- liquid
  assign base = 'cache-admin.js' | asset_url | split: '/cdn/' | last | prepend: '/cdn/' | split: 'cache-admin.js' | first
  assign url_catalogo = 'cm-catalogo.json' | asset_url | split: '/cdn/' | last | prepend: '/cdn/'
-%}
<script>
  /* Lo que vivo.js necesita de la tienda: de donde sacar el catalogo (las
     fotos de los perfumes) y que las preguntas salgan en español. */
  window.CACHE_MATCH = {
    base: {{ base | json }},
    datos: { 'data/catalog.json': {{ url_catalogo | json }} },
    idioma: 'es'
  };
</script>
__CUERPO__

{% schema %}
{
  "name": "Admin en vivo",
  "settings": []
}
{% endschema %}
"""

PAGINA_ADMIN = """{
  "layout": "cm-admin",
  "sections": {
    "vivo": {
      "type": "cache-admin",
      "settings": {}
    }
  },
  "order": ["vivo"]
}
"""


TOTEMS_MODULOS = ["recursos.js", "vitrinas.js", "idioma.js", "questions.js", "paginar.js", "totems.js"]


def construir_js_totems():
    sa = standalone()
    partes = []
    for nombre in TOTEMS_MODULOS:
        codigo, _ = sa.strip_modules(leer("assets", "js", nombre))
        partes.append(f"/* ===== {nombre} ===== */\n{codigo}")
    js = "\n\n".join(partes)
    sa.check_no_redeclarations(js)
    return ("/* Generado por scripts/build-shopify.py desde assets/js/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n"
            "(() => {\n'use strict';\n" + js + "\n})();\n")


def construir_css_totems():
    css = "\n".join(leer("assets", "css", f) for f in ("tokens.css", "vivo.css", "totems.css"))
    css = re.sub(r"url\(\s*(['\"]?)\.\./([^'\")]+)\1\s*\)",
                 lambda m: f"url('{aplanar_ruta('assets/' + m.group(2))}')", css)
    return ("/* Generado por scripts/build-shopify.py desde assets/css/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n" + css)


def cuerpo_totems():
    html = leer("totems.html")
    i = html.index("<!-- ------------------------------------------------------------- entrada -->")
    j = html.index('<script src="assets/vendor/')
    return html[i:j].rstrip()


LAYOUT_TOTEMS = LAYOUT_ADMIN.replace("El admin en vivo del Caché Match: quien esta haciendo el Match en los\n  tótems de la tienda. Aparte de la Telemetria.",
                                     "La telemetria de los tótems del Caché Match: pocos numeros, solo de los\n  tótems. Aparte de la Telemetria de la web.") \
    .replace("Caché Match · Admin en vivo", "Caché Match · Tótems") \
    .replace("cache-admin.css", "cache-totems.css").replace("cache-admin.js", "cache-totems.js")

SECCION_TOTEMS = SECCION_ADMIN.replace("El admin en vivo del Caché Match (vivo.html).", "La telemetria de los tótems (totems.html).") \
    .replace("templates/page.admin.json", "templates/page.totems.json") \
    .replace("layout/cm-admin.liquid", "layout/cm-totems.liquid") \
    .replace("cache-admin.js", "cache-totems.js") \
    .replace("Lo que vivo.js necesita", "Lo que totems.js necesita") \
    .replace('"name": "Admin en vivo"', '"name": "Telemetría de tótems"')

PAGINA_TOTEMS = """{
  "layout": "cm-totems",
  "sections": {
    "totems": {
      "type": "cache-totems",
      "settings": {}
    }
  },
  "order": ["totems"]
}
"""


LLEVAR_MODULOS = ["recursos.js", "vitrinas.js", "idioma.js", "mapa.js", "llevar.js", "movil.js"]
QR_JS = "assets/vendor/qrcode-generator-1.4.4.js"


def construir_js_llevar():
    sa = standalone()
    partes = []
    for nombre in LLEVAR_MODULOS:
        codigo, _ = sa.strip_modules(leer("assets", "js", nombre))
        partes.append(f"/* ===== {nombre} ===== */\n{codigo}")
    js = "\n\n".join(partes)
    sa.check_no_redeclarations(js)
    return ("/* Generado por scripts/build-shopify.py desde assets/js/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n"
            "(() => {\n'use strict';\n" + js + "\n})();\n")


def construir_css_llevar():
    css = "\n".join(leer("assets", "css", f) for f in ("tokens.css", "mapa.css", "llevar.css"))
    return ("/* Generado por scripts/build-shopify.py desde assets/css/ del repo cach-match.\n"
            "   No editar aqui: se sobrescribe en cada armado. */\n" + css)


def cuerpo_llevar():
    html = leer("mapa.html")
    i = html.index("<!-- -------------------------------------------------------------- llevar -->")
    j = html.index('<script type="module"')
    return html[i:j].rstrip()


LAYOUT_LLEVAR = """<!doctype html>
{%- comment -%}
  El mapa para llevar del Caché Match: la pagina del celular a la que lleva
  el QR del plano del tótem.
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.
{%- endcomment -%}
<html lang="{{ request.locale.iso_code | slice: 0, 2 }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#f2ede4">
  <title>Caché Match</title>
  <link rel="icon" type="image/svg+xml" href="{{ 'cache-favicon.svg' | asset_url }}">
  <link rel="icon" type="image/png" sizes="32x32" href="{{ 'cache-favicon-32.png' | asset_url }}">
  <link rel="apple-touch-icon" href="{{ 'cache-apple-touch-icon.png' | asset_url }}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  {{ 'cache-mapa.css' | asset_url | stylesheet_tag }}
  {{ content_for_header }}
</head>
<body>
  {{ content_for_layout }}
  <script src="{{ 'cache-mapa.js' | asset_url }}" defer></script>
</body>
</html>
"""

SECCION_LLEVAR = """{%- comment -%}
  El mapa para llevar del Caché Match (mapa.html).
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.
  Solo tiene sentido dentro de templates/page.mapa.json, con su layout
  propio (layout/cm-mapa.liquid).
{%- endcomment -%}
{%- liquid
  assign base = 'cache-mapa.js' | asset_url | split: '/cdn/' | last | prepend: '/cdn/' | split: 'cache-mapa.js' | first
  assign idioma = request.locale.iso_code | slice: 0, 2
  unless idioma == 'es' or idioma == 'en'
    assign idioma = 'en'
  endunless
-%}
<script>
  /* Lo que movil.js necesita de la tienda: el idioma de la pagina. */
  window.CACHE_MATCH = { base: {{ base | json }}, idioma: {{ idioma | json }} };
</script>
__CUERPO__

{% schema %}
{
  "name": "Mapa para llevar",
  "settings": []
}
{% endschema %}
"""

PAGINA_LLEVAR = """{
  "layout": "cm-mapa",
  "sections": {
    "mapa": {
      "type": "cache-mapa",
      "settings": {}
    }
  },
  "order": ["mapa"]
}
"""


#: Lo que tiene que ir ANTES de las reglas del Match (el reinicio) y lo que
#: va DESPUES porque corrige alguna de ellas para la tienda.
ANTES = f"""/* Generado por scripts/build-shopify.py desde assets/css/ del repo cach-match.
   No editar aqui: se sobrescribe en cada armado. */

/* La caja hereda del body de la tienda (interlineado 1.8, tipografia...).
   Dentro del iframe heredaba del navegador: se le devuelve eso. */
{CAJA} {{
  display: block;
  position: relative;
  --cm-rem: calc(1.6rem / var(--font-body-scale, 1));
  line-height: normal; letter-spacing: normal; word-spacing: normal;
  text-transform: none; text-align: start; text-indent: 0; text-shadow: none;
  font-style: normal; font-weight: 400; font-variant: normal; white-space: normal;
  visibility: visible; cursor: auto;
}}
/* Todo elemento del Match vuelve a los estilos del navegador, que es lo que
   tenia en el iframe; despues llegan los suyos. Los SVG no: sus atributos de
   trazo cuentan como estilo y el revert los borraria. */
{CAJA} :where(*:not(svg, svg *)) {{ all: revert; }}

/* Dawn esconde los elementos vacios (base.css: `div:empty, p:empty, ... {{
   display: none }}`) y esa regla pesa mas que el reinicio de arriba, que va en
   :where(). Dentro del Match hay vacios a proposito: la textura del fondo
   (.bloom), el relleno de la barra de progreso (#trackFill)... Se escondian
   desde que el Match vive en el theme: el fondo se veia plano y casi blanco.
   Se devuelven al navegador; las reglas del Match, que van despues y pesan
   igual o mas, siguen mandando. */
{CAJA} :where(a, ul, dl, div, section, article, p, h1, h2, h3, h4, h5, h6):empty {{ display: revert; }}
"""

DESPUES = f"""
/* ---- solo en la tienda ---- */

/* La textura era fija a la ventana porque la ventana era el Match. En una
   pagina con header y footer se veria detras de ellos: va con la caja. */
{CAJA} .bloom {{ position: absolute; }}

/* El panel de compartir por encima del header pegajoso de la tienda (z 60). */
{CAJA} .tarjeta-lienzo {{ z-index: 1000; }}
"""


def construir_css():
    # mapa.css va detras de app.css: el plano del tótem (lo comparte con la
    # pagina del celular, que lo arma aparte en construir_css_llevar).
    css = sin_comentarios("\n".join(leer("assets", "css", f) for f in ("tokens.css", "app.css", "mapa.css")))
    animaciones = set(re.findall(r"@keyframes\s+([\w-]+)", css))
    return ANTES + transformar(css, animaciones) + DESPUES


# -------------------------------------------------------------- liquid --

def cuerpo_html():
    """El marcado de index.html, de la textura al final del .shell."""
    html = leer("index.html")
    i = html.index('<div class="bloom"')
    j = html.index('<script type="module"')
    cuerpo = html[i:j].rstrip()
    # La pagina de la tienda ya tiene su <main>: dos serian HTML invalido.
    cuerpo = re.sub(r"<main(\s)", r"<div\1", cuerpo).replace("</main>", "</div>")
    return cuerpo


SECCION = """{%- comment -%}
  Caché Match, dentro del theme (sin iframe).

  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar
  aqui, se sobrescribe en cada armado. El codigo, los estilos y el catalogo
  son assets/cache-match-app.js, assets/cache-match-app.css y assets/cm-*.json.

  Reemplaza a cache-match-embed.liquid, que mostraba la app de Vercel en un
  iframe. Lo que la app recibia por ?lang= y por su propio dominio lo recibe
  ahora de window.CACHE_MATCH, que se escribe aqui abajo.
{%- endcomment -%}

{%- liquid
  assign idioma = section.settings.idioma
  if idioma == 'auto'
    assign idioma = request.locale.iso_code | slice: 0, 2
  endif
  unless idioma == 'es' or idioma == 'en'
    assign idioma = 'en'
  endunless
  comment
    Rutas RELATIVAS al propio sitio (/cdn/shop/t/…/assets/…), no las que da
    asset_url (//dominio/cdn/…): el dominio de asset_url puede no ser el de la
    pagina (myshopify.com en el theme de prueba) y entonces el fetch del
    catalogo es de otro origen y el navegador lo bloquea por CORS.
  endcomment
  assign base = 'cache-match-app.js' | asset_url | split: '/cdn/' | last | prepend: '/cdn/' | split: 'cache-match-app.js' | first
  assign url_catalogo = 'cm-catalogo.json' | asset_url | split: '/cdn/' | last | prepend: '/cdn/'
  assign url_fragrantica = 'cm-fragrantica.json' | asset_url | split: '/cdn/' | last | prepend: '/cdn/'
  assign url_reglas = 'cm-reglas.json' | asset_url | split: '/cdn/' | last | prepend: '/cdn/'
-%}

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{%- comment -%} crossorigin: la pieza para compartir lee esta hoja para incrustar la tipografia (captura.reglaDeFuente) {%- endcomment -%}
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Bodoni+Moda:ital,wght@1,600&display=swap" rel="stylesheet" crossorigin="anonymous">
{{ 'cache-match-app.css' | asset_url | stylesheet_tag }}

<div class="cache-match" data-cache-match lang="{{ idioma }}">
  <script>
    /* El idioma y el alto se deciden ANTES de pintar: hecho desde
       cache-match-app.js, que es diferido, la portada saltaria de un idioma a
       otro y de un alto a otro al terminar de cargar. Misma prioridad que
       idioma.js (URL, gusto guardado, el de la tienda) y mismo calculo que
       recursos.medirAlto(): si se toca alla, se toca aqui. */
    (function (caja) {
      var L = ['es', 'en'], l = null;
      try { l = new URLSearchParams(location.search).get('lang'); } catch (e) {}
      l = l && L.indexOf(l.slice(0, 2).toLowerCase()) >= 0 ? l.slice(0, 2).toLowerCase() : null;
      if (!l) { try { var g = localStorage.getItem('cm_idioma'); if (L.indexOf(g) >= 0) l = g; } catch (e) {} }
      if (l) caja.lang = l;
      var arriba = Math.min(Math.max(0, caja.getBoundingClientRect().top + scrollY), innerHeight * 0.4);
      var alto = Math.max(innerHeight - arriba, innerWidth < 750 ? 680 : 0);
      caja.style.setProperty('--cm-vh', (alto / 100) + 'px');
    })(document.currentScript.parentElement);
  </script>

__CUERPO__
</div>

<script>
  window.CACHE_MATCH = {
    base: {{ base | json }},
    datos: {
      'data/catalog.json': {{ url_catalogo | json }},
      'data/fragrantica.json': {{ url_fragrantica | json }}
    },
    reglas: {{ url_reglas | json }},
    tienda: {{ routes.all_products_collection_url | append: '?view=cm-datos' | json }},
    raiz: {{ routes.root_url | json }},
    idioma: {{ idioma | json }},
    header: {{ section.settings.header | json }},
    telemetria: {{ section.settings.telemetria | json }},
    supabaseUrl: {{ section.settings.supabase_url | default: nil | json }},
    supabaseAnon: {{ section.settings.supabase_anon | default: nil | json }}
  };
</script>
<script src="{{ 'cache-match-app.js' | asset_url }}" defer></script>

{% schema %}
{
  "name": "Caché Match",
  "tag": "section",
  "class": "cm-seccion",
  "settings": [
    { "type": "select", "id": "idioma", "label": "Idioma del Match",
      "options": [
        { "value": "auto", "label": "El de la tienda" },
        { "value": "es", "label": "Español" },
        { "value": "en", "label": "Inglés" }
      ],
      "default": "auto" },
    { "type": "checkbox", "id": "telemetria", "label": "Registrar sesiones en Supabase",
      "info": "Apagado en la página de prueba, para no mezclar datos.", "default": true },
    { "type": "text", "id": "supabase_url", "label": "URL de Supabase",
      "info": "Vacío: el Supabase de siempre." },
    { "type": "text", "id": "supabase_anon", "label": "Llave anon de Supabase",
      "info": "La pública (anon), nunca la service_role." },
    { "type": "text", "id": "header", "label": "Selector del header fijo",
      "default": ".chdr-bar",
      "info": "Lo que tapa arriba al hacer scroll. Solo cuenta si es sticky o fixed." }
  ],
  "presets": [ { "name": "Caché Match" } ]
}
{% endschema %}
"""

DATOS_TIENDA = """{%- layout none -%}
{%- comment -%}
  Lo que hay en la tienda ahora mismo, para el Caché Match (assets/js/tienda.js).
  GENERADO por scripts/build-shopify.py en el repo cach-match: no editar aqui.

  Se pide como /collections/all?view=cm-datos&page=N. Existe porque
  /products.json trae la descripcion entera de cada producto y pesaba unos
  470 KB por visita; esto trae solo handle, disponible, precio, titulo y SKU.
  Precios en centavos, como los da Liquid.
{%- endcomment -%}
{%- paginate collection.products by 250 -%}
{"pagina":{{ paginate.current_page | json }},"paginas":{{ paginate.pages | json }},"productos":[
{%- for p in collection.products -%}
{"h":{{ p.handle | json }},"a":{{ p.available | json }},"p":{{ p.price | json }},"c":{{ p.compare_at_price | default: 0 | json }},"t":{{ p.title | json }},"s":{{ p.selected_or_first_available_variant.sku | json }}}{%- unless forloop.last -%},{%- endunless -%}
{%- endfor -%}
]}
{%- endpaginate -%}
"""


# ------------------------------------------------------------------ main --

def fotos(catalogo):
    """Rutas de todas las fotos que el Match puede pedir."""
    rutas = []
    for carpeta in ("notas", "acordes"):
        d = os.path.join(ROOT, "assets", "img", carpeta)
        rutas += [f"assets/img/{carpeta}/{f}" for f in sorted(os.listdir(d)) if f.endswith(".webp")]
    rutas += ["assets/img/marca.svg", "assets/fondo.jpg"]
    rutas += sorted({p["image"] for p in catalogo["products"] if p.get("image", "").startswith("assets/")})
    return rutas


def main():
    if not os.path.isfile(os.path.join(THEME, "layout", "theme.liquid")):
        raise SystemExit(f"{THEME} no parece un theme de Shopify (falta layout/theme.liquid)")
    assets = os.path.join(THEME, "assets")

    escritos = []

    def poner(nombre, texto):
        escribir(os.path.join(THEME, nombre), texto)
        escritos.append(nombre)

    poner("assets/cache-match-app.js", construir_js())
    poner("assets/cache-match-app.css", construir_css())
    for ruta, nombre in DATOS.items():
        shutil.copyfile(os.path.join(ROOT, ruta), os.path.join(assets, nombre))
        escritos.append("assets/" + nombre)

    catalogo = json.loads(leer("data", "catalog.json"))
    for ruta in fotos(catalogo):
        destino = aplanar_ruta(ruta)
        shutil.copyfile(os.path.join(ROOT, ruta), os.path.join(assets, destino))
        escritos.append("assets/" + destino)

    poner("sections/cache-match-app.liquid", SECCION.replace("__CUERPO__", cuerpo_html()))
    poner("templates/collection.cm-datos.liquid", DATOS_TIENDA)

    poner("layout/cm-totem.liquid", LAYOUT_TOTEM)
    poner("sections/cache-match-totem.liquid",
          seccion_totem(SECCION).replace("__CUERPO__", cuerpo_html()))
    if not os.path.exists(os.path.join(THEME, "templates", "page.totem.json")):
        poner("templates/page.totem.json", PAGINA_TOTEM)

    poner("assets/cache-telemetria.js", construir_js_telemetria())
    poner("assets/cache-telemetria.css", construir_css_telemetria())
    poner("layout/cm-telemetria.liquid", LAYOUT_TELEMETRIA)
    poner("sections/cache-telemetria.liquid", SECCION_TELEMETRIA.replace("__CUERPO__", cuerpo_telemetria()))
    poner("assets/cache-admin.js", construir_js_admin())
    poner("assets/cache-admin.css", construir_css_admin())
    shutil.copyfile(os.path.join(ROOT, SUPABASE_JS), os.path.join(assets, "cm-supabase.js"))
    escritos.append("assets/cm-supabase.js")
    poner("layout/cm-admin.liquid", LAYOUT_ADMIN)
    poner("sections/cache-admin.liquid", SECCION_ADMIN.replace("__CUERPO__", cuerpo_admin()))
    if not os.path.exists(os.path.join(THEME, "templates", "page.admin.json")):
        poner("templates/page.admin.json", PAGINA_ADMIN)
    poner("assets/cache-totems.js", construir_js_totems())
    poner("assets/cache-totems.css", construir_css_totems())
    poner("layout/cm-totems.liquid", LAYOUT_TOTEMS)
    poner("sections/cache-totems.liquid", SECCION_TOTEMS.replace("__CUERPO__", cuerpo_totems()))
    if not os.path.exists(os.path.join(THEME, "templates", "page.totems.json")):
        poner("templates/page.totems.json", PAGINA_TOTEMS)
    poner("assets/cache-mapa.js", construir_js_llevar())
    poner("assets/cache-mapa.css", construir_css_llevar())
    shutil.copyfile(os.path.join(ROOT, QR_JS), os.path.join(assets, "cm-qr.js"))
    escritos.append("assets/cm-qr.js")
    poner("layout/cm-mapa.liquid", LAYOUT_LLEVAR)
    poner("sections/cache-mapa.liquid", SECCION_LLEVAR.replace("__CUERPO__", cuerpo_llevar()))
    if not os.path.exists(os.path.join(THEME, "templates", "page.mapa.json")):
        poner("templates/page.mapa.json", PAGINA_LLEVAR)
    # La plantilla JSON es de las que el editor de Shopify puede reescribir:
    # se escribe solo si no existe, para no pisar lo que se haya tocado alla.
    if not os.path.exists(os.path.join(THEME, "templates", "page.telemetria.json")):
        poner("templates/page.telemetria.json", PAGINA_TELEMETRIA)

    # Lo que quedo en el theme de un armado anterior y ya no se genera. No se
    # borra solo: en la tienda hay que quitarlo a mano con push --only.
    nuestros = {os.path.basename(x) for x in escritos if x.startswith("assets/")}
    sobran = sorted(f for f in os.listdir(assets)
                    if (f.startswith("cm-") or f.startswith("cache-match-app.")
                        or f.startswith("cache-telemetria.") or f.startswith("cache-admin.")
                        or f.startswith("cache-mapa.") or f.startswith("cache-totems."))
                    and f not in nuestros)

    pesos = {x: os.path.getsize(os.path.join(THEME, x)) for x in escritos}
    grande = max(pesos, key=pesos.get)
    print(f"{THEME}: {len(escritos)} archivos, {sum(pesos.values()) / 1024 / 1024:.1f} MB")
    print(f"  el mas pesado: {grande} ({pesos[grande] / 1024:.0f} KB; el limite por archivo es 20 MB)")
    print(f"  cache-match-app.js {pesos['assets/cache-match-app.js'] / 1024:.0f} KB · "
          f"cache-match-app.css {pesos['assets/cache-match-app.css'] / 1024:.0f} KB")
    if sobran:
        print(f"  SOBRAN de un armado anterior ({len(sobran)}): " + ", ".join(sobran[:10]))


if __name__ == "__main__":
    main()
