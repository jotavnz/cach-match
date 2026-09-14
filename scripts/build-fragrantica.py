#!/usr/bin/env python3
"""
Construye el catalogo de referencia de Fragrantica.

Sirve para dos cosas en el resultado:
  1. "Lo que pide tu perfil y no tenemos": perfumes que encajan con lo que
     pidio el cliente pero que Caché no tiene en inventario.
  2. El comparador En Caché / Fragrantica, para ver contra que compite lo
     que si tenemos.

Los perfumes externos pasan por LA MISMA tuberia que los propios
(frag_merge): mismos acordes normalizados, mismas etiquetas derivadas de
estilo, clima, ocasion y riesgo. Si se derivaran de otra forma, la
comparacion no diria nada.

La unica diferencia: Fragrantica no publica la estela en este volcado, asi
que se ESTIMA del perfil de fondo. Va marcada como estimada y por eso los
externos no se usan nunca para medir el motor, solo para enseñar contexto.

Uso: python3 scripts/build-fragrantica.py
"""
import csv, json, os, sys, re

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frag_merge

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGEN = os.path.join(ROOT, "assets", "fra_cleaned.csv")
SALIDA = os.path.join(ROOT, "data", "fragrantica.json")
CATALOGO = os.path.join(ROOT, "data", "catalog.json")

MIN_VOTOS = 250          # por debajo, la nota media no dice gran cosa
MAX_NOTAS = 5

# Los 84 acordes de Fragrantica, al vocabulario que ya usa el motor.
ACORDE = {
    "woody": "amaderado", "citrus": "citrico", "aromatic": "aromatico",
    "sweet": "dulce", "fruity": "frutal", "powdery": "atalcado",
    "floral": "floral", "warm spicy": "especiado", "white floral": "floral",
    "fresh spicy": "especiado", "amber": "ambarado", "vanilla": "vainilla",
    "musky": "limpio", "green": "verde", "rose": "rosa", "fresh": "fresco",
    "patchouli": "amaderado", "leather": "cuero", "earthy": "amaderado",
    "aquatic": "acuatico", "lavender": "aromatico", "oud": "oud",
    "iris": "atalcado", "yellow floral": "floral", "soft spicy": "especiado",
    "balsamic": "ambarado", "tropical": "tropical", "violet": "floral",
    "ozonic": "acuatico", "animalic": "cuero", "tuberose": "floral",
    "marine": "acuatico", "herbal": "aromatico", "caramel": "caramelo",
    "cinnamon": "especiado", "smoky": "ahumado", "mossy": "chipre",
    "almond": "almendra", "tobacco": "tabaco", "coconut": "coco",
    "lactonic": "cremoso", "honey": "dulce", "aldehydic": "atalcado",
    "nutty": "almendra", "cherry": "cereza", "cacao": "cacao",
    "coffee": "cafe", "salty": "salado", "anis": "especiado",
    "chocolate": "cacao", "rum": "dulce", "whiskey": "dulce",
    "mineral": "salado", "cannabis": "verde", "camphor": "aromatico",
    "champagne": "frutal", "conifer": "verde", "beeswax": "dulce",
    "sand": "salado", "savory": "especiado", "wine": "frutal",
    "vodka": "fresco", "coca-cola": "dulce", "soapy": "limpio",
    "alcohol": "fresco", "sour": "citrico", "bitter": "verde",
    "gourmand": "gourmand", "creamy": "cremoso", "spicy": "especiado",
    "oriental": "ambarado",
    # sin equivalente util: metallic, vinyl, asphault, clay, terpenic,
    # plastic, hot iron, oily, rubber, paper, gasoline, industrial glue,
    # brown scotch tape. Se descartan en vez de forzarlos.
}

PESADO = {"ambarado", "oud", "cuero", "tabaco", "ahumado", "incienso",
          "vainilla", "caramelo", "gourmand", "cremoso", "cafe", "cacao",
          "almendra", "amaderado", "chipre"}
VOLATIL = {"citrico", "acuatico", "verde", "fresco", "aromatico", "salado",
           "tropical", "limpio"}


def estela_estimada(accords):
    """Fragrantica no publica la estela aqui; se deduce del fondo."""
    a = set(accords)
    peso = len(a & PESADO) - len(a & VOLATIL)
    if peso >= 3:
        return "strong"
    if peso >= 1:
        return "medium"
    return "soft"


def titulo(t):
    t = re.sub(r"-", " ", str(t or "")).strip()
    return " ".join(w if w.isupper() else w.capitalize() for w in t.split())


