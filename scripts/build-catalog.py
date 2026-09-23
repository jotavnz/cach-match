#!/usr/bin/env python3
"""
Genera data/catalog.json cruzando dos fuentes:

  1. data/venezuela-inventory.tsv  -> que hay fisicamente y cuanto
  2. reference/deck-v3.html        -> notas, acordes, tags, precios, imagenes

El cruce es por ProductID / campo `part` (ZX_PE-...), que coincide al 100%.

El inventario de Venezuela es la fuente de verdad de disponibilidad: el flag
`available` del catalogo viejo se ignora, porque se refiere a otro almacen
(170 de estos 280 estaban marcados como no disponibles alli).

Uso: python3 scripts/build-catalog.py
"""
import json, os, re, sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frag_merge

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INVENTORY = os.path.join(ROOT, "data", "venezuela-inventory.tsv")
SOURCE = os.path.join(ROOT, "reference", "deck-v3.html")
OUT = os.path.join(ROOT, "data", "catalog.json")
PORTADA = os.path.join(ROOT, "index.html")

CONC_PATTERNS = [
    ("max",   r"\b(?:extrait|elixir|parfum\s+intense)\b"),
    ("light", r"\b(?:eau\s+de\s+toilette|edt)\b"),
    ("lasting", r"\b(?:eau\s+de\s+parfum|edp)\b"),
    ("max",   r"\bparfum\b"),
    ("light", r"\b(?:eau\s+de\s+cologne|edc)\b"),
    ("mist",  r"\b(?:body\s+spray|body\s+mist|mist|splash|deodorant|oil)\b"),
]


# ---------------------------------------------------------------- escuela --
# La escuela olfativa se resuelve aqui y se guarda en cada producto, en vez
# de vivir en el motor: el motor no deberia llevar una lista de 89 marcas
# que se desactualiza sola. Cualquier marca que no encaje se reporta al
# construir, para que no caiga en silencio en el cajon equivocado.

ARABIC_HOUSES = [
    "lattafa", "armaf", "afnan", "al haramain", "maison alhambra", "rasasi",
    "ajmal", "jo milano", "ard al zaafaran", "swiss arabian", "khadlaj",
    "fragrance world", "paris corner", "zimaya", "atralia", "arabiyat",
    "orientica", "rayhaan", "zakat", "emper", "grandeur", "flavia",
    "bharara", "reyane tradition", "dumont", "cuba", "lomani", "zakat",
]

DESIGNER_HOUSES = [
    "carolina herrera", "versace", "paco rabanne", "calvin klein",
    "jean paul gaultier", "dolce", "hugo boss", "issey miyake", "mont blanc",
    "donna karan", "givenchy", "dior", "chanel", "prada", "armani",
    "yves saint laurent", "valentino", "moschino", "guess",
    "antonio banderas", "antonio puig", "tommy hilfiger", "nautica",
    "ralph lauren", "lacoste", "davidoff", "kenzo", "lancome", "bvlgari",
    "azzaro", "jimmy choo", "marc jacobs", "narciso rodriguez",
    "thierry mugler", "viktor & rolf", "coach", "clinique",
    "elizabeth arden", "elizabeth taylor", "cacharel", "joop", "adidas",
    "fila", "mercedes benz", "victorinox", "bentley", "guy laroche",
    "vera wang", "tous", "abercrombie", "hollister", "benetton",
    "britney spears", "paris hilton", "jennifer lopez", "katy perry",
    "rihanna", "ariana grande", "sabrina carpenter", "christian audigier",
    "jesus del pozo", "paloma picasso", "revlon", "aquolina", "jovan",
    "aramis", "cristiano ronaldo", "perry ellis",
]


# Que es cada articulo. El match recomienda perfumes: un set de 5 piezas o
# un body spray no son respuesta a "cual es el mio", y sus nombres larguisimos
# acumulaban coincidencias de keyword y se colaban al primer puesto.
# Se marcan aqui y se dejan en el catalogo (por si luego hay una seccion de
# regalos); el motor es quien los excluye del ranking.

SET_RE = re.compile(r"\b(set|pcs?|coffret|kit)\b", re.I)
MIST_RE = re.compile(r"\b(body\s+spray|body\s+mist|deodorant|deo|shower\s+gel|"
                     r"concentrated\s+oil|perfume\s+oil)\b", re.I)


# ------------------------------------------------------- correcciones -----
# Etiquetas revisadas a mano que sustituyen a las del CSV. Se aplican aqui y
# no en el motor, para que sobrevivan a cada reconstruccion del catalogo.

PRESENCE_TAGS = {"soft", "medium", "strong", "intense"}
CORRECTIONS = os.path.join(ROOT, "data", "tag-corrections.tsv")
SHOP_IMAGES = os.path.join(ROOT, "data", "shopify-images.tsv")
MANUAL_IMAGES = os.path.join(ROOT, "data", "manual-images.tsv")


