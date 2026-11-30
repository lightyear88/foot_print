<#
.SYNOPSIS
    履痕 TrailMark 发布脚本：把更新日志落成版本、同步三处版本号、可选提交并打 tag。

.DESCRIPTION
    两种用法：

    1) 常规：把 CHANGELOG.md 里 [Unreleased] 的内容落成新版本
         pwsh -File scripts/release.ps1 -Version 0.3.0 -Tag
       [Unreleased] 下的「### 计划」会留在原地，其余分类移入新版本小节。

    2) 补登记：CHANGELOG.md 里已经手写了 ## [0.3.0] 小节，只缺版本号同步与 tag
         pwsh -File scripts/release.ps1 -Version 0.3.0 -Tag

    只写文件、不提交时去掉 -Tag；先看会改什么用 -DryRun。

.NOTES
    本文件必须保存为 UTF-8 with BOM（PowerShell 5.1 按 GBK 解码无 BOM 文件会中文乱码）。
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$Version,

    [string]$Date = (Get-Date -Format 'yyyy-MM-dd'),

    [switch]$Tag,

    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

$RepoRoot   = Split-Path -Parent $PSScriptRoot
$ChangeLog  = Join-Path $RepoRoot 'CHANGELOG.md'
$VersionFile = Join-Path $RepoRoot 'VERSION'
$PackageJson = Join-Path $RepoRoot 'frontend\package.json'
$PomXml      = Join-Path $RepoRoot 'backend-java\pom.xml'

function Write-Utf8NoBom([string]$Path, [string]$Text) {
    [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding $false))
}

function Read-Utf8([string]$Path) {
    return [IO.File]::ReadAllText($Path, [Text.Encoding]::UTF8)
}

# ---------- 参数校验 ----------
if ($Version -notmatch '^\d+\.\d+\.\d+$') {
    throw "版本号必须形如 1.2.3，收到：$Version"
}
if ($Date -notmatch '^\d{4}-\d{2}-\d{2}$') {
    throw "日期必须形如 2026-11-30，收到：$Date"
}
foreach ($f in @($ChangeLog, $VersionFile, $PackageJson, $PomXml)) {
    if (-not (Test-Path -LiteralPath $f)) { throw "缺少文件：$f" }
}

# ---------- 解析 CHANGELOG ----------
$text  = Read-Utf8 $ChangeLog
$lines = [Collections.Generic.List[string]]($text -split "`r?`n")

$unreleasedIndex = -1
$nextSectionIndex = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^## \[Unreleased\]') { $unreleasedIndex = $i; break }
}
if ($unreleasedIndex -lt 0) { throw 'CHANGELOG.md 里找不到 "## [Unreleased]"' }
for ($i = $unreleasedIndex + 1; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^## \[') { $nextSectionIndex = $i; break }
}
if ($nextSectionIndex -lt 0) { $nextSectionIndex = $lines.Count }

$body = @($lines[($unreleasedIndex + 1)..($nextSectionIndex - 1)])

# 按 ### 小节切分
$sections = [Collections.Generic.List[object]]::new()
$current = $null
foreach ($line in $body) {
    if ($line -match '^###\s+(.+?)\s*$') {
        $current = [pscustomobject]@{ Title = $Matches[1]; Lines = [Collections.Generic.List[string]]::new() }
        $sections.Add($current)
    } elseif ($current) {
        $current.Lines.Add($line)
    }
}

$planSections = @($sections | Where-Object { $_.Title -eq '计划' })
$releaseSections = @($sections | Where-Object { $_.Title -ne '计划' -and (@($_.Lines | Where-Object { $_ -match '^\s*-\s+\S' }).Count -gt 0) })

$existingVersionPattern = '^## \[' + [regex]::Escape($Version) + '\](.*)$'
$existingVersionIndex = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match $existingVersionPattern) { $existingVersionIndex = $i; break }
}

$mode = $null
if ($releaseSections.Count -gt 0) {
    $mode = 'move-unreleased'
} elseif ($existingVersionIndex -ge 0) {
    $mode = 'mark-existing'
} else {
    throw "没有可发布的内容：[Unreleased] 下只有「计划」，CHANGELOG.md 里也没有 ## [$Version] 小节。请先写更新日志。"
}

