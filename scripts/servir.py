"""
Servidor estatico para probar Cache Match en local (macOS/Linux).

Gemelo de servir.ps1: aquel existe para no depender de Python en Windows,
este para no depender de PowerShell fuera de Windows.

index.html usa modulos ES y fetch(), bloqueados bajo file://, asi que la
version de desarrollo necesita HTTP.

Manda no-store en todas las respuestas. Sin eso el navegador reutiliza el
JS y el CSS que cacheo de cualquier otra cosa que haya corrido antes en
este mismo puerto, y acabas probando una version vieja sin enterarte: el
test parece no cambiar por mas que edites, y la telemetria queda mezclando
dos versiones distintas.

Uso:  python3 scripts/servir.py [puerto]
"""
import http.server
import os
import sys

PUERTO = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=RAIZ, **kw)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def log_message(self, formato, *args):
        # Solo los fallos: con el log completo la ventana se llena de 200 y
        # no se ve el 404 que importa.
        if args and str(args[1]).startswith(('4', '5')):
            sys.stderr.write("  %s  %s\n" % (args[1], args[0]))


if __name__ == '__main__':
    print()
    print("  Cache Match  -  %s" % RAIZ)
    print()
    print("  http://localhost:%d/?t=TU_NOMBRE" % PUERTO)
    print("  http://localhost:%d/?t=TU_NOMBRE&debug=1   (con contador de registros)" % PUERTO)
    print()
    print("  Ctrl+C para detenerlo.")
    print()
    http.server.ThreadingHTTPServer(('127.0.0.1', PUERTO), Handler).serve_forever()
