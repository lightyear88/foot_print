<#
.SYNOPSIS
    履痕 TrailMark —— Java 后端启动脚本

.DESCRIPTION
    init   建库 + 建表 + 导入 Python 版存量数据（首次运行执行一次）
    dev    开发模式，前台运行，后端 http://localhost:8000
    prod   打包成 jar 后运行（需先构建 frontend/dist 才能单端口托管前端）
    build  只打包，不运行

.EXAMPLE
    .\run.ps1 init -DbPassword "你的MySQL密码"
    .\run.ps1 dev
    .\run.ps1 prod

.NOTES
    数据库密码按以下优先级取值：
      1. -DbPassword 参数
      2. 环境变量 $env:DB_PASSWORD
      3. src/main/resources/application-local.yml 中的 password
    init 模式会把密码写入 application-local.yml（该文件已在 .gitignore 中）。

    本文件必须保存为 UTF-8 with BOM。
    PowerShell 5.1 读取无 BOM 的 UTF-8 文件时按系统 ANSI（GBK）解码，中文会全部乱码。
#>
param(
    [ValidateSet('init', 'dev', 'prod', 'build')]
    [string]$Mode = 'dev',

    [string]$DbUser = 'root',

    [string]$DbPassword,

    [string]$DbName = 'footprint'
)

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ScriptDir

$LocalConfig = Join-Path $ScriptDir 'src\main\resources\application-local.yml'
$SqlDir = Join-Path $ScriptDir 'sql'

# ---------- 定位 mvn ----------
function Get-MavenExe {
    $candidates = @('E:\maven\apache-maven-3.9.11\bin\mvn.cmd')
    foreach ($c in $candidates) {
        if (Test-Path $c) { return $c }
    }
    $cmd = Get-Command mvn -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw '找不到 mvn，请安装 Maven 或把它加入 PATH'
}

# ---------- 定位 mysql 命令行客户端 ----------
function Get-MysqlExe {
    $cmd = Get-Command mysql -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $candidates = @(
        'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe',
        'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe',
        'C:\Program Files\MySQL\MySQL Server 5.7\bin\mysql.exe',
        'C:\xampp\mysql\bin\mysql.exe'
    )
    foreach ($c in $candidates) {
        if (Test-Path $c) { return $c }
    }
    return $null
}

# ---------- 把 SQL 文件按字节喂给 mysql ----------
function Invoke-SqlFile {
    param(
        [Parameter(Mandatory)] [string]$MysqlExe,
        [Parameter(Mandatory)] [string]$SqlPath,
        [Parameter(Mandatory)] [string]$User,
        [Parameter(Mandatory)] [string]$Password,
        [string]$Database
    )

    if (-not (Test-Path $SqlPath)) { throw "找不到 SQL 脚本：$SqlPath" }

    $sqlArgs = @('-u', $User, '--default-character-set=utf8mb4')
    if ($Database) { $sqlArgs += $Database }

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $MysqlExe
    $psi.Arguments = ($sqlArgs -join ' ')
    $psi.UseShellExecute = $false
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true

    # 密码通过进程环境变量传递，而不是 -p 参数：既避开命令行密码的安全警告，
    # 也避免密码里的特殊字符被命令行解析。
    # 注意不能用 $psi.EnvironmentVariables —— PowerShell 5.1 下该属性取到 $null，
    # 对它做索引赋值会抛"无法对 Null 数组进行索引"。改为设置当前进程的
    # $env:MYSQL_PWD，子进程会自然继承。
    $previousPwd = $env:MYSQL_PWD
    $env:MYSQL_PWD = $Password
    try {
        $proc = [System.Diagnostics.Process]::Start($psi)
    } finally {
        $env:MYSQL_PWD = $previousPwd
    }

    # 先把异步读取挂上，否则子进程输出缓冲写满会一直阻塞
    $stdoutTask = $proc.StandardOutput.ReadToEndAsync()
    $stderrTask = $proc.StandardError.ReadToEndAsync()

    # 按原始字节写入标准输入。
    # 不能用 PowerShell 管道（PS 5.1 管道给原生命令时按 $OutputEncoding 转码，
    # 默认 ASCII，SQL 里的中文会变成问号）；
    # 也不能用 cmd 重定向（密码会被 cmd 再解析一遍）。
    $bytes = [System.IO.File]::ReadAllBytes($SqlPath)
    $proc.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
    $proc.StandardInput.BaseStream.Flush()
    $proc.StandardInput.Close()

    $proc.WaitForExit()
    $stdout = $stdoutTask.Result
    $stderr = $stderrTask.Result

    if ($stdout) {
        foreach ($line in ($stdout -split "`r?`n" | Where-Object { $_ })) {
            Write-Host "      $line" -ForegroundColor DarkGray
        }
    }
    if ($stderr) {
        $realErrors = $stderr -split "`r?`n" | Where-Object { $_ -and $_ -notmatch 'Using a password' }
        foreach ($line in $realErrors) { Write-Host "      $line" -ForegroundColor Red }
    }
    if ($proc.ExitCode -ne 0) {
        throw "SQL 执行失败（退出码 $($proc.ExitCode)）：$SqlPath"
    }
}

# ---------- 解析数据库密码 ----------
function Resolve-DbPassword {
    if ($DbPassword) { return $DbPassword }
    if ($env:DB_PASSWORD) { return $env:DB_PASSWORD }
    if (Test-Path $LocalConfig) {
        $hit = Select-String -Path $LocalConfig -Pattern '^\s*password:\s*(.+?)\s*$' | Select-Object -First 1
        if ($hit) {
            $value = $hit.Matches[0].Groups[1].Value.Trim().Trim('"').Trim("'")
            if ($value -and $value -notmatch '在这里填') { return $value }
        }
    }
    return $null
}

