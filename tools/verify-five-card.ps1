param(
  [switch]$SkipSmoke
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node -ErrorAction Stop).Source

Write-Host '== Required files ==' -ForegroundColor Cyan
$required = @(
  'assets/fonts/LeagueGothic-Regular.ttf',
  'assets/fonts/LeagueSpartan-Bold.ttf',
  'assets/fonts/SmileySans-Oblique.woff2',
  'assets/ui/chair.svg',
  'assets/ui/dealer-buck.svg',
  'assets/ui/whiskey-tumbler.svg',
  'assets/ui/cigarette-pack.svg',
  'assets/ui/cigarette-ashtray.svg',
  'assets/ui/clay-chip.svg',
  'assets/ui/baize-green.jpg',
  'assets/ui/rosewood-edge.jpg'
)

foreach ($relative in $required) {
  $full = Join-Path $root $relative
  if (-not (Test-Path -LiteralPath $full)) {
    throw "Missing required file: $relative"
  }
  if ((Get-Item -LiteralPath $full).Length -le 0) {
    throw "Required file is empty: $relative"
  }
}
Write-Host "Required files passed: $($required.Count)" -ForegroundColor Green

Push-Location $root
try {
  Write-Host '== JavaScript syntax ==' -ForegroundColor Cyan
  & $node --check game/5-card-draw/js/engine.js
  if ($LASTEXITCODE -ne 0) { throw 'engine.js syntax check failed' }
  & $node --check game/5-card-draw/js/game.js
  if ($LASTEXITCODE -ne 0) { throw 'game.js syntax check failed' }
  & $node --check game/5-card-draw/smoke.js
  if ($LASTEXITCODE -ne 0) { throw 'smoke.js syntax check failed' }

  Write-Host '== Rules tests ==' -ForegroundColor Cyan
  Push-Location (Join-Path $root 'game/5-card-draw/js')
  & $node engine.test.js
  $ruleExit = $LASTEXITCODE
  Pop-Location
  if ($ruleExit -ne 0) { throw 'Rules tests failed' }

  if (-not $SkipSmoke) {
    Write-Host '== Player-flow smoke test ==' -ForegroundColor Cyan
    Push-Location (Join-Path $root 'game/5-card-draw')
    & $node smoke.js
    $smokeExit = $LASTEXITCODE
    Pop-Location
    if ($smokeExit -ne 0) { throw 'Player-flow smoke test failed' }
  } else {
    Write-Host 'Player-flow smoke test skipped' -ForegroundColor Yellow
  }
} finally {
  Pop-Location
}

Write-Host 'Five-Card Draw verification complete.' -ForegroundColor Green
