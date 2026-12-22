# Starts the CodeMentor AI site on http://localhost:5198 in the background (if it is not already running),
# then opens it in Chrome. Used by the desktop shortcut and by the "CodeMentor AI" sign-in task.
param([switch]$NoBrowser)
$url = 'http://localhost:5198'
$project = Join-Path $PSScriptRoot 'src\CodeMentorAI.Mvc'
$logDir = Join-Path $env:LOCALAPPDATA 'CodeMentorAI'
New-Item -ItemType Directory -Force $logDir | Out-Null

function Test-Site { try { (Invoke-WebRequest "$url/" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $false } }

if (-not (Test-Site)) {
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    Start-Process dotnet -ArgumentList 'run', '--no-launch-profile', '--urls', $url -WorkingDirectory $project `
        -RedirectStandardOutput (Join-Path $logDir 'site.log') -RedirectStandardError (Join-Path $logDir 'site-error.log') -WindowStyle Hidden
    for ($i = 0; $i -lt 90 -and -not (Test-Site); $i++) { Start-Sleep 2 }
}

if (-not $NoBrowser) {
    $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($chrome) { Start-Process $chrome $url } else { Start-Process $url }
}