function Show-UsageHint {
    Write-Host ''
    Write-Host '  [!] 还没有可用的数据库密码，现在启动一定会连接失败。' -ForegroundColor Yellow
    Write-Host ''
    Write-Host '      一次性初始化（建库 + 建表 + 导入数据）：' -ForegroundColor Gray
    Write-Host '        .\run.ps1 init -DbPassword "你的MySQL密码"' -ForegroundColor White
    Write-Host '      临时指定：' -ForegroundColor Gray
    Write-Host '        $env:DB_PASSWORD = "你的MySQL密码"' -ForegroundColor White
    Write-Host ''
}

# ---------- 初始化数据库 ----------
function Invoke-DbInit {
    Write-Host '=========================================' -ForegroundColor Cyan
    Write-Host '  初始化数据库：建库 / 建表 / 导入数据' -ForegroundColor Cyan
    Write-Host '=========================================' -ForegroundColor Cyan

    $mysql = Get-MysqlExe
    if (-not $mysql) {
        Write-Host ''
        Write-Host '  [!] 找不到 mysql 命令行客户端，请手动执行下面两条命令：' -ForegroundColor Yellow
        Write-Host "        mysql -u $DbUser -p < sql\01_schema.sql" -ForegroundColor White
        Write-Host "        mysql -u $DbUser -p $DbName < sql\02_data.sql" -ForegroundColor White
        Write-Host ''
        return
    }

    $pw = Resolve-DbPassword
    if (-not $pw) {
        Show-UsageHint
        return
    }

    Write-Host ''
    Write-Host '[1/3] 建库 + 建表' -ForegroundColor Green
    Invoke-SqlFile -MysqlExe $mysql -SqlPath (Join-Path $SqlDir '01_schema.sql') `
        -User $DbUser -Password $pw

    $dataSql = Join-Path $SqlDir '02_data.sql'
    if (Test-Path $dataSql) {
        Write-Host '[2/3] 导入 Python 版存量数据' -ForegroundColor Green
        Invoke-SqlFile -MysqlExe $mysql -SqlPath $dataSql `
            -User $DbUser -Password $pw -Database $DbName
    } else {
        Write-Host '[2/3] 跳过存量数据（未找到 02_data.sql）' -ForegroundColor DarkGray
    }

    Write-Host '[3/3] 写入本地凭据文件' -ForegroundColor Green
    if (Test-Path $LocalConfig) {
        Write-Host "      application-local.yml 已存在，保持原样未覆盖" -ForegroundColor DarkGray
    } else {
        # 变量一律写成 ${...} 形式：紧跟在变量名后面的 ? 会被 PowerShell
        # 当作变量名的一部分（? 是合法变量名字符），
        # 写成 $DbName?useUnicode 会被解析成一个不存在的变量，展开成空串
        $content = @"
# 由 run.ps1 init 自动生成，已在 .gitignore 中，不会被提交
spring:
  datasource:
    url: jdbc:mysql://127.0.0.1:3306/${DbName}?useUnicode=true&characterEncoding=UTF-8&serverTimezone=UTC&useSSL=false&allowPublicKeyRetrieval=true&rewriteBatchedStatements=true
    username: ${DbUser}
    password: "${pw}"
"@
        # 用 .NET 写入无 BOM 的 UTF-8：Set-Content -Encoding UTF8 在 PS 5.1 会带 BOM
        [System.IO.File]::WriteAllText($LocalConfig, $content, (New-Object System.Text.UTF8Encoding $false))
        Write-Host "      已生成 $LocalConfig" -ForegroundColor Green
    }

    Write-Host ''
    Write-Host '  初始化完成。接着执行：  .\run.ps1 dev' -ForegroundColor Green
    Write-Host ''
}

$Mvn = Get-MavenExe

switch ($Mode) {

    'init' {
        Invoke-DbInit
    }

    'build' {
        Write-Host '[build] mvn clean package -DskipTests -Prelease' -ForegroundColor Green
        & $Mvn -B clean package -DskipTests -Prelease
        if ($LASTEXITCODE -ne 0) { throw '打包失败' }
        Write-Host ''
        Write-Host "  产物: $ScriptDir\target\footprint-backend.jar" -ForegroundColor Green
    }

    'prod' {
        if (-not (Resolve-DbPassword)) { Show-UsageHint }
        Write-Host '[1/2] 打包...' -ForegroundColor Green
        & $Mvn -B clean package -DskipTests -Prelease
        if ($LASTEXITCODE -ne 0) { throw '打包失败' }

        Write-Host '[2/2] 启动...' -ForegroundColor Green
        Write-Host ''
        Write-Host '  地址: http://localhost:8000' -ForegroundColor Green
        Write-Host '  管理员: admin@footprint.com / admin123' -ForegroundColor Green
        Write-Host ''
        & java -jar (Join-Path $ScriptDir 'target\footprint-backend.jar')
    }

    default {
        if (-not (Resolve-DbPassword)) { Show-UsageHint }
        Write-Host '[dev] mvn spring-boot:run' -ForegroundColor Green
        Write-Host ''
        Write-Host '  后端: http://localhost:8000' -ForegroundColor Green
        Write-Host '  前端: cd ../frontend && npm run dev  (http://localhost:5173)' -ForegroundColor Green
        Write-Host '  管理员: admin@footprint.com / admin123' -ForegroundColor Green
        Write-Host ''
        & $Mvn -B spring-boot:run
    }
}
