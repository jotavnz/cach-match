#!/usr/bin/env python3
"""
Genera data/catalog.json con el catalogo COMPLETO de la tienda.

Fuentes, de la que manda a la que rellena:

  1. data/shopify-catalog.tsv    -> que se vende: titulo, precio, foto, URL,
                                    si esta disponible. La da
                                    scripts/fetch-shopify-catalog.py
  2. data/fragrantica-data.tsv   -> notas, acordes y estela REVISADOS A MANO
                                    para los 111 perfumes del inventario de
                                    Venezuela. Mandan sobre Fragrantica.
  3. data/fragrantica-match.tsv  -> notas, acordes y votos de estela de
                                    Fragrantica para todo lo demas. La da
                                    scripts/match-fragrantica.py
  4. data/notas.tsv              -> el nombre en español de cada nota
  5. reference/deck-v3.html      -> etiquetas comerciales viejas (viral,
     data/venezuela-inventory.tsv   regalo...) de los de Venezuela que siguen
                                    en la tienda. Lo que solo esta en ese
                                    inventario y la tienda ya no vende NO
                                    entra: el catalogo es la tienda.

El cruce es por la parte estable del SKU (PE-XX-X-000000): la tienda usa
CP_...-UNI-1/SH y el inventario ZX_..., pero el nucleo coincide.

Un producto sin ficha (ni revisada ni de Fragrantica) entra al catalogo sin
notas ni acordes: el motor lo descarta (`baseEligible` pide dos acordes) y
este script lo lista al final para completarlo.

Uso: python3 scripts/build-catalog.py
"""
import csv, json, os, re, sys, unicodedata
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frag_merge

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INVENTORY = os.path.join(ROOT, "data", "venezuela-inventory.tsv")
SOURCE = os.path.join(ROOT, "reference", "deck-v3.html")
TIENDA = os.path.join(ROOT, "data", "shopify-catalog.tsv")
CRUCE = os.path.join(ROOT, "data", "fragrantica-match.tsv")
NOTAS = os.path.join(ROOT, "data", "notas.tsv")
OUT = os.path.join(ROOT, "data", "catalog.json")
#: Las reglas con las que se arma un perfume desde la descripcion de la tienda,
#: para que assets/js/tienda.js haga lo mismo en el navegador con los que
#: entren despues de este armado. Salen de las MISMAS tablas de aqui y de
#: frag_merge: una sola fuente, y scripts/test-tienda.mjs comprueba que el
#: JavaScript da lo mismo que este Python.
REGLAS = os.path.join(ROOT, "data", "reglas-tienda.json")
#: En que vitrina de la tienda esta cada perfume (ver el encabezado del archivo).
VITRINAS = os.path.join(ROOT, "data", "vitrinas.tsv")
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
    # catalogo completo de la tienda (oct. 2026)
    "al wataniah", "anfar", "asdaaf", "french avenue", "gulf orchid",
    "house of dream", "riiffs",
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
    # catalogo completo de la tienda (oct. 2026). El nicho occidental (Creed,
    # Tom Ford, Xerjoff...) va aqui: la pregunta es arabe o no, y el cliente
    # que pide "diseñador" busca ese registro, no una perfumeria del Golfo.
    "4711", "acqua di parma", "alfred sung", "animale", "armand basi",
    "banana republic", "beyonce", "billie eilish", "bond no", "burberry",
    "chloe", "creed", "david beckham", "diesel", "disney", "elie saab",
    "giardini di toscana", "gucci", "juicy couture", "lolita lempicka",
    "lorenzo pazzaglia", "maison francis kurkdjian", "maison margiela",
    "mariah carey", "michael kors", "nicki minaj", "nino cerruti",
    "oscar de la renta", "parfums de marly", "pepe jeans", "rabanne",
    "reebok", "rochas", "salvatore ferragamo", "tabac", "tom ford", "xerjoff",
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
    # La estela NO cuenta aqui: tiene su propia pregunta. Contarla en las dos
    # hacia imposible "seguro y que se note" (0 perfumes de 1.322 lo eran) y
    # el 97% de los fallos de "vas a lo seguro" venian de ese cruce.
    return ((1 if "safe" in t else 0)
            + (1 if "viral" in t else 0)
            - (1 if "bold" in t else 0))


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


# ------------------------------------------------------------ la tienda ---

def nucleo(sku):
    """La parte estable del SKU. La tienda usa CP_…-UNI-1/SH y el inventario ZX_…"""
    m = re.search(r"(PE-[A-Z0-9]+-[A-Z]-\d+)", str(sku or ""))
    return m.group(1) if m else None


