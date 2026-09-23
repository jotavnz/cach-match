#!/usr/bin/env bash
#
# Despliega a produccion en Vercel sin CLI ni Node.
#
# El proyecto de Vercel NO esta conectado a GitHub (esa integracion pide plan
# de pago para este caso), asi que un push no despliega nada: hay que subir
# los archivos a mano. Esto lo hace en un comando.
#
# Son dos pasos porque asi funciona la API: primero cada archivo se sube a
# /v2/files identificado por su SHA1, y despues se crea el despliegue
# refiriendose a esos SHA. Se puede mandar todo inline en el JSON, pero eso
# revienta el limite de tamano en cuanto el catalogo crezca.
#
# Uso:
#   1. Crear un token en https://vercel.com/account/tokens
#   2. Guardarlo:  echo 'vcp_xxx' > .vercel-token     (esta en .gitignore)
#      o exportarlo:  export VERCEL_TOKEN='vcp_xxx'
#   3. bash scripts/deploy-vercel.sh
#
# Solo sube lo que el navegador usa en runtime. Los 31 MB de CSV, los bancos
# de prueba de scripts/ y el SQL no tienen por que ser publicos.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT="prj_wgWjEtwFEsydHuaqU7GfKwzWbxZ9"     # cach-match
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cd "$ROOT"

TOKEN="${VERCEL_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -f .vercel-token ]; then TOKEN="$(tr -d '\r\n' < .vercel-token)"; fi
if [ -z "$TOKEN" ]; then
  echo "Falta el token. Crealo en https://vercel.com/account/tokens y:"
  echo "  echo 'vcp_xxx' > .vercel-token"
  exit 1
fi

# Todo assets/ MENOS las fuentes de datos pesadas. Antes esto listaba carpetas
# una por una y se dejo fuera assets/fondo.jpg: la textura del fondo daba 404
# en produccion y nadie lo noto. Una lista de exclusiones falla en seguro —
# olvidar una exclusion sube peso de mas, olvidar una inclusion rompe la
# pagina en silencio.
# La lista va en un array y se recorre con read, no con `for f in $FILES`: en
# cuanto entro "assets/Logo Cache.svg" el espacio partia el nombre en dos y el
# despliegue moria a medias. Los nombres con espacio son normales en assets.
#
# assets/notas/ se poda con -prune: son los MASTERS, 254 fotos y 42 MB que el
# navegador no pide nunca —lo que sirve son las webp de assets/img/notas/, 5,4
# MB—. El .vercelignore ya lo decia, pero ese archivo solo vale cuando el
# despliegue lo arma Vercel; aqui la lista la hace este find y no lo lee. Se
# publicaron una vez por esto.
FILES=()
while IFS= read -r -d '' f; do FILES+=("$f"); done < <(
  find index.html admin.html vercel.json assets \
       data/catalog.json data/fragrantica.json \
       -path 'assets/notas' -prune -o -path 'assets/acordes' -prune -o \
       -type f ! -name '*.csv' ! -name '*.pdf' ! -name '*.md' \
              ! -name '.DS_Store' -print0 |
  sort -z
)

# `stat -c` es de GNU y en macOS es `stat -f`; `sha1sum` no viene de serie y
# el equivalente es `shasum`. El script moria en el PRIMER archivo con
# "stat: illegal option -- c", y con `set -e` eso es el despliegue entero.
# Se resuelve una vez aqui en vez de en cada vuelta del bucle.
if stat -c%s . >/dev/null 2>&1; then tam() { stat -c%s "$1"; }
else                                 tam() { stat -f%z "$1"; }; fi
if command -v sha1sum >/dev/null 2>&1; then sha1() { sha1sum "$1" | cut -d' ' -f1; }
else                                        sha1() { shasum -a 1 "$1" | cut -d' ' -f1; }; fi

