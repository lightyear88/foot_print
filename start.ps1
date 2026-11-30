<#
.SYNOPSIS
    TrailMark frontend + backend launcher. Compatible with Windows PowerShell 5.1.
.EXAMPLE
    .\start.ps1
    .\start.ps1 status
    .\start.ps1 stop
    .\start.ps1 restart
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet('start', 'stop', 'restart', 'status')]
    [string]$Action = 'start',
    [ValidateRange(15, 300)]
    [int]$TimeoutSeconds = 120
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
$FrontendDir = Join-Path $ProjectRoot 'frontend'
$BackendDir = Join-Path $ProjectRoot 'backend-java'
$RuntimeDir = Join-Path $ProjectRoot '.runtime'
$LogDir = Join-Path $ProjectRoot 'logs'
$StateFile = Join-Path $RuntimeDir 'services.json'
$BackendUrl = 'http://127.0.0.1:8000'
$FrontendUrl = 'http://127.0.0.1:5173'

function Read-State {
    if (Test-Path -LiteralPath $StateFile) {
        try {
            # PowerShell 5.1 emits a parsed JSON array as one pipeline object.
            # Enumerate explicitly so callers always receive individual records.
            $records = Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json
            foreach ($record in $records) { Write-Output $record }
            return
        }
        catch { throw "Invalid launcher state: $StateFile. Inspect it before removing it." }
    }
    return @()
}

function Save-State([object[]]$Services) {
    $json = ConvertTo-Json -InputObject @($Services) -Depth 5
    [IO.File]::WriteAllText($StateFile, $json, (New-Object Text.UTF8Encoding $false))
}

function Test-Service([string]$Name) {
    try {
        if ($Name -eq 'backend') {
            $result = Invoke-RestMethod -Uri "$BackendUrl/api/health" -TimeoutSec 2
            return $result.status -eq 'ok' -and $result.service -eq 'footprint-api'
        }
        $result = Invoke-WebRequest -UseBasicParsing -Uri "$FrontendUrl/login" -TimeoutSec 2
        return $result.StatusCode -eq 200 -and $result.Content -match '/@vite/client' -and $result.Content -match 'TrailMark'
    } catch { return $false }
}

function Get-Listener([int]$Port) {
    return Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
}

function Test-ManagedProcess($Service) {
    if (-not $Service.managed) { return $false }
    $running = Get-Process -Id $Service.pid -ErrorAction SilentlyContinue
    return $running -and $running.StartTime.ToUniversalTime().Ticks.ToString() -eq $Service.startedTicks
}

function Stop-ManagedService($Service) {
    # Validate identity before traversing descendants; never stop a reused PID.
    if (-not (Test-ManagedProcess $Service)) { return }
    $all = @(Get-CimInstance Win32_Process)
    $queue = New-Object 'System.Collections.Generic.Queue[int]'
    $queue.Enqueue([int]$Service.pid)
    $targets = New-Object 'System.Collections.Generic.List[object]'
    while ($queue.Count -gt 0) {
        $targetId = $queue.Dequeue()
        $running = Get-Process -Id $targetId -ErrorAction SilentlyContinue
        if ($running) { $targets.Add(@{ id = $targetId; ticks = $running.StartTime.ToUniversalTime().Ticks }) }
        foreach ($child in $all) {
            if ($child.ParentProcessId -eq $targetId) { $queue.Enqueue([int]$child.ProcessId) }
        }
    }
    for ($index = $targets.Count - 1; $index -ge 0; $index--) {
        $target = $targets[$index]
        $running = Get-Process -Id $target.id -ErrorAction SilentlyContinue
        if ($running -and $running.StartTime.ToUniversalTime().Ticks -eq $target.ticks) {
            Stop-Process -Id $target.id -Force -ErrorAction SilentlyContinue
        }
    }
    Write-Host "[stopped] $($Service.name)"
}

function Show-Status {
    $saved = @(Read-State)
    foreach ($name in @('backend', 'frontend')) {
        $url = if ($name -eq 'backend') { $BackendUrl } else { $FrontendUrl }
        $service = $saved | Where-Object name -EQ $name | Select-Object -First 1
        $health = if (Test-Service $name) { 'ready' } else { 'not ready' }
        $ownership = if ($service -and (Test-ManagedProcess $service)) { "managed PID $($service.pid)" } else { 'not managed by this launcher' }
        Write-Host "[$health] $name  $url  ($ownership)"
    }
    Write-Host "Logs: $LogDir"
}

function Start-ServiceProcess([string]$Name, [string]$File, [string[]]$Arguments, [string]$WorkingDir) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $stdout = Join-Path $LogDir "$Name-$stamp.log"
    $stderr = Join-Path $LogDir "$Name-$stamp.error.log"
    $running = Start-Process -FilePath $File -ArgumentList $Arguments -WorkingDirectory $WorkingDir -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    return [pscustomobject]@{
        name = $Name; managed = $true; pid = $running.Id
        startedTicks = $running.StartTime.ToUniversalTime().Ticks.ToString()
        stdout = $stdout; stderr = $stderr
    }
}