#: Formatos que se aceptan en assets/img/, por orden de preferencia.
EXT_IMAGEN = (".png", ".webp", ".jpg", ".jpeg")


def read_manual_images(path=None):
    """Fotos propias, servidas desde assets/img/.

    Manda el ARCHIVO, no una lista. Todo lo que este en assets/img/ con el
    nombre de un `part` cuenta, sin tener que apuntarlo en ningun sitio: si
    alguien se tomo el trabajo de componer una imagen y la dejo ahi, es
    porque quiere esa y no la del catalogo automatico.

    El argumento se mantiene por compatibilidad con quien ya llamaba a esto
    con la ruta de la TSV, que ahora solo sirve para saber QUE descargar.
    """
    carpeta = os.path.join(ROOT, "assets", "img")
    fotos = {}
    if not os.path.isdir(carpeta):
        return fotos
    for nombre in sorted(os.listdir(carpeta)):
        part, ext = os.path.splitext(nombre)
        if ext.lower() in EXT_IMAGEN and part not in fotos:
            fotos[part] = f"assets/img/{nombre}"
    return fotos


def read_shop_images(path):
    """Fotos reales de la tienda. Las genera scripts/fetch-shopify-images.py."""
    fotos = {}
    if not os.path.exists(path):
        return fotos
    for line in open(path, encoding="utf-8"):
        if line.startswith("#") or line.startswith("part\t") or not line.strip():
            continue
        part, url = line.rstrip("\n").split("\t")[:2]
        fotos[part] = url
    return fotos


def read_shop_handles(path):
    """
    La URL de la ficha de cada producto en la tienda.

    Viaja en la cuarta columna del mismo TSV que las fotos: es el mismo cruce
    por SKU, asi que no tiene sentido pedirle a la tienda dos veces lo mismo.
    """
    urls = {}
    if not os.path.exists(path):
        return urls
    for line in open(path, encoding="utf-8"):
        if line.startswith("#") or line.startswith("part\t") or not line.strip():
            continue
        cols = line.rstrip("\n").split("\t")
        if len(cols) >= 4 and cols[3]:
            urls[cols[0]] = "https://www.cacheperfume.com/products/" + cols[3]
    return urls


def read_corrections(path):
    fixes = {}
    if not os.path.exists(path):
        return fixes
    for line in open(path, encoding="utf-8"):
        line = line.split("#")[0].strip()
        if not line:
            continue
        part, presence = line.split("\t")[:2]
        fixes[part.strip()] = presence.strip()
    return fixes


# -------------------------------------------------------------- riesgo ---
# "¿Vas a lo seguro o te arriesgas?" es UN eje, y hasta ahora el dato eran
# tres banderas sueltas: `safe` (90 productos), `premium` (82) y `bold` (55)
# sobre 122. Se pisaban -- 47 perfumes llevaban `safe` y `premium` a la vez,
# que es una contradiccion -- y el resultado era una pregunta que no elegia
# nada: medido sobre los 3.888 perfiles, sus tres opciones devolvian el mismo
# #1 el 62-64% de las veces.
#
# Aqui se convierte en lo que la pregunta dice que es: un orden, de mas
# consenso a menos, partido por la mitad. Cada perfume cae en un lado y solo
# uno. Medido: la influencia de la pregunta sube del 37% al 57% y el solape
# entre opciones baja del 63% al 43%.
#
# Los tags originales no se tocan: `premium` sigue alimentando la burbuja de
# "Huele carisimo" y los demas siguen puntuando. Esto viaja aparte, en
# `p["risk"]`, igual que `school` y `lasts`.

def consenso(p):
    """Cuanta gente lo lleva sin pensarlo, menos cuanto se sale de la norma."""
    t = set(p.get("tags") or [])
    return ((1 if "safe" in t else 0)
            + (1 if "viral" in t else 0)
            - (1 if "bold" in t else 0)
            - (1 if t & {"strong", "intense"} else 0))


def assign_risk(products):
    """Parte el catalogo por la mediana del consenso. Relativo a proposito:
    "menos visto" solo significa algo comparado con el resto de lo que hay."""
    orden = sorted(products, key=lambda p: (-consenso(p), p["sku"]))
    mitad = len(orden) // 2
    for i, p in enumerate(orden):
        p["risk"] = "safe" if i < mitad else "strong"
    return Counter(p["risk"] for p in products)


def apply_presence(tags, presence):
    """Deja una sola etiqueta de presencia, la revisada."""
    kept = [t for t in tags if t not in PRESENCE_TAGS]
    return sorted(kept + [presence])


