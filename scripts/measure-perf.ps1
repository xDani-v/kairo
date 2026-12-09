<#
  Mide el consumo real de Kairo ya compilado y lo compara con los objetivos.
  Uso:  npm run perf   (o)   scripts/measure-perf.ps1 -Exe ruta\kairo.exe
  Sale con código 1 si algún objetivo se incumple.

  Objetivos iniciales (con una pestaña de PowerShell inactiva); son valores de
  partida: se recalibran con las primeras mediciones reales.
#>
param(
  [string]$Exe = "src-tauri\target\release\kairo.exe",
  [int]$MaxStartupMs = 3000,   # hasta que aparece la ventana principal
  [int]$MaxMemoryMB = 350,     # working set de Kairo + WebView2 + shell (todo el árbol)
  [double]$MaxIdleCpuPct = 3.0 # CPU media durante 10 s en reposo (% de la máquina)
)
$ErrorActionPreference = "Stop"
if (-not (Test-Path $Exe)) { throw "No existe $Exe. Compila primero." }

function Get-Tree([int]$RootId) {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = [System.Collections.Generic.List[int]]::new(); $ids.Add($RootId)
  for ($i = 0; $i -lt $ids.Count; $i++) {
    foreach ($c in $all | Where-Object { $_.ParentProcessId -eq $ids[$i] }) { $ids.Add([int]$c.ProcessId) }
  }
  $ids
}
function Get-Procs($ids) { $ids | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue } | Where-Object { $_ } }

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath $Exe -PassThru
try {
  $startupMs = $null
  while ($sw.Elapsed.TotalSeconds -lt 30) {
    $p.Refresh()
    if ($p.HasExited) { throw "Kairo terminó antes de mostrar la ventana (código $($p.ExitCode))." }
    if ($p.MainWindowHandle -ne 0) { $startupMs = [int]$sw.Elapsed.TotalMilliseconds; break }
    Start-Sleep -Milliseconds 50
  }
  if ($null -eq $startupMs) { throw "La ventana principal no apareció en 30 s." }

  Start-Sleep -Seconds 8   # deja arrancar WebView2 y la primera terminal

  $ids = Get-Tree $p.Id
  $procs = Get-Procs $ids
  $memMB = [math]::Round((($procs | Measure-Object WorkingSet64 -Sum).Sum) / 1MB, 1)
  $privMB = [math]::Round((($procs | Measure-Object PrivateMemorySize64 -Sum).Sum) / 1MB, 1)

  $cpu0 = ($procs | Measure-Object { $_.TotalProcessorTime.TotalSeconds } -Sum).Sum
  Start-Sleep -Seconds 10
  $cpu1 = ((Get-Procs (Get-Tree $p.Id)) | Measure-Object { $_.TotalProcessorTime.TotalSeconds } -Sum).Sum
  $cpuPct = [math]::Round(($cpu1 - $cpu0) / 10 / [Environment]::ProcessorCount * 100, 2)

  $rows = @(
    [pscustomobject]@{ Metrica = "Inicio hasta ventana (ms)"; Medido = $startupMs; Objetivo = "<= $MaxStartupMs"; OK = ($startupMs -le $MaxStartupMs) }
    [pscustomobject]@{ Metrica = "Memoria working set (MB)"; Medido = $memMB; Objetivo = "<= $MaxMemoryMB"; OK = ($memMB -le $MaxMemoryMB) }
    [pscustomobject]@{ Metrica = "CPU en reposo (%)"; Medido = $cpuPct; Objetivo = "<= $MaxIdleCpuPct"; OK = ($cpuPct -le $MaxIdleCpuPct) }
  )
  $rows | Format-Table -AutoSize | Out-String | Write-Host
  Write-Host "Procesos medidos: $(@($procs).Count); memoria privada (informativa): $privMB MB"

  if ($env:GITHUB_STEP_SUMMARY) {
    $md = @("### Rendimiento de Kairo", "", "| Métrica | Medido | Objetivo | |", "|---|---|---|---|")
    foreach ($r in $rows) { $md += "| $($r.Metrica) | $($r.Medido) | $($r.Objetivo) | $(if ($r.OK) { '✅' } else { '❌' }) |" }
    $md += "", "Memoria privada (informativa): $privMB MB · procesos: $(@($procs).Count)"
    $md | Add-Content $env:GITHUB_STEP_SUMMARY
  }
  if ($rows | Where-Object { -not $_.OK }) { exit 1 }
}
finally {
  foreach ($id in (Get-Tree $p.Id | Sort-Object -Descending)) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
}
