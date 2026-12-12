<#
.SYNOPSIS
  FT Studio Step 0 — Windows 原生环境体检与批量幂等安装脚本（兼容 PowerShell 5.1 与 7+，零 Node.js 前置依赖）。
.DESCRIPTION
  检测并按需批量安装工作室核心基础环境：
    - Git (必装)
    - Node.js >= 20 LTS (必装)
    - Python >= 3.10 (必装)
    - FFmpeg (必装)
    - TortoiseGit (Windows 默认必装，可传 -SkipTortoiseGit 显式跳过)

  工作流红线：默认只做只读体检（或传 -CheckOnly），由人类确认后再传 -Install 批量幂等安装；
  安装后自动从注册表重载 Machine + User PATH 并复测版本，无需重启终端。
.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -CheckOnly -Json
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -Install -DryRun -Json
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -Install
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\preflight-env.ps1 -CheckOnly -SkipTortoiseGit
#>
param(
  [switch]$CheckOnly,
  [switch]$Install,
  [switch]$SkipTortoiseGit,
  [switch]$DryRun,
  [switch]$Json
)

$ErrorActionPreference = 'Continue'
try {
  $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  [Console]::OutputEncoding = $OutputEncoding
} catch {}

function Refresh-ProcessPathFromRegistry {
  $machinePath = [System.Environment]::GetEnvironmentVariable('Path', 'Machine')
  $userPath = [System.Environment]::GetEnvironmentVariable('Path', 'User')
  $segments = New-Object System.Collections.Generic.List[string]
  $seen = @{}
  foreach ($raw in @($machinePath, $userPath, $env:Path)) {
    if ([string]::IsNullOrWhiteSpace($raw)) { continue }
    foreach ($part in ($raw -split ';')) {
      $trimmed = $part.Trim()
      if ([string]::IsNullOrWhiteSpace($trimmed)) { continue }
      $key = $trimmed.ToLowerInvariant()
      if (-not $seen.ContainsKey($key)) {
        $seen[$key] = $true
        $segments.Add($trimmed)
      }
    }
  }
  $env:Path = ($segments -join ';')
}

function Parse-VersionTuple {
  param([string]$Text)
  if ([string]::IsNullOrWhiteSpace($Text)) { return $null }
  $m = [regex]::Match($Text, '(\d+)\.(\d+)(?:\.(\d+))?')
  if (-not $m.Success) { return $null }
  $maj = [int]$m.Groups[1].Value
  $min = [int]$m.Groups[2].Value
  $pat = 0
  if ($m.Groups[3].Success -and $m.Groups[3].Value) { $pat = [int]$m.Groups[3].Value }
  return [PSCustomObject]@{ Major = $maj; Minor = $min; Patch = $pat; Raw = "$maj.$min.$pat" }
}

function Test-MinVersion {
  param($Parsed, [int]$MinMajor, [int]$MinMinor)
  if ($null -eq $Parsed) { return $false }
  if ($Parsed.Major -gt $MinMajor) { return $true }
  if ($Parsed.Major -lt $MinMajor) { return $false }
  return ($Parsed.Minor -ge $MinMinor)
}

function Invoke-QuietCommand {
  param([string]$FileName, [string[]]$Arguments)
  try {
    $cmd = Get-Command $FileName -ErrorAction SilentlyContinue
    if (-not $cmd) { return [PSCustomObject]@{ Found = $false; Path = ''; Output = '' } }
    $out = & $cmd.Source @Arguments 2>&1 | Out-String
    return [PSCustomObject]@{ Found = $true; Path = $cmd.Source; Output = $out.Trim() }
  } catch {
    return [PSCustomObject]@{ Found = $false; Path = ''; Output = '' }
  }
}