# ----------------------------------------------------------- genero -------
# El genero se resuelve aqui con las tres fuentes que trae el CSV, porque
# se contradicen: 11 productos llevan "Unisex" en el nombre pero sus tags
# dicen un genero concreto. "Afnan 9 Am ... Unisex" tiene tags men/gift-men,
# y "Moschino Toy 2 Pearl ... Unisex" tiene tag women.
#
# Cuando el nombre dice unisex pero los tags senalan un genero, manda el
# tag: es dato propio de Cache, no un sufijo del titulo del proveedor.

NAME_GENDER = [
    ("unisex", r"\b(unisex|unisexes)\b"),
    ("women",  r"\b(women|woman|female|femme|dama|mujer)\b"),
    ("men",    r"\b(men|man|male|homme|caballero|hombre)\b"),
]


def gender_from_name(model):
    t = str(model or "").lower()
    for g, pattern in NAME_GENDER:
        if re.search(pattern, t):
            return g
    return None


def gender_from_tags(tags):
    t = set(tags or [])
    male = "men" in t or "gift-men" in t
    female = "women" in t or "gift-women" in t
    if male and female:
        return "unisex"
    if male:
        return "men"
    if female:
        return "women"
    if "unisex" in t or "gift-unisex" in t:
        return "unisex"
    return None


def resolve_gender(p):
    name = gender_from_name(p.get("model"))
    tags = gender_from_tags(p.get("tags"))
    field = p.get("gender")
    # el nombre manda salvo cuando dice unisex y los tags concretan
    if name == "unisex" and tags in ("men", "women"):
        return tags, True
    return name or tags or field or "unisex", False


def classify_kind(model):
    m = str(model or "")
    if SET_RE.search(m):
        return "set"
    if MIST_RE.search(m):
        return "mist"
    return "perfume"


def classify_school(brand):
    b = str(brand or "").lower()
    if any(h in b for h in ARABIC_HOUSES):
        return "arabic"
    if any(h in b for h in DESIGNER_HOUSES):
        return "designer"
    return ""


def parse_concentration(model):
    m = str(model or "").lower()
    for kind, pattern in CONC_PATTERNS:
        if re.search(pattern, m):
            return kind
    return "unknown"


def read_inventory(path):
    inv = {}
    for line in open(path, encoding="utf-8"):
        if line.startswith("#") or not line.strip():
            continue
        part, qty = line.split("\t")
        inv[part.strip()] = int(qty)
    return inv


def read_source(path):
    for line in open(path, encoding="utf-8"):
        if "const PRODUCTS" in line:
            return json.loads(line[line.index("["):line.rindex("]") + 1])
    raise SystemExit("No se encontro const PRODUCTS en " + path)


def sellar_portada(total):
    """Escribe el total de perfumes dentro del index.html.

    La portada lo pintaba vacio y lo rellenaba el JS al volver el fetch:
    se veia el hueco y luego el salto del parrafo. Con el numero ya en el
    HTML el primer pintado es el definitivo, y sellarlo aqui evita que se
    quede viejo cuando cambia el inventario.
    """
    with open(PORTADA, encoding="utf-8") as fh:
        html = fh.read()

    # El separador de millar es el de toLocaleString("es-MX") -- coma --,
    # no el del espanol de Espana. Si no coincide, pasando de mil el JS
    # reescribe el nodo al cargar y vuelve el parpadeo.
    nuevo = f'<strong data-catalog-count>{total:,}</strong>'
    patron = r"<strong data-catalog-count>.*?</strong>"
    sellado, n = re.subn(patron, nuevo, html, flags=re.S)

    if n == 0:
        # La portada ya no enseña la cifra: decirla antes de empezar condiciona
        # lo que la gente contesta, y es justo eso lo que se esta midiendo. No
        # es un fallo, asi que no se avisa de nada.
        return
    if n != 1:
        print(f"  AVISO: data-catalog-count aparece {n} veces en index.html, "
              f"no se sello")
        return
    if sellado != html:
        with open(PORTADA, "w", encoding="utf-8") as fh:
            fh.write(sellado)
        print(f"  index.html: portada sellada en {total} perfumes")


