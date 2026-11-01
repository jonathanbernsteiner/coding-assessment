# The coding-assessment client on Windows, run the way the workspace page tells a Windows candidate to:
# `npx.cmd -y <origin>/coding-assessment.tgz <command>` in Windows PowerShell, against the stand-in app
# (fake-app.ts). Checks: help, why the line says npx.cmd, the editor lookup with VS Code and Cursor
# missing, connect --ide ssh writing the SSH config, keys and known_hosts that Windows' own OpenSSH
# reads, the ProxyCommand starting from ssh, a second connect, disconnect, and the removal of the
# entry by the background process once the time is up. Home, AppData and Program Files point at a
# temporary folder, so nothing of the runner's own profile is used. The stand-in app runs inside this
# script: a process a workflow step leaves behind is ended with that step on Windows runners.
#
#   powershell -File scripts/windows-client/check.ps1 -Tarball client/coding-assessment.tgz [-Port 4310]
param([Parameter(Mandatory = $true)][string]$Tarball, [int]$Port = 4310)

$ErrorActionPreference = "Stop"
$Origin = "http://127.0.0.1:$Port"
$Package = "$Origin/coding-assessment.tgz"
$AppStartSeconds = 30
$Token = "ab" * 32
$Alias = "assess-" + $Token.Substring(0, 8)
$ShortToken = "cd" * 32
$ShortAlias = "assess-" + $ShortToken.Substring(0, 8)
$ExpiryWaitSeconds = 150

function Invoke-Native([string]$Exe, [string[]]$Arguments) {
  # Windows PowerShell turns a native command's stderr into errors under "Stop": collect it as text instead.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $output = & $Exe @Arguments 2>&1 | ForEach-Object { "$_" } | Out-String
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  Write-Host "> $Exe $($Arguments -join ' ')  (exit $code)"
  Write-Host $output
  return [pscustomobject]@{ Code = $code; Output = $output }
}

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw "FAILED: $Message" }
  Write-Host "ok - $Message"
}

# A file's text, "" when it is empty or missing: Windows PowerShell's Get-Content -Raw gives no string for an empty file.
function Read-Text([string]$Path) { return [string](Get-Content -Raw -ErrorAction SilentlyContinue $Path) }

function Get-Registrations { return (Invoke-RestMethod "$Origin/registrations").count }

$AppLog = Join-Path ([IO.Path]::GetTempPath()) "assess-fake-app.log"
$AppErrors = Join-Path ([IO.Path]::GetTempPath()) "assess-fake-app.err"

function Show-AppLog {
  Write-Host "--- stand-in app output"
  Get-Content -ErrorAction SilentlyContinue $AppLog, $AppErrors | ForEach-Object { Write-Host $_ }
}

# The stand-in app, up once it serves the tarball (200) on 127.0.0.1, or the check stops here with its log.
function Start-FakeApp {
  $script = Join-Path $PSScriptRoot "fake-app.ts"
  $tarballPath = (Resolve-Path $Tarball).Path
  $app = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList "`"$script`"", "`"$tarballPath`"", "$Port" -RedirectStandardOutput $AppLog -RedirectStandardError $AppErrors -WindowStyle Hidden -PassThru
  $deadline = (Get-Date).AddSeconds($AppStartSeconds)
  while ((Get-Date) -lt $deadline) {
    if ($app.HasExited) { Show-AppLog; throw "FAILED: the stand-in app exited with code $($app.ExitCode)" }
    try {
      $answer = Invoke-WebRequest -UseBasicParsing -Uri $Package -TimeoutSec 5
      if ($answer.StatusCode -eq 200) { Write-Host "ok - stand-in app serves the tarball on $Origin ($($answer.RawContentLength) bytes)"; return $app }
    } catch { Start-Sleep -Milliseconds 500 }
  }
  Show-AppLog
  Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue
  throw "FAILED: the stand-in app did not serve $Package within $AppStartSeconds s"
}

$FakeApp = Start-FakeApp