function Resolve-NativeCliInToolsBinOrPath {
  param(
    [string]$ToolId,
    [string[]]$CandidateNames,
    [string[]]$VersionArgs
  )
  $searchDirs = New-Object System.Collections.Generic.List[string]
  if (-not [string]::IsNullOrWhiteSpace($env:FT_TOOLS_BIN_DIR)) {
    $searchDirs.Add((Join-Path $env:FT_TOOLS_BIN_DIR $ToolId))
    $searchDirs.Add($env:FT_TOOLS_BIN_DIR)
  }
  $scriptStudioRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
  if (-not [string]::IsNullOrWhiteSpace($scriptStudioRoot)) {
    $searchDirs.Add((Join-Path (Join-Path $scriptStudioRoot 'tools-bin') $ToolId))
    $searchDirs.Add((Join-Path $scriptStudioRoot 'tools-bin'))
  }
  $cwdToolsBin = Join-Path (Get-Location).Path 'tools-bin'
  $searchDirs.Add((Join-Path $cwdToolsBin $ToolId))
  $searchDirs.Add($cwdToolsBin)

  foreach ($dir in $searchDirs) {
    if (-not (Test-Path $dir)) { continue }
    foreach ($name in $CandidateNames) {
      $cand = Join-Path $dir $name
      if (Test-Path $cand) {
        try {
          $out = & $cand @VersionArgs 2>&1 | Out-String
          if ($LASTEXITCODE -eq 0) {
            $firstLine = ($out.Trim() -split "`r?`n")[0]
            return [PSCustomObject]@{ Found = $true; Path = $cand; Output = $firstLine; Source = 'tools-bin' }
          }
        } catch {}
      }
    }
  }

  foreach ($name in $CandidateNames) {
    $pathRes = Invoke-QuietCommand -FileName $name -Arguments $VersionArgs
    if ($pathRes.Found) {
      $firstLine = ($pathRes.Output -split "`r?`n")[0]
      return [PSCustomObject]@{ Found = $true; Path = $pathRes.Path; Output = $firstLine; Source = 'path' }
    }
  }

  return [PSCustomObject]@{ Found = $false; Path = ''; Output = ''; Source = '' }
}