def main():
    inv = read_inventory(INVENTORY)
    raw = read_source(SOURCE)
    fixes = read_corrections(CORRECTIONS)
    frag = frag_merge.leer()
    fotos = read_shop_images(SHOP_IMAGES)
    urls = read_shop_handles(SHOP_IMAGES)
    fotos_manual = read_manual_images(MANUAL_IMAGES)

    by_part = {}
    for p in raw:
        if p.get("part"):
            by_part.setdefault(p["part"], p)

    out, missing, regendered_list = [], [], []
    con_frag = 0
    for part, qty in inv.items():
        p = by_part.get(part)
        if not p:
            missing.append(part)
            continue
        tags = p.get("tags") or []
        gender, regendered = resolve_gender({**p, "tags": tags})
        if regendered:
            regendered_list.append((p.get("brand"), p.get("model"), gender))
        if part in fixes:
            tags = apply_presence(tags, fixes[part])

        producto = {
            "brand":     p.get("brand") or "",
            "model":     p.get("model") or "",
            "sku":       p.get("sku") or part,
            "part":      part,
            "gender":    gender,
            "stock":     qty,
            "salePrice": round(float(p.get("salePrice") or 0), 2),
            "listPrice": round(float(p.get("listPrice") or 0), 2),
            "conc":      parse_concentration(p.get("model")),
            "school":    classify_school(p.get("brand")),
            "kind":      classify_kind(p.get("model")),
            "notes":     p.get("notes") or [],
            "accords":   p.get("accords") or [],
            "tags":      tags,
            # La propia va PRIMERO. Antes ganaba la de Shopify y una imagen
            # compuesta a mano se ignoraba en silencio si el producto ya
            # estaba publicado, que es justo cuando mas sentido tiene.
            "image":     fotos_manual.get(part) or fotos.get(part) or p.get("exactImage") or "",
            "url":       urls.get(part, ""),
            "sheet":     bool(p.get("hasTechSheet")),
            "retouched": bool(p.get("hasEditedImages")),
        }
        if part in frag:
            frag_merge.aplicar(producto, frag[part], fixes.get(part))
            con_frag += 1
        out.append(producto)

    reparto_riesgo = assign_risk(out)

    out.sort(key=lambda p: (p["brand"].lower(), p["model"].lower()))

    payload = {
        "generated": "build-catalog.py",
        "source": "venezuela-inventory.tsv + deck-v3.html",
        "inventoryRows": len(inv),
        "count": len(out),
        "products": out,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))

    sellar_portada(len(out))

    print(f"{os.path.relpath(OUT, ROOT)}: {len(out)} de {len(inv)} SKUs, "
          f"{os.path.getsize(OUT)/1024:.0f} KB")
    if missing:
        print(f"  SIN DATOS ({len(missing)}): " + ", ".join(missing[:8]))
    print(f"  unidades: {sum(p['stock'] for p in out)}")
    aplicadas = sum(1 for p in out if p["part"] in fixes)
    print(f"  correcciones de presencia aplicadas: {aplicadas} de {len(fixes)}")
    print(f"  genero:   {dict(Counter(p['gender'] for p in out))}")
    print(f"  riesgo:   {dict(reparto_riesgo)}")

    # Un perfume con menos de dos acordes NO compite (engine.baseEligible lo
    # descarta: con un solo acorde el reparto de credito le da la
    # especificidad maxima sin haberla ganado). Aqui se avisa, porque el caso
    # se llega solo: frag_merge.canon() une acordes -- "marino" y "acuatico"
    # son el mismo -- y al quitar el repetido un perfume de tres puede
    # quedarse en dos, o uno de dos en uno, y desaparecer del match sin que
    # nadie se entere.
    pobres = [p for p in out
              if p["kind"] == "perfume" and len(p.get("accords") or []) < 2]
    if pobres:
        print(f"  FUERA DEL MATCH por tener menos de 2 acordes ({len(pobres)}):")
        for p in pobres[:8]:
            print(f"    {p['brand']} {p['model'][:44]} -> {p.get('accords')}")
    print(f"  con datos reales de Fragrantica: {con_frag}")
    if regendered_list:
        print(f"  genero corregido por tags ({len(regendered_list)}):")
        for brand, model, g in regendered_list:
            print(f"    {str(brand)[:16]:16} {str(model)[:44]:44} -> {g}")
    print(f"  marcas:   {len(set(p['brand'] for p in out))}")
    sin_foto = [p for p in out if not p["image"] and p["kind"] == "perfume"]
    print(f"  con foto: {sum(1 for p in out if p['image'])}"
          f" ({sum(1 for p in out if p['part'] in fotos)} de la tienda,"
          f" {sum(1 for p in out if p['part'] in fotos_manual)} descargadas)")
    if sin_foto:
        print(f"  perfumes SIN foto ({len(sin_foto)}):")
        for p in sin_foto:
            print(f"    {p['model'][:56]}")
    print(f"  conc:     {dict(Counter(p['conc'] for p in out))}")
    print(f"  escuela:  {dict(Counter(p['school'] or 'SIN CLASIFICAR' for p in out))}")
    kinds = Counter(p["kind"] for p in out)
    print(f"  tipo:     {dict(kinds)}  -> el match usa {kinds['perfume']}")
    sin = sorted({p["brand"] for p in out if not p["school"]})
    if sin:
        print(f"  marcas sin escuela ({len(sin)}): " + ", ".join(sin))


if __name__ == "__main__":
    main()