def main():
    propios = json.load(open(CATALOGO, encoding="utf-8"))["products"]
    # para no ofrecer como "no tenemos" algo que si tenemos
    tengo = {(p["brand"].lower().strip(), re.sub(r"[^a-z0-9]", "", p["model"].lower())[:18])
             for p in propios}
    tengo_nombre = {re.sub(r"[^a-z0-9]", "", p["model"].lower())[:14] for p in propios}

    filas = list(csv.DictReader(open(ORIGEN, encoding="latin-1", newline=""), delimiter=";"))
    fuera, vistos = [], set()
    for x in filas:
        try:
            votos = int(x.get("Rating Count") or 0)
        except ValueError:
            votos = 0
        if votos < MIN_VOTOS:
            continue

        accords = []
        for i in range(1, 6):
            v = (x.get(f"mainaccord{i}") or "").strip().lower()
            m = ACORDE.get(v)
            if m and m not in accords:
                accords.append(m)
        if not accords:
            continue

        nombre = titulo(x.get("Perfume"))
        marca = titulo(x.get("Brand"))
        clave = (marca.lower(), re.sub(r"[^a-z0-9]", "", nombre.lower())[:18])
        if clave in vistos:
            continue
        vistos.add(clave)

        genero = (x.get("Gender") or "unisex").strip().lower()
        if genero not in ("men", "women", "unisex"):
            genero = "unisex"

        notas = []
        for campo in ("Top", "Middle", "Base"):
            for n in (x.get(campo) or "").split(","):
                n = n.strip().lower()
                if n and n != "unknown" and n not in notas:
                    notas.append(n)

        estela = estela_estimada(accords)
        tags = ({estela}
                | frag_merge.estilos(accords)
                | frag_merge.climas(accords)
                | frag_merge.ocasiones(accords, estela)
                | frag_merge.riesgos(accords, estela, None))

        try:
            nota = round(float((x.get("Rating Value") or "0").replace(",", ".")), 2)
        except ValueError:
            nota = 0.0

        idm = re.search(r"-(\d+)\.html", x.get("url") or "")
        fuera.append({
            "brand":   marca,
            "model":   nombre,
            "gender":  genero,
            "accords": accords,
            "notes":   notas[:MAX_NOTAS],
            "tags":    sorted(tags),
            "lasts":   frag_merge.duracion(accords, estela, None),
            "rating":  nota,
            "votos":   votos,
            "year":    (x.get("Year") or "").strip(),
            "fid":     int(idm.group(1)) if idm else 0,
            # se marca lo que ya vendemos para no ofrecerlo como "no tenemos"
            "enCache": clave in tengo or re.sub(r"[^a-z0-9]", "", nombre.lower())[:14] in tengo_nombre,
        })

    fuera.sort(key=lambda p: -p["votos"])
    empaquetar(fuera)


def empaquetar(fuera):
    """Escribe el JSON con los vocabularios indexados.

    `accords` y `tags` son vocabularios cerrados de unas pocas decenas de
    valores repetidos 13.000 veces: guardarlos como texto ocupaba 1,8 MB de
    los 5,5 del archivo. Como indices contra un diccionario al principio,
    bajan a una fraccion. El cliente los reconstruye al cargar.
    """
    voc_a, voc_t, voc_n = [], [], []
    ia, it, ino = {}, {}, {}

    def idx(v, voc, mapa):
        if v not in mapa:
            mapa[v] = len(voc)
            voc.append(v)
        return mapa[v]

    GEN = {"men": 0, "women": 1, "unisex": 2}
    filas = []
    for p in fuera:
        filas.append([
            p["brand"], p["model"], GEN[p["gender"]],
            [idx(a, voc_a, ia) for a in p["accords"]],
            [idx(t, voc_t, it) for t in p["tags"]],
            [idx(n, voc_n, ino) for n in p["notes"]],
            0 if p["lasts"] == "light" else 1,
            p["rating"], p["votos"], p["year"], p["fid"],
            1 if p["enCache"] else 0,
        ])

    payload = {
        "generated": "build-fragrantica.py",
        "source": "assets/fra_cleaned.csv",
        "minVotos": MIN_VOTOS,
        "count": len(filas),
        # el orden de las columnas de cada fila
        "campos": ["brand", "model", "gender", "accords", "tags", "notes",
                   "lasts", "rating", "votos", "year", "fid", "enCache"],
        "vocab": {"accords": voc_a, "tags": voc_t, "notes": voc_n,
                  "gender": ["men", "women", "unisex"], "lasts": ["light", "lasting"]},
        "rows": filas,
    }
    with open(SALIDA, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))

    import collections
    kb = os.path.getsize(SALIDA) // 1024
    print(f"{SALIDA}: {len(filas)} perfumes, {kb} KB")
    print(f"  vocabularios: {len(voc_a)} acordes, {len(voc_t)} etiquetas, {len(voc_n)} notas")
    print(f"  ya en Cache: {sum(1 for p in fuera if p['enCache'])}")
    print(f"  genero: {dict(collections.Counter(p['gender'] for p in fuera))}")


if __name__ == "__main__":
    main()