function Probe-ToolEnvironment {
  param([switch]$SkipTortoise)

  $results = @()

  # 1. Git
  $gitRes = Invoke-QuietCommand -FileName 'git' -Arguments @('--version')
  $gitVer = Parse-VersionTuple -Text $gitRes.Output
  $gitOk = ($gitRes.Found -and $null -ne $gitVer)
  $results += [PSCustomObject]@{
    id = 'git'
    name = 'Git'
    required = $true
    status = if ($gitOk) { 'ok' } else { 'missing' }
    installed = $gitRes.Found
    version = if ($gitVer) { $gitVer.Raw } else { '' }
    minVersion = '2.30+'
    path = $gitRes.Path
    wingetId = 'Git.Git'
    manualUrl = 'https://git-scm.com/download/win'
    note = if ($gitOk) { '就绪' } else { '未检测到 git' }
  }

  # 2. Node.js >= 20 LTS
  $nodeRes = Invoke-QuietCommand -FileName 'node' -Arguments @('-v')
  $nodeVer = Parse-VersionTuple -Text $nodeRes.Output
  $nodeOk = ($nodeRes.Found -and (Test-MinVersion -Parsed $nodeVer -MinMajor 20 -MinMinor 0))
  $nodeStatus = if ($nodeOk) { 'ok' } elseif ($nodeRes.Found) { 'outdated' } else { 'missing' }
  $results += [PSCustomObject]@{
    id = 'node'
    name = 'Node.js'
    required = $true
    status = $nodeStatus
    installed = $nodeRes.Found
    version = if ($nodeVer) { $nodeVer.Raw } else { '' }
    minVersion = '20.0+'
    path = $nodeRes.Path
    wingetId = 'OpenJS.NodeJS.LTS'
    manualUrl = 'https://nodejs.org/en/download'
    note = if ($nodeOk) { '就绪' } elseif ($nodeRes.Found) { "版本过低（当前 $($nodeVer.Raw)，需 >= 20 LTS）" } else { '未检测到 node' }
  }

  # 3. Python >= 3.10
  $pyRes = Invoke-QuietCommand -FileName 'python' -Arguments @('--version')
  if (-not $pyRes.Found -or ($pyRes.Output -match 'Microsoft Store')) {
    $pyRes = Invoke-QuietCommand -FileName 'py' -Arguments @('-3', '--version')
  }
  $pyVer = Parse-VersionTuple -Text $pyRes.Output
  $pyOk = ($pyRes.Found -and (Test-MinVersion -Parsed $pyVer -MinMajor 3 -MinMinor 10))
  $pyStatus = if ($pyOk) { 'ok' } elseif ($pyRes.Found -and $null -ne $pyVer) { 'outdated' } else { 'missing' }
  $results += [PSCustomObject]@{
    id = 'python'
    name = 'Python'
    required = $true
    status = $pyStatus
    installed = ($pyRes.Found -and $null -ne $pyVer)
    version = if ($pyVer) { $pyVer.Raw } else { '' }
    minVersion = '3.10+'
    path = $pyRes.Path
    wingetId = 'Python.Python.3.12'
    manualUrl = 'https://www.python.org/downloads/windows/'
    note = if ($pyOk) { '就绪' } elseif ($null -ne $pyVer) { "版本过低（当前 $($pyVer.Raw)，需 >= 3.10）" } else { '未检测到 Python 3.10+' }
  }

  # 4. FFmpeg
  $ffRes = Invoke-QuietCommand -FileName 'ffmpeg' -Arguments @('-version')
  $ffFirstLine = ''
  if ($ffRes.Output) { $ffFirstLine = ($ffRes.Output -split "`r?`n")[0] }
  $ffVer = Parse-VersionTuple -Text $ffFirstLine
  $ffOk = $ffRes.Found
  $results += [PSCustomObject]@{
    id = 'ffmpeg'
    name = 'FFmpeg'
    required = $true
    status = if ($ffOk) { 'ok' } else { 'missing' }
    installed = $ffRes.Found
    version = if ($ffVer) { $ffVer.Raw } elseif ($ffOk) { 'detected' } else { '' }
    minVersion = 'any'
    path = $ffRes.Path
    wingetId = 'Gyan.FFmpeg'
    manualUrl = 'https://www.gyan.dev/ffmpeg/builds/'
    note = if ($ffOk) { '就绪' } else { '未检测到 ffmpeg' }
  }

  # 5. TortoiseGit (Windows 默认必装，-SkipTortoiseGit 可显式跳过)
  if ($SkipTortoise) {
    $results += [PSCustomObject]@{
      id = 'tortoisegit'
      name = 'TortoiseGit'
      required = $false
      status = 'skipped'
      installed = $false
      version = ''
      minVersion = 'Windows GUI'
      path = ''
      wingetId = 'TortoiseGit.TortoiseGit'
      manualUrl = 'https://tortoisegit.org/download/'
      note = '已通过 -SkipTortoiseGit 显式跳过'
    }
  } else {
    $tgPath = ''
    $tgCmd = Get-Command 'TortoiseGitProc.exe' -ErrorAction SilentlyContinue
    if ($tgCmd) {
      $tgPath = $tgCmd.Source
    } else {
      foreach ($cand in @(
        'C:\Program Files\TortoiseGit\bin\TortoiseGitProc.exe',
        'C:\Program Files (x86)\TortoiseGit\bin\TortoiseGitProc.exe'
      )) {
        if (Test-Path $cand) { $tgPath = $cand; break }
      }
    }
    if (-not $tgPath) {
      try {
        $reg = Get-ItemProperty 'HKLM:\SOFTWARE\TortoiseGit' -ErrorAction SilentlyContinue
        if ($reg -and $reg.ProcPath -and (Test-Path $reg.ProcPath)) { $tgPath = $reg.ProcPath }
      } catch {}
    }
    $tgVer = ''
    if ($tgPath) {
      try {
        $vi = (Get-Item $tgPath).VersionInfo
        if ($vi -and $vi.ProductVersion) { $tgVer = $vi.ProductVersion.Trim() }
      } catch {}
    }
    $tgOk = (-not [string]::IsNullOrWhiteSpace($tgPath))
    $results += [PSCustomObject]@{
      id = 'tortoisegit'
      name = 'TortoiseGit'
      required = $true
      status = if ($tgOk) { 'ok' } else { 'missing' }
      installed = $tgOk
      version = $tgVer
      minVersion = 'Windows GUI'
      path = $tgPath
      wingetId = 'TortoiseGit.TortoiseGit'
      manualUrl = 'https://tortoisegit.org/download/'
      note = if ($tgOk) { '就绪' } else { '未检测到 TortoiseGit（Windows 默认必装，可传 -SkipTortoiseGit 跳过）' }
    }
  }

  # 6. toktx (可选离线纹理压缩 CLI，优先查 tools-bin/，再查 PATH，不阻断基础环境)
  $toktxRes = Resolve-NativeCliInToolsBinOrPath -ToolId 'toktx' -CandidateNames @('toktx.exe', 'toktx') -VersionArgs @('--version')
  $toktxVer = Parse-VersionTuple -Text $toktxRes.Output
  $results += [PSCustomObject]@{
    id = 'toktx'
    name = 'KTX-Software (toktx)'
    required = $false
    status = if ($toktxRes.Found) { 'ok' } else { 'optional-missing' }
    installed = $toktxRes.Found
    version = if ($toktxVer) { $toktxVer.Raw } elseif ($toktxRes.Found) { 'detected' } else { '' }
    minVersion = 'optional'
    path = $toktxRes.Path
    source = $toktxRes.Source
    wingetId = ''
    manualUrl = 'https://github.com/KhronosGroup/KTX-Software/releases'
    note = if ($toktxRes.Found) { "就绪 ($($toktxRes.Source))" } else { '可选离线纹理压缩 CLI（可运行 node scripts/setup-native-cli-tools.mjs --install 装配至 tools-bin/）' }
  }

  # 7. astcenc (可选离线 ASTC 压缩 CLI，优先查 tools-bin/ SIMD 变体，再查 PATH，不阻断基础环境)
  $astcRes = Resolve-NativeCliInToolsBinOrPath -ToolId 'astcenc' -CandidateNames @('astcenc-avx2.exe', 'astcenc-sse4.1.exe', 'astcenc-sse2.exe', 'astcenc-neon.exe', 'astcenc.exe', 'astcenc') -VersionArgs @('-version')
  $astcVer = Parse-VersionTuple -Text $astcRes.Output
  $results += [PSCustomObject]@{
    id = 'astcenc'
    name = 'ARM ASTC Encoder (astcenc)'
    required = $false
    status = if ($astcRes.Found) { 'ok' } else { 'optional-missing' }
    installed = $astcRes.Found
    version = if ($astcVer) { $astcVer.Raw } elseif ($astcRes.Found) { 'detected' } else { '' }
    minVersion = 'optional'
    path = $astcRes.Path
    source = $astcRes.Source
    wingetId = ''
    manualUrl = 'https://github.com/ARM-software/astc-encoder/releases'
    note = if ($astcRes.Found) { "就绪 ($($astcRes.Source))" } else { '可选离线 ASTC 压缩 CLI（可运行 node scripts/setup-native-cli-tools.mjs --install 装配至 tools-bin/）' }
  }

  return $results
}