try {
  # A home of its own: the client writes ~\.ssh\config and ~\.coding-assessment under USERPROFILE.
  $Home0 = Join-Path ([IO.Path]::GetTempPath()) ("assess-client-" + [guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Force -Path $Home0 | Out-Null
  $env:USERPROFILE = $Home0
  $env:HOME = $Home0
  $env:LOCALAPPDATA = Join-Path $Home0 "AppData\Local"
  $env:ProgramFiles = Join-Path $Home0 "Program Files"
  $NodeDir = Split-Path (Get-Command node.exe).Source
  # Only Node.js, Windows and its OpenSSH on PATH: no editor can be found by accident.
  $env:PATH = "$NodeDir;$env:SystemRoot\System32;$env:SystemRoot;$env:SystemRoot\System32\OpenSSH;$env:SystemRoot\System32\WindowsPowerShell\v1.0"
  $SshConfig = Join-Path $Home0 ".ssh\config"
  $StateDir = Join-Path $Home0 ".coding-assessment"
  $AliasDir = Join-Path $StateDir $Alias
  Write-Host "Node.js $(node --version) from $NodeDir; home $Home0"

  # 1. Help, in Windows PowerShell and in Command Prompt.
  $help = Invoke-Native "npx.cmd" @("-y", $Package, "--help")
  Assert-True ($help.Code -eq 0 -and $help.Output -match "coding-assessment connect <token>") "npx.cmd runs the client from the tarball URL in Windows PowerShell (--help)"
  $cmdHelp = Invoke-Native "cmd.exe" @("/c", "npx.cmd -y $Package --help")
  Assert-True ($cmdHelp.Code -eq 0 -and $cmdHelp.Output -match "coding-assessment forward <token>") "the same line runs in Command Prompt"

  # 2. Why the page says npx.cmd: under Windows' default script policy PowerShell refuses npm's npx.ps1.
  if (Test-Path (Join-Path $NodeDir "npx.ps1")) {
    $plain = Invoke-Native "powershell.exe" @("-NoProfile", "-ExecutionPolicy", "Restricted", "-Command", "npx -y $Package --help; exit `$LASTEXITCODE")
    # A script PowerShell refuses to load sets no exit code, so the refusal is read from what it printed.
    Assert-True ($plain.Output -match "npx\.ps1 cannot be loaded because running scripts is disabled" -and $plain.Output -notmatch "coding-assessment connect <token>") "plain npx is refused under the Restricted policy (npx.ps1) and the client never runs"
  } else {
    Write-Host "note - this Node.js has no npx.ps1, so plain npx would run here too"
  }
  $cmdShim = Invoke-Native "powershell.exe" @("-NoProfile", "-ExecutionPolicy", "Restricted", "-Command", "npx.cmd -y $Package --help; exit `$LASTEXITCODE")
  Assert-True ($cmdShim.Code -eq 0 -and $cmdShim.Output -match "coding-assessment connect <token>") "npx.cmd runs under the Restricted policy"

  # 3. The editor lookup with VS Code and Cursor missing: a clear error, before anything is registered or written.
  Assert-True ($null -eq (Get-Command code -ErrorAction SilentlyContinue)) "no code command on this PATH"
  $vscode = Invoke-Native "npx.cmd" @("-y", $Package, "connect", $Token, "--ide", "vscode", "--server", $Origin)
  Assert-True ($vscode.Code -eq 1 -and $vscode.Output -match "VS Code is not installed on this machine" -and $vscode.Output -match "code\.visualstudio\.com") "connect --ide vscode says VS Code is not installed and where to get it"
  $cursor = Invoke-Native "npx.cmd" @("-y", $Package, "connect", $Token, "--ide", "cursor", "--server", $Origin)
  Assert-True ($cursor.Code -eq 1 -and $cursor.Output -match "Cursor is not installed on this machine") "connect --ide cursor says Cursor is not installed"
  Assert-True ((Get-Registrations) -eq 0) "a missing editor registers no key (the clock does not start)"
  Assert-True (-not (Test-Path $SshConfig) -and -not (Test-Path $StateDir)) "a missing editor writes nothing"

  # 4. connect --ide ssh: the SSH config block, the keys and known_hosts.
  $connect = Invoke-Native "npx.cmd" @("-y", $Package, "connect", $Token, "--ide", "ssh", "--server", $Origin)
  Assert-True ($connect.Code -eq 0 -and $connect.Output -match "Connected: your Coding Assessment workspace is `"$Alias`"") "connect --ide ssh connects"
  Assert-True ((Get-Registrations) -eq 1) "one key registered"
  $config = Get-Content -Raw $SshConfig
  Assert-True ($config -match "(?m)^# >>> coding-assessment $Alias expires " -and $config -match "(?m)^Host $Alias\r?$") "~\.ssh\config has the marked block for $Alias"
  Assert-True ($config -match "ProxyCommand `"[^`"]*node\.exe`" `"[^`"]*/client/main\.js`" `"proxy`" `"$Alias`"") "the ProxyCommand runs node.exe on the client's own copy, paths quoted with forward slashes"
  $privateKey = Join-Path $AliasDir "id_ed25519"
  $publicKeyFile = Join-Path $AliasDir "id_ed25519.pub"
  Assert-True ((Get-Content -Raw $privateKey) -match "^-----BEGIN OPENSSH PRIVATE KEY-----") "the private key is in OpenSSH format"
  Assert-True ((Get-Content -Raw (Join-Path $AliasDir "known_hosts")) -match "^$Alias ssh-ed25519 ") "known_hosts pins the workspace's host key under the alias"
  Assert-True (Test-Path (Join-Path $StateDir "client\main.js")) "the client copied itself next to the keys (the ProxyCommand outlives the npx cache)"

  # Windows' own OpenSSH reads what the client wrote.
  $resolved = Invoke-Native "ssh.exe" @("-G", "-F", $SshConfig, $Alias)
  $proxyLine = '(?m)^proxycommand .*node\.exe.*main\.js"? "?proxy"? "?' + $Alias
  Assert-True ($resolved.Code -eq 0 -and $resolved.Output -match $proxyLine -and $resolved.Output -match "(?m)^identityfile .*id_ed25519") "ssh -G resolves the block (ProxyCommand, IdentityFile)"
  $derived = Invoke-Native "ssh-keygen.exe" @("-y", "-f", $privateKey)
  $publicKey = (Get-Content -Raw $publicKeyFile).Trim()
  $derivedKey = ($derived.Output.Trim().Split(" ")[0..1]) -join " "
  Assert-True ($derived.Code -eq 0 -and $derivedKey.StartsWith("ssh-ed25519 ") -and $publicKey.StartsWith($derivedKey)) "ssh-keygen loads the private key (its file permissions pass) and it matches the .pub"
  $session = Invoke-Native "ssh.exe" @("-F", $SshConfig, "-o", "BatchMode=yes", "-o", "ConnectTimeout=20", $Alias, "exit")
  Assert-True ($session.Output -match "Could not reach your Coding Assessment workspace") "ssh starts the ProxyCommand, which tunnels to the bridge (here: none, so it says what to do)"

  # 5. A second connect reuses the key and keeps one block.
  $again = Invoke-Native "npx.cmd" @("-y", $Package, "connect", $Token, "--ide", "ssh", "--server", $Origin)
  Assert-True ($again.Code -eq 0 -and (Get-Content -Raw $publicKeyFile).Trim() -eq $publicKey) "a second connect reuses the same key pair"
  Assert-True (([regex]::Matches((Read-Text $SshConfig), "(?m)^Host $Alias\r?$")).Count -eq 1) "still one block for the alias"

  # 6. disconnect removes the block and every file.
  $disconnect = Invoke-Native "npx.cmd" @("-y", $Package, "disconnect")
  Assert-True ($disconnect.Code -eq 0 -and $disconnect.Output -match "Removed $Alias") "disconnect removes the alias"
  Assert-True ((Read-Text $SshConfig) -notmatch "coding-assessment") "the SSH config has no Coding Assessment block left"
  Assert-True (-not (Test-Path $StateDir)) "the keys, known_hosts and client copy are gone"

  # 7. Time up: the background process connect left behind removes the entry by itself.
  $short = Invoke-Native "npx.cmd" @("-y", $Package, "connect", $ShortToken, "--ide", "ssh", "--server", $Origin)
  Assert-True ($short.Code -eq 0 -and (Read-Text $SshConfig) -match "Host $ShortAlias") "connect with a clock that ends in seconds"
  $deadline = (Get-Date).AddSeconds($ExpiryWaitSeconds)
  while ((Get-Date) -lt $deadline -and (Read-Text $SshConfig) -match "Host $ShortAlias") { Start-Sleep -Seconds 5 }
  Assert-True ((Read-Text $SshConfig) -notmatch "Host $ShortAlias") "the entry removed itself after the time was up (detached expire process)"
  Assert-True (-not (Test-Path $StateDir)) "its keys went with it"

  Write-Host "All Windows client checks passed."
} catch {
  Show-AppLog
  throw
} finally {
  Stop-Process -Id $FakeApp.Id -Force -ErrorAction SilentlyContinue
}
