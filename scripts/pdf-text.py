#!/usr/bin/env python3
"""
Extractor minimo de texto de PDF, sin dependencias.

Existe porque la maquina no tiene poppler ni PyPDF, y el inventario llega en
PDF. Descomprime los streams con zlib y saca el texto de los operadores
Tj / TJ. Suficiente para un PDF generado desde Excel; no pretende ser un
parser completo.

Uso: python3 scripts/pdf-text.py <archivo.pdf>
"""
import re, sys, zlib

def streams(data):
    for m in re.finditer(rb"stream\r?\n", data):
        start = m.end()
        end = data.find(b"endstream", start)
        if end == -1:
            continue
        raw = data[start:end].rstrip(b"\r\n")
        try:
            yield zlib.decompress(raw)
        except zlib.error:
            yield raw          # sin comprimir

def unescape(s):
    return (s.replace(rb"\(", b"(").replace(rb"\)", b")")
             .replace(rb"\\", b"\\").replace(rb"\r", b"").replace(rb"\n", b""))

def text_of(chunk):
    out = []
    # TJ: arreglos de cadenas;  Tj: cadena suelta
    for m in re.finditer(rb"\[((?:[^\[\]\\]|\\.)*)\]\s*TJ|\(((?:[^()\\]|\\.)*)\)\s*Tj", chunk):
        if m.group(1) is not None:
            parts = re.findall(rb"\(((?:[^()\\]|\\.)*)\)", m.group(1))
            out.append(b"".join(unescape(p) for p in parts))
        else:
            out.append(unescape(m.group(2)))
    return out

def main():
    data = open(sys.argv[1], "rb").read()
    lines = []
    for chunk in streams(data):
        if b"TJ" not in chunk and b"Tj" not in chunk:
            continue
        # cada BT...ET suele ser una celda o una linea
        for block in re.split(rb"\bET\b", chunk):
            frags = text_of(block)
            if frags:
                lines.append(b" ".join(frags).decode("latin-1", "replace"))
    for l in lines:
        l = re.sub(r"\s+", " ", l).strip()
        if l:
            print(l)

if __name__ == "__main__":
    main()