$effectiveMode = if ($Install -and -not $CheckOnly) { 'install' } else { 'check-only' }
$wingetCmd = Get-Command 'winget' -ErrorAction SilentlyContinue
$wingetAvailable = ($null -ne $wingetCmd)

$tools = Probe-ToolEnvironment -SkipTortoise:$SkipTortoiseGit
$missing = @($tools | Where-Object { $_.required -and $_.status -ne 'ok' })
$installPlan = @()
foreach ($item in $missing) {
  $installPlan += [PSCustomObject]@{
    id = $item.id
    name = $item.name
    wingetId = $item.wingetId
    command = "winget install --id $($item.wingetId) --exact --accept-package-agreements --accept-source-agreements --silent"
    manualUrl = $item.manualUrl
  }
}

$installActions = @()
$pathReloaded = $false

if ($effectiveMode -eq 'install' -and $missing.Count -gt 0) {
  if ($DryRun) {
    foreach ($plan in $installPlan) {
      $installActions += [PSCustomObject]@{
        id = $plan.id
        status = 'planned-dry-run'
        command = $plan.command
      }
    }
  } elseif (-not $wingetAvailable) {
    foreach ($plan in $installPlan) {
      $installActions += [PSCustomObject]@{
        id = $plan.id
        status = 'manual-required-no-winget'
        manualUrl = $plan.manualUrl
      }
    }
  } else {
    foreach ($plan in $installPlan) {
      try {
        & $wingetCmd.Source install --id $plan.wingetId --exact --accept-package-agreements --accept-source-agreements --silent | Out-Null
        $code = $LASTEXITCODE
        $installActions += [PSCustomObject]@{
          id = $plan.id
          status = if ($code -eq 0) { 'installed' } else { "winget-exit-$code" }
          command = $plan.command
        }
      } catch {
        $installActions += [PSCustomObject]@{
          id = $plan.id
          status = "error: $($_.Exception.Message)"
          command = $plan.command
        }
      }
    }
    Refresh-ProcessPathFromRegistry
    $pathReloaded = $true
    $tools = Probe-ToolEnvironment -SkipTortoise:$SkipTortoiseGit
    $missing = @($tools | Where-Object { $_.required -and $_.status -ne 'ok' })
  }
}