def leer_tsv(path):
    if not os.path.exists(path):
        return []
    filas = (l for l in open(path, encoding="utf-8") if not l.startswith("#"))
    return list(csv.DictReader(filas, delimiter="\t"))


GENERO_TIENDA = {"Men": "men", "Women": "women", "Unisex": "unisex"}


def genero_tienda(p):
    """El nombre manda; si no dice nada, el tipo de producto de la tienda."""
    return gender_from_name(p["title"]) or GENERO_TIENDA.get(p["type"]) or "unisex"


def tamano_oz(titulo):
    m = re.search(r"(\d+(?:\.\d+)?)\s*o\s?z\b", titulo, re.I)
    return float(m.group(1)) if m else None


# ------------------------------------------------------ Fragrantica 2026 --
# Las fichas de Fragrantica para lo que no se reviso a mano. Pasan por la
# MISMA tuberia que las revisadas (frag_merge.aplicar): mismos acordes,
# mismas etiquetas derivadas. La unica diferencia es de donde sale la estela.

def pelado(s):
    return "".join(c for c in unicodedata.normalize("NFD", str(s).lower())
                   if not unicodedata.combining(c))


def leer_notas(path):
    tabla = {}
    for f in leer_tsv(path):
        tabla[f["en"].strip().lower()] = f["es"].strip()
    return tabla


#: Cuantos acordes y con que fuerza minima (0-100) a partir del tercero.
#: Calibrado contra los 111 revisados a mano, que traen 3 o 4.
MAX_ACORDES = 4
FUERZA_MINIMA = 40

#: La estela votada (1 intima .. 4 enorme) a las cuatro del catalogo. Cortes
#: elegidos midiendo contra la estela que el equipo puso a mano en los 78
#: perfumes que tienen las dos: coinciden en el 69% y nunca se van mas de un
#: escalon. El voto es ruidoso; la revision a mano sigue mandando.
CORTES_ESTELA = ((1.82, "soft"), (2.54, "medium"), (3.12, "strong"))


def estela_votada(sillage):
    for corte, nombre in CORTES_ESTELA:
        if sillage < corte:
            return nombre
    return "intense"


def ficha_fragrantica(fila, notas_es, sin_traducir):
    """La fila de data/fragrantica-match.tsv en la forma que espera frag_merge."""
    notas = []
    for col in ("top", "middle", "base", "flat"):
        for item in filter(None, (fila.get(col) or "").split("|")):
            en = item.rsplit(":", 1)[0].strip().lower()
            es = notas_es.get(en)
            if es == "-":       # no es una nota: data/notas.tsv lo descarta
                continue
            if not es:
                sin_traducir[en] += 1
                continue
            if es not in notas:
                notas.append(es)

    acordes = []
    for item in filter(None, (fila.get("accords") or "").split("|")):
        nombre, fuerza = item.rsplit(":", 1)
        a = frag_merge.ACORDE_FRAGRANTICA.get(nombre.strip().lower())
        # Los dos primeros entran siempre: el motor pide dos acordes, y el
        # segundo de Fragrantica es el segundo olor aunque vaya flojo.
        if a and a not in acordes and (len(acordes) < 2 or int(fuerza) >= FUERZA_MINIMA):
            acordes.append(a)
    acordes = frag_merge.sin_repetir([frag_merge.canon(a) for a in acordes])[:MAX_ACORDES]

    if fila.get("sillage"):
        estela = estela_votada(float(fila["sillage"]))
    else:
        estela = estela_estimada(acordes)
    return {
        "notes": notas,
        "accords": acordes,
        "estela": estela,
        "fuente": f"Fragrantica 2026 #{fila['fid']} ({fila['slug']})",
    }


def ficha_tienda(fila, notas_es, sin_traducir):
    """La ficha que trae la descripcion del producto en la tienda.

    Es el ultimo recurso: solo cuando no hay ficha revisada ni de
    Fragrantica. Sale de Fragrantica (coincide el 89% en el primer acorde),
    pero sin fuerza de acorde ni votos de estela: se toman los cuatro
    primeros acordes, que es lo que lleva la mayoria de los de Fragrantica,
    y la estela se deduce del fondo.
    """
    if not fila.get("accords"):
        return None
    notas = []
    for col in ("top", "middle", "base"):
        for en in filter(None, (fila.get(col) or "").split("|")):
            es = notas_es.get(en)
            if es == "-":       # no es una nota: data/notas.tsv lo descarta
                continue
            if not es:
                sin_traducir[en] += 1
                continue
            if es not in notas:
                notas.append(es)
    acordes = []
    for nombre in filter(None, fila["accords"].split("|")):
        a = frag_merge.ACORDE_FRAGRANTICA.get(nombre)
        if a and a not in acordes:
            acordes.append(a)
    acordes = frag_merge.sin_repetir([frag_merge.canon(a) for a in acordes])[:MAX_ACORDES]
    return {
        "notes": notas,
        "accords": acordes,
        "estela": estela_estimada(acordes),
        "fuente": "Descripcion de la tienda",
    }


