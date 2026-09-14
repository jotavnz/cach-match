#!/usr/bin/env python3
"""
Registra un perfume verificado en data/fragrantica-data.tsv.

Uso: python3 scripts/add-frag.py "<busqueda>" "<notas>" "<acordes>" <estela> "<fuente>"

La busqueda se casa contra data/fragrantica-worklist.tsv para resolver el
part number, asi no hay que copiarlo a mano ni equivocarse.
"""
import sys, os, difflib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, "data", "fragrantica-worklist.tsv")
DATA = os.path.join(ROOT, "data", "fragrantica-data.tsv")
ESTELAS = {"soft", "medium", "strong", "intense"}


def worklist():
    out = {}
    for line in open(WORK, encoding="utf-8"):
        if line.startswith("#") or line.startswith("part"):
            continue
        part, marca, consulta, genero = line.rstrip("\n").split("\t")
        out[consulta] = part
    return out


def hechos():
    if not os.path.exists(DATA):
        return set()
    return {l.split("\t")[0] for l in open(DATA, encoding="utf-8")
            if not l.startswith("#") and l.strip()}


def main():
    consulta, notas, acordes, estela, fuente = sys.argv[1:6]
    if estela not in ESTELAS:
        raise SystemExit(f"estela invalida: {estela} (usa {'/'.join(sorted(ESTELAS))})")
    wl = worklist()
    if consulta in wl:
        part = wl[consulta]
    else:
        cerca = difflib.get_close_matches(consulta, wl.keys(), n=3, cutoff=0.6)
        if len(cerca) != 1:
            raise SystemExit(f"'{consulta}' no resuelve a un solo perfume. Candidatos: {cerca}")
        part = wl[cerca[0]]
        print(f"  (casado con '{cerca[0]}')")
    if part in hechos():
        print(f"  ya registrado: {part}")
        return
    with open(DATA, "a", encoding="utf-8") as fh:
        fh.write(f"{part}\t{notas}\t{acordes}\t{estela}\t{fuente}\n")
    print(f"  + {part}  {consulta}  → {estela}")


if __name__ == "__main__":
    main()
