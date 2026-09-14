#!/usr/bin/env python3
"""
Descarga las fotos de los perfumes que no estan en la tienda de Caché.

Nueve productos del inventario del match no estan publicados en Shopify, asi
que no tienen foto propia. Siete de ellos si tienen ficha en Fragrantica; se
descargan UNA vez a assets/img/ y se sirven desde ahi.

No se enlazan al CDN de Fragrantica a proposito: cargarle el ancho de banda a
un tercero funciona hasta el dia que lo bloquea, y ese dia la pagina se queda
sin imagenes de golpe. Descargadas, las controla Caché.

Uso: python3 scripts/fetch-manual-images.py
"""
import os, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LISTA = os.path.join(ROOT, "data", "manual-images.tsv")
DESTINO = os.path.join(ROOT, "assets", "img")
PLANTILLA = "https://fimgs.net/mdimg/perfume/375x500.{}.jpg"
AGENTE = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"


def filas():
    for line in open(LISTA, encoding="utf-8"):
        if line.startswith("#") or line.startswith("part\t") or not line.strip():
            continue
        yield line.rstrip("\n").split("\t")[:3]


def main():
    os.makedirs(DESTINO, exist_ok=True)
    for part, fid, nombre in filas():
        salida = os.path.join(DESTINO, f"{part}.jpg")
        if os.path.exists(salida):
            print(f"  ya estaba   {nombre}")
            continue
        req = urllib.request.Request(PLANTILLA.format(fid), headers={"User-Agent": AGENTE})
        with urllib.request.urlopen(req, timeout=30) as r:
            datos = r.read()
        if len(datos) < 2000:
            print(f"  SOSPECHOSA  {nombre}: solo {len(datos)} bytes, no se guarda")
            continue
        with open(salida, "wb") as fh:
            fh.write(datos)
        print(f"  {len(datos):>7} b  {nombre}")


if __name__ == "__main__":
    main()
