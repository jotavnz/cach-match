#!/usr/bin/env python3
"""
Busca la ficha de Fragrantica de cada producto de la tienda.

La tienda no publica notas ni acordes, asi que salen del volcado completo de
Fragrantica (Kaggle, ledecanteur/fragrantica-perfumes, sep. 2026: 140 mil
perfumes). Ese archivo pesa 138 MB y no va al repositorio: se guarda en
reference/fragrantica-2026/perfumes.csv y se vuelve a bajar si se pierde.

Lo que sale de aqui, data/fragrantica-match.tsv, si va al repositorio: es lo
unico que necesita el build, y en una TSV se puede revisar a ojo que cada
producto cayo en su perfume.

EL CRUCE

Por marca y nombre, nunca por parecido suelto. "Hawas" y "Hawas for Her" son
perfumes distintos, igual que "9 PM" y "9 PM Elixir": un perfume equivocado es
peor que ninguno, porque el motor lo recomendaria con notas que no tiene. Por
eso la regla es estricta:

  - Todas las palabras del nombre de la tienda tienen que estar en el de
    Fragrantica (con tolerancia a erratas de una letra).
  - Lo que Fragrantica tenga de mas solo puede ser relleno ("for men",
    "pour homme", el nombre de la marca) o, como mucho, una palabra.
  - La concentracion cuenta: "Sauvage" EDT, "Sauvage Eau de Parfum" y
    "Sauvage Parfum" son tres perfumes, y "Eau Sauvage" otro. Entre los que
    casan igual de bien y son del genero del producto gana el de su
    concentracion; el nombre sin concentracion es la version base (en los de
    diseñador, la EDT). "Elixir" cuenta como concentracion y como palabra.
  - Una errata solo se perdona si no hay otro que case sin ella: "Ajwad" no
    es "Ajwaa", ni "Yummy" es "Gummy".
  - Entre empatados gana el del genero del producto y luego el mas votado.

Lo que no pasa queda sin ficha y se lista al final. Los errores que se vean
a ojo se corrigen en data/fragrantica-overrides.tsv, que manda sobre todo.

Uso: python3 scripts/match-fragrantica.py [ruta/a/perfumes.csv]
"""
import csv, os, re, sys, unicodedata
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOLCADO = os.path.join(ROOT, "reference", "fragrantica-2026", "perfumes.csv")
TIENDA = os.path.join(ROOT, "data", "shopify-catalog.tsv")
OVERRIDES = os.path.join(ROOT, "data", "fragrantica-overrides.tsv")
SALIDA = os.path.join(ROOT, "data", "fragrantica-match.tsv")

COLUMNAS = ["part", "fid", "slug", "cruce", "accords", "top", "middle", "base",
            "flat", "longevity", "sillage", "votos", "genero",
            # votos de la comunidad: en que temporada y a que hora lo usa
            "winter", "spring", "summer", "autumn", "day", "night",
            # nota media (1 a 5): con el catalogo grande hace falta saber
            # cual de los empatados gusta mas, ver calidad() en engine.js
            "rating"]

# Marca de la tienda -> marca(s) en Fragrantica, cuando no se llaman igual.
MARCAS = {
    "lattafa": ["lattafa perfumes", "maison alhambra"],
    "al haramain": ["al haramain perfumes"],
    "new brand": ["new brand parfums"],
    "paco rabanne": ["rabanne", "paco rabanne"],
    "mont blanc": ["montblanc"],
    "cuba": ["cuba paris"],
    "christian dior": ["dior"],
    "arabiyat": ["arabiyat prestige", "my perfumes"],
    "arabiyat my perfumes": ["arabiyat prestige", "my perfumes"],
    "lacoste": ["lacoste fragrances"],
    "united colors of benetton": ["benetton"],
    "house of dream": ["house of dreams"],
    "pepe jeans": ["pepe jeans london"],
    "victorinox": ["victorinox swiss army"],
    "anfar": ["anfar london", "adyan by anfar", "anfar 1950"],
    "riiffs": ["riiffs perfumes"],
    "thierry mugler": ["mugler"],
    "crystal": ["crystal parfum"],
    "emporio armani": ["giorgio armani"],
    "armani": ["giorgio armani"],
    "khadlaj": ["khadlaj perfumes"],
    "maison margiela": ["maison martin margiela"],
    "nino cerruti": ["cerruti"],
    "zimaya": ["zimaya", "afnan"],
    "french avenue": ["french avenue", "fragrance world"],
    # Marcas hermanas: Fragrantica las separa y la tienda las vende bajo la
    # casa madre ("Armaf Oros", "Jesus del Pozo Halloween", "Afnan Penthouse").
    "afnan": ["afnan", "rue broca"],
    "fragrance world": ["fragrance world", "french avenue"],
    "armaf": ["armaf", "oros"],
    "jesus del pozo": ["jesus del pozo", "halloween"],
    "jo milano": ["jo milano paris"],
}