$allReady = ($missing.Count -eq 0)
$report = [PSCustomObject]@{
  ok = $allReady
  platform = 'windows'
  powershellVersion = $PSVersionTable.PSVersion.ToString()
  mode = $effectiveMode
  dryRun = [bool]$DryRun
  skipTortoiseGit = [bool]$SkipTortoiseGit
  wingetAvailable = $wingetAvailable
  pathReloaded = $pathReloaded
  tools = $tools
  missingCount = $missing.Count
  missingTools = @($missing | ForEach-Object { $_.id })
  installPlan = $installPlan
  installActions = $installActions
  nextAction = if ($allReady) {
    '基础环境全部就绪，可进入 Step 1（运行 node scripts/setup-dsh-and-remote.mjs 检测 dsh/ag 登录与单根目录装配）。'
  } elseif ($effectiveMode -eq 'check-only') {
    '请向人类展示上述缺失清单并获取一次确认后，运行带 -Install 参数的本脚本批量幂等安装。'
  } elseif ($DryRun) {
    '演练完成（未做任何系统改动）；确认后去掉 -DryRun 执行 -Install。'
  } elseif (-not $wingetAvailable) {
    '本机未安装 winget（App Installer），请按 installPlan 中的 manualUrl 手动安装后重跑体检。'
  } else {
    '部分工具仍未就绪，请检查 installActions 或按 manualUrl 补齐后重跑体检。'
  }
}

if ($Json) {
  $report | ConvertTo-Json -Depth 6
} else {
  Write-Host "=== FT Studio Step 0 环境体检报告 (Windows / mode=$effectiveMode / dryRun=$DryRun) ==="
  foreach ($t in $tools) {
    $badge = switch ($t.status) {
      'ok' { '[OK]     ' }
      'skipped' { '[SKIP]   ' }
      'optional-missing' { '[OPT]    ' }
      'outdated' { '[UPGRADE]' }
      default { '[MISSING]' }
    }
    $verStr = if ($t.version) { "v$($t.version)" } else { '-' }
    Write-Host ("  {0} {1,-12} {2,-12} ({3})" -f $badge, $t.name, $verStr, $t.note)
  }
  if ($installPlan.Count -gt 0 -and -not $allReady) {
    Write-Host ""
    Write-Host "待补齐安装计划："
    foreach ($p in $installPlan) {
      Write-Host "  - $($p.name): $($p.command)"
      Write-Host "    手工下载: $($p.manualUrl)"
    }
  }
  if ($pathReloaded) {
    Write-Host ""
    Write-Host "[*] 已自动从注册表重载 Machine + User PATH 并完成版本复测（无需重启终端）。"
  }
  Write-Host ""
  Write-Host "下一步：$($report.nextAction)"
}

exit 0
