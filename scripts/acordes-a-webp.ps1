# Convierte los masters de assets/acordes/*.png a assets/img/acordes/*.webp
#
# POR QUE ASI
#
# Los masters son PNG de 1254px y 2 MB cada uno: 69 MB que el navegador no
# tiene por que descargar. Hay que reducirlos y pasarlos a WebP.
#
# En este equipo no hay con que: ImageMagick no esta (el `convert` del PATH es
# el conversor de FAT a NTFS de Windows, ojo con eso), Node tampoco, y el
# System.Drawing de .NET sabe PNG y JPEG pero no WebP. JPEG no vale porque
# estas imagenes son circulos recortados con las esquinas transparentes.
#
# Lo que si hay es un navegador, y Chrome sabe codificar WebP con
# canvas.toBlob(). Asi que este script levanta un servidor minimo, sirve una
# pagina que hace la conversion, y recibe de vuelta los archivos ya hechos.
#
# Uso:  powershell -File scripts\acordes-a-webp.ps1
#       y abrir la URL que imprime. Al terminar se cierra solo.

$ErrorActionPreference = 'Stop'
$raiz    = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$masters = Join-Path $raiz 'assets\acordes'
$salida  = Join-Path $raiz 'assets\img\acordes'
$LADO    = 224      # se ven a 60-110px; 224 cubre pantallas al doble de densidad
$CALIDAD = 0.86

New-Item -ItemType Directory -Force -Path $salida | Out-Null

$fotos = Get-ChildItem $masters -Filter *.png | Sort-Object Name
if (-not $fotos) { Write-Host "No hay PNG en $masters"; exit 1 }

# "09-Aromatico.png" -> "aromatico"
function NombreAcorde($f) {
  ($f.BaseName -replace '^\d+-', '').ToLower()
}

$lista = ($fotos | ForEach-Object {
  '{{"src":"{0}","out":"{1}"}}' -f $_.Name, (NombreAcorde $_)
}) -join ','

$puerto = 8123
$lst = New-Object System.Net.HttpListener
$lst.Prefixes.Add("http://localhost:$puerto/")
$lst.Start()

Write-Host ""
Write-Host "  Convirtiendo $($fotos.Count) acordes a WebP de ${LADO}px"
Write-Host "  Abre:  http://localhost:$puerto/"
Write-Host ""

$html = @"
<!DOCTYPE html><html lang="es"><meta charset="utf-8">
<title>Acordes a WebP</title>
<style>body{font:14px system-ui;padding:2rem;background:#f2ede4;color:#1c1a18}
pre{white-space:pre-wrap;line-height:1.5}</style>
<h1>Acordes → WebP</h1><pre id="log">Empezando…</pre>
<script>
const LISTA = [$lista];
const LADO = $LADO, CALIDAD = $CALIDAD;
const log = document.getElementById('log');
const di = t => { log.textContent += '\n' + t; };

const cargar = src => new Promise((ok, mal) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => mal(new Error('no carga ' + src));
  im.src = '/src/' + encodeURIComponent(src);
});

(async () => {
  let total = 0;
  for (const it of LISTA) {
    try {
      const im = await cargar(it.src);
      const c = document.createElement('canvas');
      c.width = c.height = LADO;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, 0, 0, LADO, LADO);
      const blob = await new Promise(r => c.toBlob(r, 'image/webp', CALIDAD));
      if (!blob) { di('FALLO (sin webp) ' + it.out); continue; }
      await fetch('/out/' + it.out + '.webp', { method: 'POST', body: blob });
      total += blob.size;
      di(it.out.padEnd(14) + (blob.size / 1024).toFixed(1) + ' KB');
    } catch (e) { di('FALLO ' + it.out + ': ' + e.message); }
  }
  di('\nTotal: ' + (total / 1024).toFixed(0) + ' KB en ' + LISTA.length + ' archivos');
  await fetch('/fin', { method: 'POST' });
  di('Listo. Ya puedes cerrar.');
})();
</script></html>
"@

$fin = $false
while ($lst.IsListening -and -not $fin) {
  $ctx = $lst.GetContext()
  $ruta = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
  $res = $ctx.Response
  try {
    if ($ruta -eq '/') {
      $b = [System.Text.Encoding]::UTF8.GetBytes($html)
      $res.ContentType = 'text/html; charset=utf-8'
      $res.OutputStream.Write($b, 0, $b.Length)
    }
    elseif ($ruta -like '/src/*') {
      $f = Join-Path $masters (Split-Path $ruta -Leaf)
      if (Test-Path $f) {
        $b = [System.IO.File]::ReadAllBytes($f)
        $res.ContentType = 'image/png'
        $res.OutputStream.Write($b, 0, $b.Length)
      } else { $res.StatusCode = 404 }
    }
    elseif ($ruta -like '/out/*') {
      $nombre = Split-Path $ruta -Leaf
      $ms = New-Object System.IO.MemoryStream
      $ctx.Request.InputStream.CopyTo($ms)
      [System.IO.File]::WriteAllBytes((Join-Path $salida $nombre), $ms.ToArray())
      Write-Host ("  {0,-20} {1,7:N0} bytes" -f $nombre, $ms.Length)
      $res.StatusCode = 204
    }
    elseif ($ruta -eq '/fin') { $fin = $true; $res.StatusCode = 204 }
    else { $res.StatusCode = 404 }
  } catch { $res.StatusCode = 500 }
  $res.Close()
}

$lst.Stop()
Write-Host ""
Write-Host "  Hecho: $((Get-ChildItem $salida -Filter *.webp).Count) webp en assets\img\acordes"
