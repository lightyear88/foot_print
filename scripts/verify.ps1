<#
.SYNOPSIS
    履痕 TrailMark 一键验证：前端类型检查与构建 + 后端单元测试。

.DESCRIPTION
    pwsh -File scripts/verify.ps1              # 前端构建 + 后端测试
    pwsh -File scripts/verify.ps1 -WithUi      # 再加 18 组界面回归（需前端已在 5173）
    pwsh -File scripts/verify.ps1 -SkipFrontend

    注意：在 DSH 沙箱里执行会被拒绝（spawn EPERM），需要一次完全权限。

.NOTES
    本文件必须保存为 UTF-8 with BOM。
#>
param(
    [switch]$SkipFrontend,
    [switch]$SkipBackend,
    [switch]$WithUi
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$failures = [Collections.Generic.List[string]]::new()

function Step([string]$Name, [scriptblock]$Action) {
    Write-Host ''
    Write-Host "== $Name" -ForegroundColor Cyan
    $sw = [Diagnostics.Stopwatch]::StartNew()
    try {
        & $Action
        if ($LASTEXITCODE -ne 0 -and $null -ne $LASTEXITCODE) { throw "退出码 $LASTEXITCODE" }
        Write-Host ("   ok  {0:N1}s" -f $sw.Elapsed.TotalSeconds) -ForegroundColor Green
    }
    catch {
        Write-Host "   FAIL  $($_.Exception.Message)" -ForegroundColor Red
        $failures.Add($Name)
    }
}

# ---------- 后端环境 ----------
if (-not $env:JAVA_HOME) {
    if (Test-Path 'E:\jdk21') { $env:JAVA_HOME = 'E:\jdk21' }
    else { Write-Host '[warn] JAVA_HOME 未设置，后端测试可能失败' -ForegroundColor Yellow }
}
$mvn = 'E:\maven\apache-maven-3.9.11\bin\mvn.cmd'
if (-not (Test-Path $mvn)) { $mvn = (Get-Command mvn.cmd -ErrorAction SilentlyContinue).Source }
if (-not $mvn) { $failures.Add('找到 mvn'); Write-Host '[error] 找不到 mvn' -ForegroundColor Red }

if (-not $SkipBackend) {
    Step '后端单元测试' {
        Push-Location (Join-Path $RepoRoot 'backend-java')
        try { & $mvn -B -q test } finally { Pop-Location }
    }
}

if (-not $SkipFrontend) {
    Step '前端类型检查 + 构建' {
        Push-Location (Join-Path $RepoRoot 'frontend')
        try { & npm run build } finally { Pop-Location }
    }
}

if ($WithUi) {
    Step '界面回归（18 组）' {
        Push-Location (Join-Path $RepoRoot 'frontend')
        try { & npm run test:ui } finally { Pop-Location }
    }
}

Write-Host ''
if ($failures.Count -eq 0) {
    Write-Host '全部通过。' -ForegroundColor Green
    exit 0
}
else {
    Write-Host ('失败：' + ($failures -join '、')) -ForegroundColor Red
    exit 1
}