csv.field_size_limit(10 ** 9)


def norm(t):
    t = unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode()
    t = t.lower().replace("&", " and ").replace("'", "").replace("’", "")
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


# Lo que se quita del titulo de la tienda: tamaño, concentracion, genero.
# "Elixir", "Intense", "Extrait", "Parfum" NO se quitan: en Fragrantica son
# perfumes distintos ("9 PM" y "9 PM Elixir").
# El tamaño corta el titulo: "3.4 Oz", "3.4 Edp" (sin Oz), "100 ml", "3. Oz".
# Un entero suelto NO, que es parte de muchos nombres: "9 PM", "212", "Stallion 53".
TAMANO = re.compile(r"((?<![.\w])\d+\.\d*|\b\d+\s*(?=o\s?z\b|ml\b|fl\b)).*$", re.I)
SET = re.compile(r"\b(set|gift set|coffret|kit)\b", re.I)
RELLENO_TIENDA = re.compile(
    r"\b(edp|edt|edc|eau de parfum|eau de toilette|eau de cologne|"
    r"for men|for women|for unisex|men|women|woman|man|unisex|kids|tester|"
    r"spray|new|limited edition|edition)\b", re.I)

# Palabras que Fragrantica añade y que no distinguen un perfume de otro.
# "Eau" no: "Eau Sauvage" no es "Sauvage" (la de "Eau de Parfum" se quita
# antes, con la concentracion).
RELLENO = set("""for men women man woman him her he she pour homme femme hombre mujer
unisex the de la le el di toilette parfum cologne edp edt spray and by
uomo donna ck ch dkny""".split())

# La concentracion, del titulo de la tienda y del nombre de Fragrantica. El
# orden importa: "Le Parfum Edp" es Le Parfum y "Extrait de Parfum", extrait.
CONCENTRACION = [
    ("elixir", r"\belixir\b"),
    ("extrait", r"\bextrait\b"),
    ("le parfum", r"\ble parfum\b"),
    ("edp", r"\b(edp|eau de parfum)\b"),
    ("edt", r"\b(edt|eau de toilette)\b"),
    ("edc", r"\b(edc|eau de cologne)\b"),
    ("parfum", r"\b(parfum|perfume)\b"),
]
CONC_FRAGRANTICA = re.compile(r"\b(extrait de parfum|eau de parfum|eau de toilette|"
                              r"eau de cologne|le parfum|extrait|parfum)\b")


def concentracion(t):
    t = norm(t)
    return next((c for c, rx in CONCENTRACION if re.search(rx, t)), None)


def castigo_conc(tienda, ficha):
    """0 si la ficha es de la concentracion del producto, 2 si es de otra. La
    ficha sin concentracion es la base: vale para una EDT y es segunda opcion
    para las demas."""
    if not tienda or ficha == tienda:
        return 0
    if ficha is None:
        return 0 if tienda == "edt" else 1
    return 2

# Palabras que la tienda pone y Fragrantica no: si faltan en la ficha, se
# perdona (con un punto de castigo, para preferir la ficha que si las tenga).
BLANDAS = set("""mini refillable collection spicy extrait perfume perfumes
concentre profumo my edition limited special""".split())