# ---------- 生成新的 CHANGELOG ----------
if ($mode -eq 'move-unreleased') {
    $planBlock = [Collections.Generic.List[string]]::new()
    foreach ($section in $planSections) {
        $planBlock.Add('### ' + $section.Title)
        foreach ($l in $section.Lines) { $planBlock.Add($l) }
    }
    # 去掉计划块结尾多余空行
    while ($planBlock.Count -gt 0 -and [string]::IsNullOrWhiteSpace($planBlock[$planBlock.Count - 1])) {
        $planBlock.RemoveAt($planBlock.Count - 1)
    }

    $newSection = [Collections.Generic.List[string]]::new()
    $newSection.Add("## [$Version] - $Date")
    foreach ($section in $releaseSections) {
        $newSection.Add('')
        $newSection.Add('### ' + $section.Title)
        $sectionLines = [Collections.Generic.List[string]]($section.Lines)
        while ($sectionLines.Count -gt 0 -and [string]::IsNullOrWhiteSpace($sectionLines[0])) { $sectionLines.RemoveAt(0) }
        while ($sectionLines.Count -gt 0 -and [string]::IsNullOrWhiteSpace($sectionLines[$sectionLines.Count - 1])) { $sectionLines.RemoveAt($sectionLines.Count - 1) }
        foreach ($l in $sectionLines) { $newSection.Add($l) }
    }

    $head = @($lines[0..$unreleasedIndex]) + @('')
    if ($planBlock.Count -gt 0) { $head += $planBlock; $head += '' }
    $tail = @($lines[$nextSectionIndex..($lines.Count - 1)])
    $lines = [Collections.Generic.List[string]]((@($head) + @($newSection) + @('') + @($tail)))
}
elseif ($mode -eq 'mark-existing') {
    $heading = $lines[$existingVersionIndex]
    if ($heading -match '^## \[[^\]]+\]\s*-\s*待定\s*$' -or $heading -match '^## \[[^\]]+\]\s*$') {
        $lines[$existingVersionIndex] = "## [$Version] - $Date"
    }
    # 已有版本小节但要补日期：上面已处理；否则保持原样
}

$newText = ($lines -join "`n") -replace "`n{3,}", "`n`n"
if (-not $newText.EndsWith("`n")) { $newText += "`n" }

# ---------- 同步版本号 ----------
$packageText = Read-Utf8 $PackageJson
$packageNew = ([regex]'"version":\s*"[^"]+"').Replace($packageText, ('"version": "' + $Version + '"'), 1)
if ($packageNew -eq $packageText -and $packageText -notmatch ('"version":\s*"' + [regex]::Escape($Version) + '"')) {
    throw 'frontend/package.json 里没找到可替换的 version 字段'
}

$pomText = Read-Utf8 $PomXml
$pomPattern = '(<artifactId>footprint-backend</artifactId>\s*<version>)[^<]+(</version>)'
$pomNew = ([regex]$pomPattern).Replace($pomText, ('${1}' + $Version + '${2}'), 1)
if ($pomNew -eq $pomText -and $pomText -notmatch ('<artifactId>footprint-backend</artifactId>\s*<version>' + [regex]::Escape($Version) + '</version>')) {
    throw 'backend-java/pom.xml 里没找到 footprint-backend 的 version 字段'
}

# ---------- 输出计划 ----------
Write-Host ''
Write-Host "版本：$Version    日期：$Date    模式：$mode" -ForegroundColor Cyan
Write-Host "CHANGELOG：$(if ($mode -eq 'move-unreleased') { '把 [Unreleased] 落成新版本' } else { '版本小节已存在，只补日期/同步版本号' })"
Write-Host "VERSION            -> $Version"
Write-Host "frontend/package.json -> $Version"
Write-Host "backend-java/pom.xml  -> $Version"
Write-Host ''

if ($DryRun) {
    Write-Host '[dry-run] 未写入任何文件。' -ForegroundColor Yellow
    return
}

# ---------- 写入 ----------
Write-Utf8NoBom $ChangeLog $newText
Write-Utf8NoBom $VersionFile ($Version + "`n")
Write-Utf8NoBom $PackageJson $packageNew
Write-Utf8NoBom $PomXml $pomNew

Write-Host '[ok] 已写入 CHANGELOG.md / VERSION / package.json / pom.xml' -ForegroundColor Green

if (-not $Tag) {
    Write-Host ''
    Write-Host '下一步（需要提交并打 tag 时）：' -ForegroundColor Gray
    Write-Host "  git add -A; git commit -m `"chore(release): v$Version`"; git tag `"v$Version`"" -ForegroundColor White
    return
}

# ---------- 提交并打 tag ----------
Push-Location $RepoRoot
try {
    & git add -A
    if ($LASTEXITCODE -ne 0) { throw 'git add 失败' }
    & git commit -m "chore(release): v$Version"
    if ($LASTEXITCODE -ne 0) { throw 'git commit 失败（工作区可能没有变更）' }
    & git tag -a "v$Version" -m "履痕 TrailMark v$Version"
    if ($LASTEXITCODE -ne 0) { throw "git tag v$Version 失败（tag 可能已存在）" }
    Write-Host "[ok] 已提交并打 tag v$Version" -ForegroundColor Green
    Write-Host '推送：git push origin main --follow-tags' -ForegroundColor Gray
}
finally {
    Pop-Location
}
