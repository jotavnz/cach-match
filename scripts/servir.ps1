# Servidor estatico para probar Cache Match en local.
#
# index.html usa modulos ES y fetch(), que estan bloqueados bajo file://, asi
# que la version de desarrollo necesita HTTP. Esto evita depender de Python o
# de Node solo para levantar un servidor.
#
# Uso:  powershell -File scripts\servir.ps1      (o el .bat de la raiz)

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

# Se prueban varios puertos porque http.sys (el driver del kernel que usa
# HttpListener) a veces se queda con una reserva huerfana cuando el proceso
# anterior murio sin cerrar. Esa reserva la tiene el PID 4 (System) y no se
# puede matar: lo unico que queda es usar otro puerto.
$port = $null
$listener = $null
foreach ($p in 8000, 8010, 8020, 8080, 8090) {
  foreach ($prefijo in "http://+:$p/", "http://localhost:$p/") {
    # "+" escucha en toda la red (hace falta administrador); localhost no.
    try {
      $l = New-Object System.Net.HttpListener
      $l.Prefixes.Add($prefijo)
      $l.Start()
      $listener = $l; $port = $p
      break
    } catch { }
  }
  if ($listener) { break }
}

if (-not $listener) {
  Write-Host "No se pudo abrir ningun puerto (8000, 8010, 8020, 8080, 8090)."
  exit 1
}

Write-Host ""
Write-Host "  Cache Match  -  $root"
Write-Host ""
Write-Host "  http://localhost:$port/?t=TU_NOMBRE"
Write-Host "  http://localhost:$port/?t=TU_NOMBRE&debug=1   (con contador de registros)"
Write-Host ""
Write-Host "  Ctrl+C para detenerlo."
Write-Host ""

$types = @{
  '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8';
  '.css'='text/css; charset=utf-8';   '.json'='application/json; charset=utf-8';
  '.csv'='text/csv; charset=utf-8';   '.tsv'='text/tab-separated-values; charset=utf-8';
  '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg';
  '.jpeg'='image/jpeg';   '.webp'='image/webp'; '.ico'='image/x-icon';
  '.pdf'='application/pdf'; '.md'='text/markdown; charset=utf-8'
}

while ($listener.IsListening) {
  $ctx  = $listener.GetContext()
  $path = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
  if ([string]::IsNullOrWhiteSpace($path)) { $path = 'index.html' }
  $file = Join-Path $root $path

  # Sin esto, una peticion con ../ leeria cualquier archivo del disco.
  $full = [System.IO.Path]::GetFullPath($file)
  $dentro = $full.StartsWith([System.IO.Path]::GetFullPath($root))

  if ($dentro -and (Test-Path $full -PathType Leaf)) {
    $ext = [System.IO.Path]::GetExtension($full).ToLower()
    $ctx.Response.ContentType = $(if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' })
    $bytes = [System.IO.File]::ReadAllBytes($full)
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } else {
    $ctx.Response.StatusCode = 404
    $msg = [System.Text.Encoding]::UTF8.GetBytes('404')
    $ctx.Response.OutputStream.Write($msg, 0, $msg.Length)
    Write-Host ("404  /{0}" -f $path)
  }
  $ctx.Response.Close()
}
