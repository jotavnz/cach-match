#!/usr/bin/env python3
"""
Trae las fotos de producto desde la tienda de Caché.

Las imagenes son de Caché y viven en su propio CDN de Shopify, asi que se
enlazan directamente: no dependemos de un tercero que pueda cortarnos el
acceso, y de paso Shopify sirve el tamaño que le pidamos con ?width=.

El cruce se hace por SKU y, si no hay, por titulo EXACTO. Nunca por
parecido: "Jovan Black Musk" y "Jovan Musk" son perfumes distintos, igual
que "Yara Tous" y "Yara Moi", y una foto equivocada es peor que ninguna.

Escribe data/shopify-images.tsv, que es lo que lee el build. Asi reconstruir
el catalogo no necesita red.

Uso: python3 scripts/fetch-shopify-images.py
"""
import json, os, re, unicodedata, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TIENDA = "https://cacheperfume.com"
SALIDA = os.path.join(ROOT, "data", "shopify-images.tsv")
CATALOGO = os.path.join(ROOT, "data", "catalog.json")
ANCHO = 800


def descargar():
    productos, pagina = [], 1
    while True:
        url = f"{TIENDA}/products.json?limit=250&page={pagina}"
        with urllib.request.urlopen(url, timeout=30) as r:
            lote = json.load(r).get("products", [])
        if not lote:
            break
        productos += lote
        print(f"  pagina {pagina}: {len(lote)}")
        pagina += 1
    return productos


def nucleo(sku):
    """La parte estable del SKU. La tienda usa CP_…-UNI-1/SH y el inventario ZX_…"""
    m = re.search(r"(PE-[A-Z]+-[A-Z]-\d+)", str(sku or ""))
    return m.group(1) if m else None


def norm(t):
    t = unicodedata.normalize("NFKD", str(t or "")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "", t.lower())


def redimensionar(url):
    if "?" in url:
        base, _, cola = url.partition("?")
        v = [p for p in cola.split("&") if p.startswith("v=")]
        return f"{base}?{'&'.join(v + [f'width={ANCHO}'])}"
    return f"{url}?width={ANCHO}"


def main():
    print("Descargando el catalogo de la tienda…")
    tienda = descargar()
    print(f"  {len(tienda)} productos")

    por_sku, por_titulo = {}, {}
    for p in tienda:
        imgs = p.get("images") or []
        if not imgs:
            continue
        # Junto a la foto se guarda el handle: es lo unico que hace falta
        # para armar la URL de la ficha del producto en la tienda.
        par = (redimensionar(imgs[0]["src"]), p.get("handle") or "")
        for v in p.get("variants", []):
            n = nucleo(v.get("sku"))
            if n:
                por_sku.setdefault(n, par)
        por_titulo.setdefault(norm(p.get("title")), par)

    catalogo = json.load(open(CATALOGO, encoding="utf-8"))["products"]
    filas, sin = [], []
    for p in catalogo:
        n = nucleo(p["part"])
        par = (por_sku.get(n) if n else None) or por_titulo.get(norm(p["model"]))
        if par:
            url, handle = par
            filas.append((p["part"], url, "sku" if n in por_sku else "titulo", handle))
        else:
            sin.append(p)

    with open(SALIDA, "w", encoding="utf-8") as fh:
        fh.write("# Fotos de producto de la tienda de Cache (cdn.shopify.com).\n")
        fh.write("# Generado por scripts/fetch-shopify-images.py\n")
        fh.write("part\timagen\tcruce\thandle\n")
        for part, url, via, handle in filas:
            fh.write(f"{part}\t{url}\t{via}\t{handle}\n")

    print(f"\n{SALIDA}")
    print(f"  con foto: {len(filas)} de {len(catalogo)}")
    print(f"  sin foto: {len(sin)}")
    for p in sin:
        print(f"    {p['part']:22} {p['model'][:52]}")


if __name__ == "__main__":
    main()
