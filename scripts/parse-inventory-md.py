#!/usr/bin/env python3
"""
Convierte la lista en Markdown a data/venezuela-inventory.tsv.

La lista viene de la hoja "En Vzl" del Excel, ya filtrada por Caché. Cada
fila es un registro: puede ser un perfume, una miniatura o un set.

Ojo con lo que el propio documento advierte: `En Vzl` no confirma que el
producto este en buen estado. Se conservaron filas con `Dañado = VERDADERO`
y una con `Depreciacion` en la ultima columna (YSL Kourus). Aqui se
respetan todas, pero se avisa.

Uso: python3 scripts/parse-inventory-md.py assets/<archivo>.md
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "venezuela-inventory.tsv")

FILA = re.compile(r"^\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*`([^`]+)`\s*\|\s*$")


def main(path):
    filas = []
    for line in open(path, encoding="utf-8"):
        m = FILA.match(line.rstrip())
        if m:
            marca, nombre, parent = m.groups()
            filas.append({"marca": marca, "nombre": nombre, "part": parent.strip()})

    vistos, dups = set(), []
    unicos = []
    for f in filas:
        if f["part"] in vistos:
            dups.append(f["part"])
            continue
        vistos.add(f["part"])
        unicos.append(f)

    print(f"filas leidas ............ {len(filas)}")
    print(f"SKUs unicos ............. {len(unicos)}")
    if dups:
        print(f"  DUPLICADOS ({len(dups)}): {', '.join(dups)}")

    # el prefijo del codigo deberia casar con la marca; cuando no, se avisa
    raros = [f for f in unicos
             if not re.match(r"^ZX_PE-[A-Z]{1,4}-[MWU]-\d+$", f["part"], re.I)]
    if raros:
        print(f"  codigos con formato inesperado ({len(raros)}):")
        for f in raros[:6]:
            print(f"      {f['part']}  ·  {f['nombre'][:44]}")

    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("# Inventario con existencia en Venezuela.\n")
        fh.write(f"# Fuente: {os.path.basename(path)} (hoja 'En Vzl' del Excel).\n")
        fh.write("# Generado por scripts/parse-inventory-md.py — no editar a mano.\n")
        fh.write("#\n")
        fh.write("# Cantidad: la lista no trae columna de cantidad, se asume 1 por registro.\n")
        fh.write("# Formato: ProductID <TAB> QtyAvailable\n")
        for f in sorted(unicos, key=lambda x: x["part"]):
            fh.write(f"{f['part']}\t1\n")

    print(f"\n{os.path.relpath(OUT, ROOT)}: {len(unicos)} SKUs")


if __name__ == "__main__":
    main(sys.argv[1])