PESADO = {"ambarado", "oud", "cuero", "tabaco", "ahumado", "incienso",
          "vainilla", "caramelo", "gourmand", "cremoso", "cafe", "cacao",
          "almendra", "amaderado", "chipre"}
VOLATIL = {"citrico", "acuatico", "verde", "fresco", "aromatico", "salado",
           "tropical", "limpio"}


def estela_estimada(accords):
    """Sin votos de estela, se deduce del fondo (igual que build-fragrantica)."""
    a = set(accords)
    peso = len(a & PESADO) - len(a & VOLATIL)
    return "strong" if peso >= 3 else "medium" if peso >= 1 else "soft"


#: Clima por los votos de temporada de Fragrantica: r = (verano - invierno) /
#: (verano + invierno). Calor si r >= 0.1, frio si r <= -0.1, templado si
#: |r| <= 0.4: un perfume puede ser calor+templado o frio+templado, nunca
#: calor y frio. Con los acordes, "templado" lo reclamaba el 92% del catalogo
#: y "frio" solo el 28%, asi que la pregunta no separaba; con votos queda
#: calor 51% / frio 41% / templado 34%.
CLIMA_CORTE, TEMPLADO_CORTE, MIN_VOTOS_TEMPORADA = 0.1, 0.4, 10

#: Duracion por los votos de longevidad (1 muy debil .. 5 eterna). La
#: mediana del catalogo es 3,25: por debajo dura poco.
CORTE_DURACION = 3.25


def climas_votados(fila):
    if not fila or not fila.get("winter"):
        return None
    w, v = int(fila["winter"] or 0), int(fila["summer"] or 0)
    if w + v < MIN_VOTOS_TEMPORADA:
        return None
    r = (v - w) / (v + w)
    hits = set()
    if r >= CLIMA_CORTE:
        hits.add("heat")
    if r <= -CLIMA_CORTE:
        hits.add("cool")
    if abs(r) <= TEMPLADO_CORTE:
        hits.add("warm")
    return hits


#: Dia o noche por los votos de Fragrantica; los cortes viven en
#: frag_merge.ocasiones_votadas. Por debajo de esto no se fia del reparto.
MIN_VOTOS_DIA_NOCHE = 10


def noche_votada(fila):
    """(noche - dia) / (noche + dia), o None si no hay votos suficientes."""
    if not fila or not fila.get("day"):
        return None
    d, n = int(fila["day"] or 0), int(fila["night"] or 0)
    if d + n < MIN_VOTOS_DIA_NOCHE:
        return None
    return (n - d) / (n + d)


def duracion_votada(fila):
    if not fila or not fila.get("longevity"):
        return None
    return "light" if float(fila["longevity"]) < CORTE_DURACION else "lasting"


def una_por_perfume(productos, fid_de, inventario):
    """Un frasco por perfume entre los sueltos.

    La tienda vende el mismo perfume en 3.4, 1.7 y 6.7 oz, y los tres traen la
    misma ficha. En el match competirian entre ellos por el mismo hueco. Se
    queda el del inventario de Venezuela (trae la ficha revisada a mano y
    puede tener votos), luego el disponible y, entre iguales, el mas cercano
    a 3.4 oz, que es el tamaño de referencia. Sets y body sprays no se tocan: el motor ya no los
    usa y conviene que esten si un dia hay seccion de regalos.
    """
    grupos = {}
    for p in productos:
        fid = fid_de.get(p["part"])
        if p["kind"] != "perfume" or not fid:
            continue
        grupos.setdefault(fid, []).append(p)
    fuera = set()
    for lista in grupos.values():
        if len(lista) < 2:
            continue
        lista.sort(key=lambda p: (p["part"] not in inventario, not p["available"],
                                  abs((tamano_oz(p["model"]) or 3.4) - 3.4),
                                  p["salePrice"]))
        # Los de Venezuela no se quitan nunca: ya estaban en el catalogo, tienen
        # existencia fisica y pueden tener votos guardados por su SKU.
        quitados = [p for p in lista[1:] if p["part"] not in inventario]
        fuera.update(id(p) for p in quitados)
        # Los otros tamaños se apuntan en el que se queda: en la tienda, si
        # este se agota y otro tamaño sigue disponible, tienda.js enseña ese.
        if quitados:
            lista[0]["hermanos"] = [handle_de(p) for p in quitados if handle_de(p)]
    return [p for p in productos if id(p) not in fuera], len(fuera)