# --------------------------------------------------------------------------
# Solo se sube lo que Vercel NO tenga ya.
#
# Antes se subian los 294 archivos en cada despliegue. Vercel cuenta cada
# subida contra un tope de 5.000 cada 24 h en el plan gratis, asi que a los
# diecisiete despliegues el siguiente moria a media subida con "rate_limited"
# y a esperar un dia. Paso el 23/09/2026.
#
# Los archivos se guardan por su SHA y se reutilizan entre despliegues, asi
# que casi siempre estan todos menos los dos o tres que cambiaron. El camino
# bueno es al reves de como estaba: primero se pide el despliegue con la lista
# de hashes, y si falta alguno Vercel responde cuales; solo esos se suben.
#
# Si la respuesta no trae la lista en la forma esperada, se sube todo como
# antes: una suposicion mia equivocada tiene que degradar a lo que ya
# funcionaba, no dejar sin desplegar.
# --------------------------------------------------------------------------

echo "== preparando =="
JSON=""
SHAS=()
RUTAS=()
for f in "${FILES[@]}"; do
  sha=$(sha1 "$f")
  size=$(tam "$f")
  SHAS+=("$sha")
  RUTAS+=("$f")
  JSON="$JSON{\"file\":\"$f\",\"sha\":\"$sha\",\"size\":$size},"
done
echo "  ${#FILES[@]} archivos"

escribir_peticion() {
  cat > "$TMP/dep.json" <<EOF
{
  "name": "cach-match",
  "project": "$PROJECT",
  "target": "production",
  "projectSettings": { "framework": null },
  "files": [${JSON%,}]
}
EOF
}

pedir_despliegue() {
  curl -s -X POST "https://api.vercel.com/v13/deployments?forceNew=1" \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    --data-binary "@$TMP/dep.json" > "$TMP/dep.out"
}

subir_uno() {
  local f="$1" sha="$2"
  local code
  code=$(curl -s -o "$TMP/up" -w "%{http_code}" -X POST \
    "https://api.vercel.com/v2/files" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/octet-stream" \
    -H "x-vercel-digest: $sha" \
    --data-binary "@$f")
  printf "  %-42s %s\n" "$f" "$code"
  case "$code" in
    200|201) return 0;;
    *) echo "  FALLO: $(cat "$TMP/up")"; return 1;;
  esac
}

subir_todos() {
  echo "== subiendo todo =="
  local i
  for i in "${!RUTAS[@]}"; do
    subir_uno "${RUTAS[$i]}" "${SHAS[$i]}" || exit 1
  done
}

echo ""
echo "== desplegando =="
escribir_peticion
pedir_despliegue

if grep -q '"missing_files"' "$TMP/dep.out"; then
  # Vercel devuelve los SHA que le faltan; se suben solo esos y se reintenta.
  FALTAN=$(grep -o '"missing"[^]]*]' "$TMP/dep.out" | grep -oE '[0-9a-f]{40}')
  if [ -z "$FALTAN" ]; then
    echo "  faltan archivos pero no dice cuales: se suben todos"
    subir_todos
  else
    echo "  faltan $(echo "$FALTAN" | wc -l) de ${#FILES[@]}; se suben solo esos"
    for sha in $FALTAN; do
      for i in "${!SHAS[@]}"; do
        if [ "${SHAS[$i]}" = "$sha" ]; then
          subir_uno "${RUTAS[$i]}" "$sha" || exit 1
          break
        fi
      done
    done
  fi
  pedir_despliegue
fi
if grep -q '"error"' "$TMP/dep.out"; then
  echo "FALLO:"; grep -o '"error":{[^}]*}' "$TMP/dep.out"; exit 1
fi

DPL=$(grep -o '"id":"dpl_[^"]*"' "$TMP/dep.out" | head -1 | cut -d'"' -f4)
echo "  despliegue: $DPL"

# Esperar a que quede listo: si no, se anuncia como hecho algo que todavia
# puede fallar.
for i in $(seq 1 30); do
  st=$(curl -s "https://api.vercel.com/v13/deployments/$DPL" \
        -H "Authorization: Bearer $TOKEN" |
       grep -o '"readyState":"[^"]*"' | head -1 | cut -d'"' -f4)
  case "$st" in
    READY)  echo "  estado: READY"; echo ""; echo "  https://cach-match.vercel.app/"; exit 0;;
    ERROR|CANCELED) echo "  estado: $st"; exit 1;;
  esac
  sleep 4
done
echo "  sigue en $st tras 2 min: revisar en vercel.com"
