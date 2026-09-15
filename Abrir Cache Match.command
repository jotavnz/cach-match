#!/bin/bash
# Lanzador de Cache Match para macOS. Equivalente del .bat de Windows.
#
# Doble click: pregunta quien prueba, levanta el servidor local y abre el
# test en el navegador con el nombre ya puesto en la URL.
#
# El servidor hace falta porque index.html usa modulos ES: bajo file:// los
# bloquea CORS.

cd "$(dirname "$0")" || exit 1

# Reusar a ciegas el 8000 servia la copia vieja que alguien hubiera dejado
# corriendo ahi. Antes de reusar un puerto se comprueba que lo que contesta
# sea ESTA carpeta; si no, se busca el siguiente libre.
MIO=$(shasum index.html | awk '{print $1}')
PUERTO=""
for P in 8000 8001 8002 8003 8004; do
  if ! lsof -nP -iTCP:"$P" -sTCP:LISTEN >/dev/null 2>&1; then
    PUERTO=$P; ARRANCAR=1; break
  fi
  SUYO=$(curl -s -m 2 "http://localhost:$P/" | shasum | awk '{print $1}')
  if [ "$SUYO" = "$MIO" ]; then
    PUERTO=$P; ARRANCAR=0; break
  fi
  printf '  El puerto %s lo ocupa otra cosa, sigo buscando.\n' "$P"
done

if [ -z "$PUERTO" ]; then
  printf '\n  No encontre puerto libre entre el 8000 y el 8004.\n'
  printf '  Cierra lo que tengas corriendo y volve a intentar.\n\n'
  read -r -p '  Enter para cerrar.' _
  exit 1
fi

printf '\n'
printf '  ============================================\n'
printf '    CACHE MATCH  -  prueba de oficina\n'
printf '  ============================================\n'
printf '\n'
printf '  Quien va a probar? (Enter para saltar): '
read -r NOMBRE

# El nombre viaja en la URL: hay que escaparlo o un espacio la parte.
T=$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$NOMBRE")
URL="http://localhost:$PUERTO/?t=$T"

if [ "$ARRANCAR" = "0" ]; then
  printf '\n  Ya estaba servida esta misma carpeta en el %s, la reuso.\n' "$PUERTO"
  printf '  Abriendo... ya puedes pasarle el teclado.\n\n'
  open "$URL"
  exit 0
fi

printf '\n  Abriendo... ya puedes pasarle el teclado.\n'

# Abrir el navegador recien cuando el servidor conteste, no a ciegas.
( for _ in $(seq 1 50); do
    curl -s -o /dev/null "http://localhost:$PUERTO/" && break
    sleep 0.2
  done
  open "$URL" ) &

exec python3 scripts/servir.py "$PUERTO"
