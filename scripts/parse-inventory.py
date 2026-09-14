#!/usr/bin/env python3
"""
Convierte el PDF de inventario en data/venezuela-inventory.tsv.

El PDF viene de un Excel y la extraccion de texto deja tres rarezas que hay
que tratar en vez de tragarselas:
  - encabezados y pies de pagina mezclados entre registros
  - un registro cuyo part number no se extrajo (se reconoce por traer dos UPC)
  - registros sin la columna Qty

Uso: python3 scripts/parse-inventory.py assets/"inventario nuevo.pdf"
"""
import re, subprocess, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "venezuela-inventory.tsv")

# Part numbers que la extraccion del PDF pierde, recuperados por UPC contra
# el inventario anterior. Se dejan explicitos para que no desaparezca un
# producto en silencio.
UPC_RECOVERY = {
    "719346264716": "ZX_PE-ET-W-264716",   # Elizabeth Taylor Set White Diamonds
}

RUIDO = re.compile(r"^(Part number|UPC|Product Name|Brand|Qty|Column1|Total|"
                   r"Con inventario en Venezuela|\d{1,3})$")
PART = re.compile(r"^ZX_PE-[A-Z0-9\-]+$")
UPC = re.compile(r"^\d{12,14}$")


def main(pdf):
    txt = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "pdf-text.py"), pdf],
                         capture_output=True, text=True, check=True).stdout
    lines = [l.strip() for l in txt.splitlines() if l.strip()]

    # Se recorre en orden y se cierra un registro cuando aparece el siguiente
    # part number o un segundo UPC (senal del registro sin part number).
    recs, cur = [], None
    for l in lines:
        if PART.match(l):
            if cur: recs.append(cur)
            cur = {"part": l, "upc": None, "name": None, "brand": None, "qty": None}
            continue
        if cur is None:
            continue
        if UPC.match(l):
            if cur["upc"] is None:
                cur["upc"] = l
            else:                      # segundo UPC: empieza otro producto
                recs.append(cur)
                cur = {"part": None, "upc": l, "name": None, "brand": None, "qty": None}
            continue
        if l == "ZX-VZLA":
            continue
        if re.fullmatch(r"\d{1,2}", l) and cur["name"]:
            cur["qty"] = int(l)
            continue
        if RUIDO.match(l):
            continue
        if cur["name"] is None:
            cur["name"] = l
        elif cur["brand"] is None:
            cur["brand"] = l
    if cur: recs.append(cur)

    # recuperar por UPC los que perdieron el part number
    recuperados = []
    for r in recs:
        if not r["part"] and r["upc"] in UPC_RECOVERY:
            r["part"] = UPC_RECOVERY[r["upc"]]
            recuperados.append(r)

    completos = [r for r in recs if r["part"] and r["name"]]
    sin_part = [r for r in recs if not r["part"]]
    sin_qty = [r for r in completos if r["qty"] is None]
    for r in sin_qty:
        r["qty"] = 1               # el PDF los deja en blanco: se asume 1

    print(f"registros leidos ........... {len(recs)}")
    print(f"  completos ................ {len(completos)}")
    if recuperados:
        print(f"  recuperados por UPC ...... {len(recuperados)}")
        for r in recuperados:
            print(f"      {r['part']} · {r['name'][:44]}")
    print(f"  sin part number .......... {len(sin_part)}")
    for r in sin_part:
        print(f"      UPC {r['upc']} · {r['name']} · {r['brand']}")
    print(f"  sin cantidad (se asume 1) . {len(sin_qty)}")
    for r in sin_qty:
        print(f"      {r['part']} · {r['name']}")

    dups = {}
    for r in completos: dups[r["part"]] = dups.get(r["part"], 0) + 1
    rep = [k for k, v in dups.items() if v > 1]
    if rep: print(f"  DUPLICADOS: {rep}")

    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("# Inventario con existencia en Venezuela (bin ZX-VZLA).\n")
        fh.write(f"# Fuente: {os.path.basename(pdf)}\n")
        fh.write("# Generado por scripts/parse-inventory.py — no editar a mano.\n")
        fh.write("# Formato: ProductID <TAB> QtyAvailable\n")
        for r in sorted(completos, key=lambda x: x["part"]):
            fh.write(f"{r['part']}\t{r['qty']}\n")

    print()
    print(f"{os.path.relpath(OUT, ROOT)}: {len(completos)} SKUs, "
          f"{sum(r['qty'] for r in completos)} unidades")


if __name__ == "__main__":
    main(sys.argv[1])