function Wait-Service($Service) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (-not (Test-ManagedProcess $Service)) { throw "$($Service.name) exited. Check $($Service.stdout) and $($Service.stderr)" }
        if (Test-Service $Service.name) { return }
        Start-Sleep -Milliseconds 500
    }
    throw "$($Service.name) did not become ready within ${TimeoutSeconds}s. Check $($Service.stdout) and $($Service.stderr)"
}

function Start-All {
    $saved = @(Read-State)
    $services = New-Object 'System.Collections.Generic.List[object]'
    $created = New-Object 'System.Collections.Generic.List[object]'
    try {
        foreach ($name in @('backend', 'frontend')) {
            $port = if ($name -eq 'backend') { 8000 } else { 5173 }
            $previous = $saved | Where-Object name -EQ $name | Select-Object -First 1
            if (Test-Service $name) {
                if ($previous -and (Test-ManagedProcess $previous)) { $services.Add($previous) }
                else { $services.Add([pscustomobject]@{ name = $name; managed = $false }) }
                Write-Host "[ready] $name already running on $port; reusing it."
                continue
            }
            if ($previous -and (Test-ManagedProcess $previous)) {
                Write-Host "[waiting] $name is already starting..."
                Wait-Service $previous
                $services.Add($previous)
                continue
            }
            $listener = Get-Listener $port
            if ($listener) { throw "Port $port is occupied by PID $($listener.OwningProcess). No unrelated process was stopped." }
            if ($name -eq 'backend') {
                if (-not (Get-Command java -ErrorAction SilentlyContinue)) { throw 'Java 21 is required.' }
                $maven = Get-Command mvn.cmd -ErrorAction SilentlyContinue
                if (-not $maven -and -not (Test-Path -LiteralPath 'E:\maven\apache-maven-3.9.11\bin\mvn.cmd')) { throw 'Maven is required; add mvn.cmd to PATH.' }
                $shell = (Get-Process -Id $PID).Path
                $script = (Join-Path $BackendDir 'run.ps1').Replace("'", "''")
                # EncodedCommand preserves spaces / Chinese paths without nested shell quoting.
                $command = "& '$script' dev; if (`$LASTEXITCODE) { exit `$LASTEXITCODE }"
                $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
                $service = Start-ServiceProcess $name $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded) $BackendDir
            } else {
                $node = Get-Command node.exe -ErrorAction SilentlyContinue
                if (-not $node) { throw 'Node.js 22+ is required.' }
                $vite = Join-Path $FrontendDir 'node_modules\vite\bin\vite.js'
                if (-not (Test-Path -LiteralPath $vite)) {
                    $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
                    Push-Location $FrontendDir
                    try { & $npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' } }
                    finally { Pop-Location }
                }
                $service = Start-ServiceProcess $name $node.Source @(('"{0}"' -f $vite), '--host', '127.0.0.1', '--port', '5173', '--strictPort') $FrontendDir
            }
            $created.Add($service)
            $services.Add($service)
            # Save immediately so interrupted launches can be inspected / stopped later.
            $pending = @($saved | Where-Object { $_.name -notin @($services | ForEach-Object name) })
            Save-State @($services.ToArray() + $pending)
            Write-Host "[starting] $name PID $($service.pid)"
            Wait-Service $service
            Write-Host "[ready] $name on $port"
        }
        Save-State $services.ToArray()
    } catch {
        foreach ($service in $created) { Stop-ManagedService $service }
        # Previously running services remain owned and stoppable after a failed launch.
        Save-State @($saved | Where-Object { -not $_.managed -or (Test-ManagedProcess $_) })
        throw
    }
    Write-Host ''
    Write-Host "Open:    $FrontendUrl" -ForegroundColor Green
    Write-Host "Backend: $BackendUrl"
    Write-Host "Logs:    $LogDir"
    Write-Host 'Services run in the background; closing this window will not stop them.'
    Write-Host 'Stop: .\start.ps1 stop    Status: .\start.ps1 status'
}

try {
    if ($Action -eq 'status') { Show-Status; exit 0 }
    New-Item -ItemType Directory -Path $RuntimeDir, $LogDir -Force | Out-Null
    # One launcher at a time prevents double-click races.
    $lockPath = Join-Path $RuntimeDir 'launcher.lock'
    try { $launcherLock = [IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None') }
    catch { throw 'Another launcher is running. Wait for it to finish, then try status.' }
    try {
        if ($Action -in @('stop', 'restart')) {
            foreach ($service in @(Read-State)) {
                if ($service.managed) { Stop-ManagedService $service }
                else { Write-Host "[kept] $($service.name) was started outside this launcher." }
            }
            Save-State @()
        }
        if ($Action -in @('start', 'restart')) { Start-All }
    } finally { $launcherLock.Dispose() }
} catch {
    Write-Host "[error] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