# Sublineas que la tienda antepone y Fragrantica no: "Lattafa Pride Pisa" es
# "Pisa". Van por marca porque fuera de ahi la palabra si distingue: "Le Male
# Pride" no es "Le Male".
SUBLINEAS = {"lattafa": {"pride"}, "new brand": {"prestige", "perfumes"}}

# Escrituras distintas del mismo nombre.
SINONIMOS = {"one": "1", "ohhh": "oh", "n1": "1", "no": "", "nº": ""}


def nombre_tienda(titulo, marca):
    t = re.sub(r"\(.*?\)", " ", titulo)
    t = TAMANO.sub("", t)
    t = SET.sub(" ", t)
    t = RELLENO_TIENDA.sub(" ", t)
    w = norm(t).split()
    for alias in [marca] + MARCAS.get(norm(marca), []) + ["paco rabanne", "rabanne", "montblanc", "dior"]:
        a = norm(alias).split()
        if a and w[:len(a)] == a:
            w = w[len(a):]
    return w


def igual(a, b):
    a, b = SINONIMOS.get(a, a), SINONIMOS.get(b, b)
    if a == b:
        return True
    if a.isdigit() or b.isdigit():
        return False
    if len(a) >= 5 and len(b) >= 5:
        # una letra de diferencia: "laventure" / "l aventure" ya se unen
        # al pegar; esto cubre "badee" / "bade e" y erratas de la tienda
        return _dist1(a, b)
    return False


def _dist1(a, b):
    if abs(len(a) - len(b)) > 1:
        return False
    i = j = d = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            i += 1; j += 1; continue
        d += 1
        if d > 1:
            return False
        if len(a) > len(b): i += 1
        elif len(b) > len(a): j += 1
        else: i += 1; j += 1
    return d + (len(a) - i) + (len(b) - j) <= 1


def puntuar(q, c):
    """None si no casa. Si casa, cuanto sobra en Fragrantica (menos es mejor)."""
    if not q or not c:
        return None
    if "".join(q) == "".join(c):
        return 0
    sobra = [x for x in c if not any(igual(x, y) for y in q)]
    falta = [x for x in q if not any(igual(x, y) for y in c)]
    if "".join(q) == "".join(c):
        # "laventure" contra "l aventure", "in 2 u" contra "in2u"
        return 0
    duras = [x for x in falta if x not in BLANDAS]
    if duras or len(falta) == len(q):
        return None
    utiles = [x for x in sobra if x not in RELLENO]
    if len(utiles) > 1:
        return None
    # cada palabra que solo casa por una errata cuenta, para que gane el exacto
    erratas = sum(1 for x in q if not any(SINONIMOS.get(x, x) == SINONIMOS.get(y, y) for y in c)
                  and any(igual(x, y) for y in c))
    return len(utiles) * 10 + len(sobra) + len(falta) + erratas


GENERO = {"Men": "male", "Women": "female", "Unisex": "unisex"}


def leer_volcado(path):
    por_marca = defaultdict(list)
    for r in csv.DictReader(open(path, encoding="utf-8", newline="")):
        marca = norm(r["brand"])
        r["conc"] = concentracion(r["name"])
        nombre = [w for w in CONC_FRAGRANTICA.sub(" ", norm(r["name"])).split()] or norm(r["name"]).split()
        # quitar la marca si Fragrantica la repite en el nombre
        mw = marca.split()
        if nombre[:len(mw)] == mw:
            nombre = nombre[len(mw):]
        nombre = [w for w in nombre if w not in RELLENO] or nombre
        nombre = [w for w in nombre if w not in mw] or nombre
        por_marca[marca].append((nombre, r))
    return por_marca


def leer_tienda(path):
    filas = (l for l in open(path, encoding="utf-8") if not l.startswith("#"))
    return list(csv.DictReader(filas, delimiter="\t"))