def handle_de(p):
    """El handle de la tienda, que es el final de la URL del producto."""
    url = p.get("url") or ""
    return url.rsplit("/products/", 1)[-1] if "/products/" in url else ""


def poner_vitrinas(productos):
    """`vitrina` en cada producto de data/vitrinas.tsv. Devuelve cuantos se
    pusieron y las claves que no casaron con nada.

    Se busca por SKU, numero de parte, handle o nombre exacto, y en los que se
    quedaron fuera por tamaño repetido (`hermanos`): la lista la hace la
    tienda con lo que tiene en la vitrina, y puede ser el frasco de 1.7."""
    filas = [f for f in leer_tsv(VITRINAS) if (f.get("clave") or "").strip()]
    if not filas:
        return 0, []
    indice = {}
    for p in productos:
        claves = {p["sku"], p["part"], p["part"].removeprefix("ZX_"), handle_de(p),
                  p["model"].strip().lower(), *p.get("hermanos", [])}
        for c in claves:
            if c:
                indice.setdefault(str(c).strip().lower(), p)
    puestas, sin = 0, []
    for f in filas:
        clave = f["clave"].strip()
        p = indice.get(clave.lower())
        if not p:
            sin.append(clave)
            continue
        p["vitrina"] = f.get("vitrina", "").strip()
        puestas += 1
    return puestas, sin


def escribir_reglas(corte):
    """Las tablas que usa tienda.js para armar un perfume nuevo en el navegador."""
    notas = {f["en"].strip().lower(): f["es"].strip() for f in leer_tsv(NOTAS)}
    conjuntos = lambda d: {k: sorted(v) for k, v in d.items()}
    reglas = {
        "generated": "build-catalog.py",
        "rotulos": [["accords", "main accords"], ["top", "top notes"],
                    ["middle", "middle notes"], ["base", "base notes"]],
        "notas": notas,
        "acordeFragrantica": frag_merge.ACORDE_FRAGRANTICA,
        "canon": frag_merge.CANON,
        "maxAcordes": MAX_ACORDES,
        "pesado": sorted(PESADO), "volatilEstela": sorted(VOLATIL),
        "estilo": conjuntos(frag_merge.STYLE),
        "clima": conjuntos(frag_merge.CLIMATE),
        "ocasion": {k: sorted(getattr(frag_merge, k)) for k in
                    ("NOCTURNO", "AMABLE", "SOBRIO_OFICINA", "AZUCAR", "MAGNETICO", "FIESTA")},
        "riesgo": {k: sorted(getattr(frag_merge, k)) for k in
                   ("COMPLACIENTE", "ELABORADO", "POLARIZANTE")},
        "fondo": sorted(frag_merge.FONDO), "volatil": sorted(frag_merge.VOLATIL),
        "arabes": ARABIC_HOUSES, "disenador": DESIGNER_HOUSES,
        "concentracion": CONC_PATTERNS,
        "set": SET_RE.pattern, "mist": MIST_RE.pattern,
        "generoNombre": NAME_GENDER, "generoTienda": GENERO_TIENDA,
        # assign_risk parte por la mediana del consenso; un perfume nuevo cae
        # del lado que le tocaria si hubiera estado al armar
        "riesgoCorte": corte,
    }
    with open(REGLAS, "w", encoding="utf-8") as fh:
        json.dump(reglas, fh, ensure_ascii=False, separators=(",", ":"))


