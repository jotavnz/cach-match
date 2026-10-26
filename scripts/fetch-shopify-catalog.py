#!/usr/bin/env python3
"""
Trae el catalogo COMPLETO de la tienda de Caché.

Hasta ahora el match solo conocia el inventario fisico de Venezuela (122
articulos). La tienda tiene bastantes mas, y esta es la lista de verdad de lo
que se vende: titulo, marca, precio, foto, si esta disponible y la URL de la
ficha.

La descripcion de casi todos los productos (1.488 de 1.844 en oct. 2026) trae
"Main accords / Top notes / Middle notes / Base notes" con los nombres de
Fragrantica. Se guardan aqui; build-catalog.py los usa SOLO cuando el
producto no tiene ficha revisada ni de Fragrantica. Medido contra Fragrantica
en los 1.276 que tienen las dos: el primer acorde coincide el 89% y las notas
se solapan un 88%, asi que salen de ahi.

Escribe data/shopify-catalog.tsv, que es lo que lee el build. Asi reconstruir
el catalogo no necesita red.

Uso: python3 scripts/fetch-shopify-catalog.py
"""
import html, json, os, re, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TIENDA = "https://cacheperfume.com"
SALIDA = os.path.join(ROOT, "data", "shopify-catalog.tsv")
ANCHO = 800

COLUMNAS = ["part", "sku", "handle", "vendor", "title", "type", "tags",
            "price", "compare", "available", "image",
            "accords", "top", "middle", "base"]

ROTULOS = (("accords", "main accords"), ("top", "top notes"),
           ("middle", "middle notes"), ("base", "base notes"))


def ficha_descripcion(body):
    """Acordes y notas de la descripcion, separados por |, en minuscula."""
    texto = re.sub(r"<sup.*?</sup>", "", body or "", flags=re.S)
    texto = html.unescape(re.sub(r"<[^>]+>", "\n", texto))
    ficha = {}
    for col, rotulo in ROTULOS:
        m = re.search(rotulo + r":\s*\n?\s*([^\n]+)", texto, re.I)
        partes = re.split(r"[;,]", m.group(1)) if m else []
        # "pink pepper." -> "pink pepper"; y en los sets que describen varios
        # perfumes a la vez ("yara: orchid") la lista no es de UNO: se descarta
        limpias = [x.strip().strip(".").strip().lower() for x in partes]
        ficha[col] = "" if any(":" in x for x in limpias) else \
            "|".join(x for x in limpias if x)
    return ficha


def descargar():
    productos, pagina = [], 1
    while True:
        url = f"{TIENDA}/products.json?limit=250&page={pagina}"
        req = urllib.request.Request(url, headers={"User-Agent": "cache-match"})
        with urllib.request.urlopen(req, timeout=60) as r:
            lote = json.load(r).get("products", [])
        if not lote:
            break
        productos += lote
        print(f"  pagina {pagina}: {len(lote)}")
        pagina += 1
    return productos


def nucleo(sku):
    """La parte estable del SKU. La tienda usa CP_…-UNI-1/SH y el inventario ZX_…"""
    m = re.search(r"(PE-[A-Z0-9]+-[A-Z]-\d+)", str(sku or ""))
    return m.group(1) if m else None


def redimensionar(url):
    if not url:
        return ""
    if "?" in url:
        base, _, cola = url.partition("?")
        v = [p for p in cola.split("&") if p.startswith("v=")]
        return f"{base}?{'&'.join(v + [f'width={ANCHO}'])}"
    return f"{url}?width={ANCHO}"


def limpio(t):
    return re.sub(r"[\t\r\n]+", " ", str(t or "")).strip()


def main():
    productos = descargar()
    filas, sin_sku = [], 0
    for p in productos:
        v = (p.get("variants") or [{}])[0]
        part = nucleo(v.get("sku"))
        if not part:
            # sin SKU estable no hay forma de cruzarlo con nada mas
            part = "H_" + p["handle"]
            sin_sku += 1
        imagen = (p.get("images") or [{}])[0].get("src", "")
        filas.append({
            "part":      part,
            "sku":       limpio(v.get("sku")),
            "handle":    p["handle"],
            "vendor":    limpio(p.get("vendor")),
            "title":     limpio(p.get("title")),
            "type":      limpio(p.get("product_type")),
            "tags":      ",".join(limpio(t) for t in p.get("tags") or []),
            "price":     v.get("price") or "",
            "compare":   v.get("compare_at_price") or "",
            "available": "1" if any(x.get("available") for x in p.get("variants") or []) else "0",
            "image":     redimensionar(imagen),
            **ficha_descripcion(p.get("body_html")),
        })

    filas.sort(key=lambda f: (f["vendor"].lower(), f["title"].lower()))
    with open(SALIDA, "w", encoding="utf-8") as fh:
        fh.write("# Catalogo completo de la tienda de Cache (products.json).\n")
        fh.write("# Generado por scripts/fetch-shopify-catalog.py -- no editar a mano.\n")
        fh.write("\t".join(COLUMNAS) + "\n")
        for f in filas:
            fh.write("\t".join(str(f[c]) for c in COLUMNAS) + "\n")

    disponibles = sum(f["available"] == "1" for f in filas)
    con_ficha = sum(1 for f in filas if f["accords"])
    print(f"{os.path.relpath(SALIDA, ROOT)}: {len(filas)} productos, "
          f"{disponibles} disponibles, {con_ficha} con notas en la descripcion")
    if sin_sku:
        print(f"  sin SKU reconocible ({sin_sku}): se identifican por handle")
    repetidos = len(filas) - len({f["part"] for f in filas})
    if repetidos:
        print(f"  AVISO: {repetidos} productos comparten SKU con otro")


if __name__ == "__main__":
    main()
