param([switch]$ForceGroq)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if ($ForceGroq) { & npm.cmd run linkedin:full -- --force-groq }
    else { & npm.cmd run linkedin:full }
    if ($LASTEXITCODE -ne 0) { throw "JobHunter termino con codigo $LASTEXITCODE. Revisa data/last-cycle.json y la consola." }
} finally { Pop-Location }