def leer_overrides(path):
    o = {}
    if not os.path.exists(path):
        return o
    for line in open(path, encoding="utf-8"):
        line = line.split("#")[0].strip()
        if not line:
            continue
        part, fid = line.split("\t")[:2]
        o[part.strip()] = fid.strip()
    return o


def fila_salida(part, r, cruce):
    return {
        "part": part, "fid": r["id"], "slug": r["slug"], "cruce": cruce,
        "accords": r["accords"], "top": r["notes_top"], "middle": r["notes_middle"],
        "base": r["notes_base"], "flat": r["notes_flat"],
        "longevity": r["longevity_avg"], "sillage": r["sillage_avg"],
        "votos": r["vote_count"], "genero": r["gender"],
        "winter": r["winter"], "spring": r["spring"], "summer": r["summer"],
        "autumn": r["autumn"], "day": r["day"], "night": r["night"],
        "rating": r["rating_avg"],
    }


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else VOLCADO
    if not os.path.exists(path):
        raise SystemExit(f"Falta el volcado de Fragrantica en {path}\n"
                         "Bajalo de https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes")
    por_marca = leer_volcado(path)
    por_id = {r["id"]: r for lista in por_marca.values() for _, r in lista}
    tienda = leer_tienda(TIENDA)
    overrides = leer_overrides(OVERRIDES)

    salida, sin, vistos = [], [], set()
    for p in tienda:
        part = p["part"]
        if part in vistos:
            continue
        vistos.add(part)
        if part in overrides:
            fid = overrides[part]
            if fid != "-" and fid in por_id:
                salida.append(fila_salida(part, por_id[fid], "manual"))
            continue

        marcas = MARCAS.get(norm(p["vendor"]), [norm(p["vendor"])])
        q = nombre_tienda(p["title"], p["vendor"])
        q = [w for w in q if w not in RELLENO] or q
        # la marca repetida dentro del nombre: "Dolce & Gabbana Dolce & Gabbana
        # Devotion", "Emporio Armani Stronger With You"
        de_marca = set(norm(p["vendor"]).split()) | {w for m in marcas for w in m.split()}
        q = [w for w in q if w not in de_marca] or q
        q = [w for w in q if w not in SUBLINEAS.get(norm(p["vendor"]), ())] or q
        genero = GENERO.get(p["type"])
        conc = concentracion(p["title"])
        mejor = None
        for m in marcas:
            for nombre, r in por_marca.get(norm(m), []):
                s = puntuar(q, [w for w in nombre if w not in de_marca] or nombre)
                if s is None:
                    continue
                votos = int(r["vote_count"] or 0)
                clave = (s, 0 if r["gender"] == genero else 1, castigo_conc(conc, r["conc"]), -votos)
                if not mejor or clave < mejor[0]:
                    mejor = (clave, r)
        if mejor:
            cruce = "exacto" if mejor[0][0] == 0 else "parecido"
            salida.append(fila_salida(part, mejor[1], cruce))
        else:
            sin.append(p)

    salida.sort(key=lambda f: f["part"])
    with open(SALIDA, "w", encoding="utf-8") as fh:
        fh.write("# Ficha de Fragrantica de cada producto de la tienda.\n")
        fh.write("# Generado por scripts/match-fragrantica.py -- para corregir un cruce,\n")
        fh.write("# data/fragrantica-overrides.tsv. Notas y acordes: nombre:peso|...\n")
        fh.write("\t".join(COLUMNAS) + "\n")
        for f in salida:
            fh.write("\t".join(str(f[c] or "") for c in COLUMNAS) + "\n")

    total = len(vistos)
    print(f"{os.path.relpath(SALIDA, ROOT)}: {len(salida)} de {total} productos con ficha")
    print(f"  cruce: {dict(Counter(f['cruce'] for f in salida))}")
    print(f"  sin ficha: {len(sin)}")
    marcas_sin = Counter(p["vendor"] for p in sin)
    print("  por marca: " + ", ".join(f"{m} {c}" for m, c in marcas_sin.most_common(15)))


if __name__ == "__main__":
    main()
