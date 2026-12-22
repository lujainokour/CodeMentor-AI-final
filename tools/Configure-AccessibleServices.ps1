[CmdletBinding()]
param([switch]$Speech, [uri]$RunnerUrl, [switch]$IsolationVerified)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$project = (Resolve-Path (Join-Path $PSScriptRoot '../src/CodeMentorAI.Mvc')).Path
$settings = @{}
function Read-Key([string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    $plain = [Net.NetworkCredential]::new('', $secure).Password
    if ([string]::IsNullOrWhiteSpace($plain)) { throw 'A non-empty key is required.' }
    return $plain
}
if (-not $Speech -and -not $RunnerUrl) { throw 'Specify -Speech and/or -RunnerUrl.' }
if ($Speech) {
    $settings['Speech:ApiKey'] = Read-Key 'OpenAI API project key (hidden)'
    $settings['Speech:TranscriptionModel'] = 'gpt-transcribe'
}
if ($RunnerUrl) {
    $ip = $null
    if ($RunnerUrl.Scheme -ne 'https' -or $RunnerUrl.IsLoopback -or $RunnerUrl.UserInfo -or $RunnerUrl.Query -or $RunnerUrl.Fragment -or
        -not $RunnerUrl.Host.Contains('.') -or $RunnerUrl.Host.EndsWith('.localhost') -or [Net.IPAddress]::TryParse($RunnerUrl.Host,[ref]$ip)) {
        throw 'Use the trusted separate runner HTTPS DNS endpoint; no loopback, IP literal, credentials, query or fragment.'
    }
    if (-not $IsolationVerified) { throw 'Verify patched separate-host isolation, no app/SQL secrets or mounts, network-off and enforced resource limits, then pass -IsolationVerified. This script cannot attest infrastructure.' }
    $runnerKey = Read-Key 'Runner X-Auth-Token (hidden; obtain from your provider)'
    $base = $RunnerUrl.AbsoluteUri.TrimEnd('/')
    $headers = @{'X-Auth-Token'=$runnerKey}
    function Invoke-Runner([string]$Path, [string]$Method='Get', $Payload=$null) {
        $requestArgs = @{Uri="$base/$Path"; Method=$Method; Headers=$headers; TimeoutSec=15; MaximumRedirection=0}
        if ($null -ne $Payload) { $requestArgs.ContentType='application/json'; $requestArgs.Body=$Payload | ConvertTo-Json -Compress }
        try { Invoke-RestMethod @requestArgs } catch { throw 'Runner request failed. Check HTTPS endpoint, X-Auth-Token and provider logs; no configuration saved.' }
    }
    $languages = Invoke-Runner 'languages'
    $choices = @(foreach ($language in $languages) {
        if ($language.name -match '^C# \(\.NET(?: Core)?(?: SDK)? (?<version>\d+\.\d+(?:\.\d+)?)') {
            $version = [version]$Matches.version
            if ($version.Major -eq 10) { [pscustomobject]@{Id=[int]$language.id; Name=[string]$language.name; Version=$version} }
        }
    })
    $runtime = $choices | Sort-Object Version -Descending | Select-Object -First 1
    if (-not $runtime) { throw 'No supported .NET 10 C# runtime. Older/EOL runtimes are refused.' }
    function Test-Remote([string]$Code, [int]$ExpectedStatus) {
        $payload = @{language_id=$runtime.Id; source_code=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Code)); stdin=''; enable_network=$false; cpu_time_limit=2; cpu_extra_time=0.5; wall_time_limit=5; memory_limit=128000; stack_limit=16000; max_file_size=64; max_processes_and_or_threads=32; number_of_runs=1}
        $queued = Invoke-Runner 'submissions?base64_encoded=true&wait=false' 'Post' $payload
        if ($queued.token -notmatch '^[A-Za-z0-9-]{1,100}$') { throw 'Invalid runner token.' }
        $deadline = [DateTime]::UtcNow.AddSeconds(25)
        do {
            Start-Sleep -Milliseconds 250
            $result = Invoke-Runner ("submissions/{0}?base64_encoded=true&fields=status,stdout" -f $queued.token)
            if ([int]$result.status.id -gt 2) { break }
        } while ([DateTime]::UtcNow -lt $deadline)
        if ([int]$result.status.id -ne $ExpectedStatus) { throw "Remote smoke test failed (status $($result.status.id)); isolation not enabled and no configuration saved." }
        if ($ExpectedStatus -eq 3) {
            $output = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([string]$result.stdout)).Trim()
            if ($output -ne 'CodeMentor remote C# OK') { throw 'Unexpected remote output; no configuration saved.' }
        }
    }
    # These sources are sent only to the separate operator-approved remote service.
    Test-Remote 'using System; Console.WriteLine("CodeMentor remote C# OK");' 3
    Test-Remote 'while (true) { }' 5
    $settings['Execution:CSharp:BaseUrl'] = $base
    $settings['Execution:CSharp:ApiKey'] = $runnerKey
    $settings['Execution:CSharp:LanguageId'] = $runtime.Id
    $settings['Execution:CSharp:RuntimeMarker'] = $runtime.Name
    $settings['Execution:CSharp:RemoteIsolationConfirmed'] = $true
    Write-Host "Remote compile/output and timeout checks passed: $($runtime.Name)."
}
try {
    # JSON stdin avoids putting API keys into command history or process arguments.
    $settings | ConvertTo-Json -Compress | dotnet user-secrets set --project $project
    if ($LASTEXITCODE -ne 0) { throw 'Could not save project User Secrets.' }
    Write-Host 'Saved local Development configuration. Restart CodeMentor AI. No live STT transcription is claimed until you record and verify speech.'
} finally {
    $settings.Clear()
    if (Test-Path variable:runnerKey) { $runnerKey=$null }
}