def main():
    inv = read_inventory(INVENTORY)
    raw = read_source(SOURCE)
    fixes = read_corrections(CORRECTIONS)
    frag = frag_merge.leer()
    fotos = read_shop_images(SHOP_IMAGES)
    urls = read_shop_handles(SHOP_IMAGES)
    fotos_manual = read_manual_images(MANUAL_IMAGES)

    tienda = leer_tsv(TIENDA)
    cruce = {f["part"]: f for f in leer_tsv(CRUCE)}
    notas_es = leer_notas(NOTAS)

    by_part = {}
    for p in raw:
        if p.get("part"):
            by_part.setdefault(p["part"], p)

    # "Viral" venia de la plantilla vieja y solo la tienen los 122 de
    # Venezuela. Para los demas se lee de Fragrantica: cuanta gente lo ha
    # votado, partido por la mediana del propio catalogo. Relativo a
    # proposito, igual que el riesgo.
    votos = sorted(int(f["votos"] or 0) for f in cruce.values())
    mediana_votos = votos[len(votos) // 2] if votos else 0

    out, regendered_list = [], []
    con_frag = con_fragrantica = con_tienda = 0
    sin_traducir = Counter()
    fid_de = {}
    vistos = set()

    def construir(part, p_deck, tienda_fila):
        nonlocal con_frag, con_fragrantica, con_tienda
        deck = p_deck or {}
        tags = list(deck.get("tags") or [])
        if tienda_fila:
            modelo = tienda_fila["title"]
            marca = tienda_fila["vendor"]
            # Los votos se guardan por SKU: los de Venezuela conservan el suyo
            # de siempre (14 llevan el prefijo CP_) para no perder su historial.
            sku = deck.get("sku") or tienda_fila["sku"].removeprefix("CP_")
            gender = genero_tienda(tienda_fila)
            precio = float(tienda_fila["price"] or 0)
            lista = float(tienda_fila["compare"] or 0) or precio
            disponible = tienda_fila["available"] == "1"
            url = "https://www.cacheperfume.com/products/" + tienda_fila["handle"]
            foto_tienda = tienda_fila["image"]
        else:
            modelo = deck.get("model") or ""
            marca = deck.get("brand") or ""
            sku = deck.get("sku") or part
            gender, regendered = resolve_gender({**deck, "tags": tags})
            if regendered:
                regendered_list.append((marca, modelo, gender))
            precio = float(deck.get("salePrice") or 0)
            lista = float(deck.get("listPrice") or 0)
            disponible = True
            url = urls.get(part, "")
            foto_tienda = fotos.get(part) or deck.get("exactImage") or ""
        if part in fixes:
            tags = apply_presence(tags, fixes[part])

        producto = {
            "brand":     marca,
            "model":     modelo,
            "sku":       sku,
            "part":      part,
            "gender":    gender,
            # El motor descarta stock 0. Se vende todo el catalogo, agotado o
            # no: `available` dice lo que la tienda tiene ahora mismo.
            "stock":     inv.get(part, 1),
            "available": disponible,
            "salePrice": round(precio, 2),
            "listPrice": round(lista, 2),
            "conc":      parse_concentration(modelo),
            "school":    classify_school(marca),
            "kind":      classify_kind(modelo),
            "notes":     deck.get("notes") or [],
            "accords":   deck.get("accords") or [],
            "tags":      tags,
            # La propia va PRIMERO. Antes ganaba la de Shopify y una imagen
            # compuesta a mano se ignoraba en silencio si el producto ya
            # estaba publicado, que es justo cuando mas sentido tiene.
            "image":     fotos_manual.get(part) or foto_tienda,
            "url":       url,
            "sheet":     bool(deck.get("hasTechSheet")),
            "retouched": bool(deck.get("hasEditedImages")),
        }
        fila = cruce.get(nucleo(part))
        # `is not None` y no `if v`: un reparto dia/noche de 0,0 es un dato
        votado = {k: v for k, v in (("climas", climas_votados(fila)),
                                    ("lasts", duracion_votada(fila)),
                                    ("noche", noche_votada(fila))) if v is not None}
        if part in frag:
            # la ficha revisada manda en notas, acordes y estela; los votos de
            # temporada y duracion son de la comunidad y valen igual
            frag_merge.aplicar(producto, {**frag[part], **votado}, fixes.get(part))
            con_frag += 1
        elif fila:
            ficha = {**ficha_fragrantica(fila, notas_es, sin_traducir), **votado}
            if not p_deck and int(fila["votos"] or 0) >= mediana_votos:
                producto["tags"].append("viral")
            frag_merge.aplicar(producto, ficha, fixes.get(part))
            con_fragrantica += 1
        elif tienda_fila and (ficha := ficha_tienda(tienda_fila, notas_es, sin_traducir)):
            frag_merge.aplicar(producto, ficha, fixes.get(part))
            con_tienda += 1
        if fila:
            fid_de[part] = fila["fid"]
            # Cuanto gusta y a cuanta gente. Con 1.322 perfumes hay muchos
            # que cumplen lo mismo, y el motor desempata con esto: ver
            # calidad() en engine.js.
            if fila.get("rating"):
                producto["rating"] = round(float(fila["rating"]), 2)
                producto["votos"] = int(fila["votos"] or 0)
        return producto

    for t in tienda:
        n = nucleo(t["part"]) or t["part"]
        part = "ZX_" + n if nucleo(t["part"]) else t["part"]
        if part in vistos:
            continue
        vistos.add(part)
        # El deck solo vale para los 122 de Venezuela: para el resto trae
        # notas y acordes de PLANTILLA (705 productos compartian las mismas
        # notas), que es justo lo que frag_merge vino a sustituir.
        out.append(construir(part, by_part.get(part) if part in inv else None, t))

    # Lo de Venezuela que la tienda ya no vende se queda fuera, a proposito.
    solo_venezuela = [part for part in inv if part not in vistos]

    out, repetidos = una_por_perfume(out, fid_de, inv)
    vitrinas_puestas, vitrinas_sin = poner_vitrinas(out)

    reparto_riesgo = assign_risk(out)
    orden = sorted(out, key=lambda p: (-consenso(p), p["sku"]))
    ultimo_seguro = orden[len(orden) // 2 - 1]
    escribir_reglas({"consenso": consenso(ultimo_seguro), "sku": ultimo_seguro["sku"]})

    # Lo que la tienda vende y el match conoce pero no ofrece (tamaños
    # repetidos de la ficha de Venezuela, SKUs duplicados): sin esta lista,
    # tienda.js los tomaria por nuevos y los pediria uno a uno en cada visita.
    en_catalogo = {handle_de(p) for p in out} | {h for p in out for h in p.get("hermanos", [])}
    otros = sorted({t["handle"] for t in tienda} - en_catalogo)

    out.sort(key=lambda p: (p["brand"].lower(), p["model"].lower()))

    payload = {
        "generated": "build-catalog.py",
        "source": "shopify-catalog.tsv + fragrantica-data.tsv + fragrantica-match.tsv",
        "storeRows": len(tienda),
        "count": len(out),
        "otros": otros,
        "products": out,
    }
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))

    sellar_portada(len(out))

    print(f"{os.path.relpath(OUT, ROOT)}: {len(out)} productos, "
          f"{os.path.getsize(OUT)/1024:.0f} KB")
    print(f"  de la tienda: {len(tienda)} ({sum(p['available'] for p in out)} disponibles); "
          f"de Venezuela fuera por no estar en la tienda: {len(solo_venezuela)}; "
          f"tamaños repetidos fuera: {repetidos}")
    aplicadas = sum(1 for p in out if p["part"] in fixes)
    print(f"  correcciones de presencia aplicadas: {aplicadas} de {len(fixes)}")
    if vitrinas_puestas or vitrinas_sin:
        print(f"  vitrinas: {vitrinas_puestas} puestas"
              + (f"; NO ENCONTRADAS ({len(vitrinas_sin)}): " + ", ".join(vitrinas_sin[:15])
                 if vitrinas_sin else ""))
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
        sin_ficha = [p for p in pobres if not p.get("accords")]
        print(f"  FUERA DEL MATCH por tener menos de 2 acordes ({len(pobres)}, "
              f"{len(sin_ficha)} sin ficha de Fragrantica):")
        for p in [p for p in pobres if p.get("accords")][:8]:
            print(f"    {p['brand']} {p['model'][:44]} -> {p.get('accords')}")
    print(f"  ficha revisada a mano: {con_frag}; de Fragrantica 2026: {con_fragrantica}; "
          f"de la descripcion de la tienda: {con_tienda}")
    if sin_traducir:
        print(f"  NOTAS SIN TRADUCIR en data/notas.tsv ({len(sin_traducir)}): "
              + ", ".join(n for n, _ in sin_traducir.most_common(20)))
    if regendered_list:
        print(f"  genero corregido por tags ({len(regendered_list)}):")
        for brand, model, g in regendered_list:
            print(f"    {str(brand)[:16]:16} {str(model)[:44]:44} -> {g}")
    print(f"  marcas:   {len(set(p['brand'] for p in out))}")
    sin_foto = [p for p in out if not p["image"] and p["kind"] == "perfume"]
    print(f"  con foto: {sum(1 for p in out if p['image'])}"
          f" ({sum(1 for p in out if 'cdn.shopify.com' in p['image'])} de la tienda,"
          f" {sum(1 for p in out if p['part'] in fotos_manual)} propias)")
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
