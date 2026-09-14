#!/usr/bin/env python3
"""
FASE 1.1 — Auditoria de profundidad de metadata.

Mide, para cada perfume, si tiene informacion suficiente en las diez
dimensiones de la taxonomia Cache Match, y emite:

  - un resumen por dimension (que cubre el catalogo y que no)
  - data/enrichment-worksheet.tsv, editable, con los huecos de cada producto

No modifica nada. Solo describe el estado actual.

Uso: python3 scripts/audit-metadata.py
"""
import json, os
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATALOG = os.path.join(ROOT, "data", "catalog.json")
OUT = os.path.join(ROOT, "data", "enrichment-worksheet.tsv")

# --- vocabulario que el dato ACTUAL puede expresar en cada dimension -------
PERFIL = {"fresco", "dulce", "elegante", "gourmand", "amaderado", "floral",
          "frutal", "limpio", "intenso", "ambarado", "cálido", "ahumado",
          "cuero", "acuático", "almizclado", "tropical", "cítrico", "oud"}

FAMILIAS = {"cítrico", "acuático", "verde", "floral", "rosa", "frutal",
            "vainilla", "ámbar", "madera", "oud", "cuero", "tabaco",
            "gourmand", "café", "especias", "almizcle", "jazmín", "canela",
            "coco", "caramelo", "azafrán", "resinas", "cremoso", "jabón",
            "limón", "bergamota", "mandarina", "amaderado", "fresco",
            "dulce", "elegante", "intenso", "azúcar", "aromático", "frutas",
            "jugoso", "especias", "ahumado", "limpio", "verde"}

OCASION = {"daily", "office", "date", "party", "night"}
CLIMA = {"heat", "warm", "cool"}
# OJO: proyeccion e intensidad leen los MISMOS tags en el dato actual.
PROYECCION = {"soft", "medium", "strong"}
INTENSIDAD = {"soft", "medium", "strong", "intense"}

DIMENSIONS = [
    ("perfil",      lambda p: {a.lower() for a in p["accords"]} & PERFIL,   2),
    ("notas",       lambda p: {n.lower() for n in p["notes"]} & FAMILIAS,   3),
    ("acordes",     lambda p: set(a.lower() for a in p["accords"]),         2),
    ("ocasion",     lambda p: set(p["tags"]) & OCASION,                     2),
    ("clima",       lambda p: set(p["tags"]) & CLIMA,                       1),
    ("proyeccion",  lambda p: set(p["tags"]) & PROYECCION,                  1),
    ("intensidad",  lambda p: set(p["tags"]) & INTENSIDAD,                  1),
    ("versatilidad", lambda p: set(),                                       1),
    ("escuela",     lambda p: {p["school"]} if p.get("school") else set(),  1),
    ("genero",      lambda p: {p["gender"]} if p.get("gender") else set(),  1),
]


def main():
    data = json.load(open(CATALOG, encoding="utf-8"))
    P = [p for p in data["products"] if p.get("kind", "perfume") == "perfume"]

    print(f"FASE 1.1 — AUDITORIA DE METADATA")
    print(f"catalogo: {len(P)} perfumes elegibles "
          f"(de {data['count']} articulos)\n")

    print("COBERTURA POR DIMENSION")
    print("-" * 66)
    print(f"  {'dimension':14} {'con dato':>9} {'sin dato':>9} {'suficiente':>11}   minimo")
    gaps = {}
    for name, get, minimum in DIMENSIONS:
        con = sum(1 for p in P if get(p))
        suf = sum(1 for p in P if len(get(p)) >= minimum)
        gaps[name] = suf
        pct = round(suf / len(P) * 100)
        flag = "  <-- sin dato ninguno" if con == 0 else ""
        print(f"  {name:14} {con:9} {len(P)-con:9} {str(pct)+'%':>11}   >={minimum}{flag}")

    # --- profundidad total por producto ---------------------------------
    def depth(p):
        return sum(1 for name, get, m in DIMENSIONS if len(get(p)) >= m)

    print("\nPRODUCTOS POR NUMERO DE DIMENSIONES CUBIERTAS (de 10)")
    print("-" * 66)
    dist = Counter(depth(p) for p in P)
    for k in sorted(dist, reverse=True):
        bar = "#" * min(50, dist[k])
        print(f"  {k:2} dimensiones  {dist[k]:4}  {bar}")

    # --- los flacos ------------------------------------------------------
    weak = sorted(P, key=lambda p: (depth(p), len(p["tags"]) + len(p["notes"])))
    threshold = 7
    flacos = [p for p in weak if depth(p) < threshold]
    print(f"\nPRODUCTOS FLACOS (menos de {threshold} dimensiones cubiertas): "
          f"{len(flacos)} de {len(P)}")
    print("-" * 66)
    for p in flacos[:18]:
        falta = [n for n, get, m in DIMENSIONS if len(get(p)) < m]
        print(f"  [{depth(p)}/10] {p['brand'][:16]:16} {p['model'][:34]:34}")
        print(f"          falta: {', '.join(falta)}")
    if len(flacos) > 18:
        print(f"  ... y {len(flacos)-18} mas (ver el worksheet)")

    # --- worksheet editable ---------------------------------------------
    cols = ["part", "brand", "nombre", "genero", "escuela", "dimensiones",
            "notas_actuales", "acordes_actuales", "tags_actuales", "FALTA"]
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("# FASE 1.3 — hoja de enriquecimiento. Rellenar la columna FALTA.\n")
        fh.write("# Generado por scripts/audit-metadata.py. Ordenado de mas flaco a mas completo.\n")
        fh.write("\t".join(cols) + "\n")
        for p in weak:
            falta = [n for n, get, m in DIMENSIONS if len(get(p)) < m]
            fh.write("\t".join([
                p["part"], p["brand"], p["model"], p["gender"],
                p.get("school", ""), f"{depth(p)}/10",
                ",".join(p["notes"]), ",".join(p["accords"]),
                ",".join(p["tags"]), ",".join(falta),
            ]) + "\n")
    print(f"\nhoja de enriquecimiento -> {os.path.relpath(OUT, ROOT)} "
          f"({len(weak)} filas, de mas flaco a mas completo)")


if __name__ == "__main__":
    main()
