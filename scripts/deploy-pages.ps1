param(
  [string]$Repo = "wescleyas/pdf-scanner"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"

Push-Location $root
try {
  npm.cmd run build:pages
  if (-not (Test-Path (Join-Path $dist "index.html"))) { throw "Build não gerou dist/index.html" }
  if (-not (Test-Path (Join-Path $dist "404.html"))) { throw "Build não gerou dist/404.html (base do GitHub Pages)" }

  if (-not (Test-Path (Join-Path $dist ".git"))) {
    git -C $dist init -b gh-pages | Out-Null
  }
  git -C $dist add -A
  $stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
  git -C $dist -c user.name="PDF&Scanner" -c user.email="deploy@pdfscanner.local" commit -q -m "Deploy $stamp" --allow-empty
  git -C $dist push --force "https://github.com/$Repo.git" gh-pages
  Write-Host "Publicado em https://wescleyas.github.io/pdf-scanner/"
}
finally {
  Pop-Location
}
