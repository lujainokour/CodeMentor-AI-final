# Sets up PayPal Sandbox payments (test money only), the same way as in the OKAZ store.
# Needs the Client ID and Secret of a Sandbox app: https://developer.paypal.com/dashboard/applications/sandbox
# They are checked with PayPal and saved only in .codementor\paypal.json in your Windows user folder, outside the project.
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$clientId = (Read-Host 'Sandbox Client ID').Trim()
if ($clientId -notmatch '^[A-Za-z0-9_-]{20,}$') { throw 'That does not look like a Client ID. Copy it again and run the file again.' }
$secure = Read-Host 'Sandbox Secret (nothing shows while you paste)' -AsSecureString
$secret = (New-Object Net.NetworkCredential('', $secure)).Password.Trim()
if (-not $secret) { throw 'The Secret is empty. Run the file again.' }

Write-Host 'Checking the keys with PayPal Sandbox...'
$basic = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("${clientId}:$secret"))
try { $null = Invoke-RestMethod -Method Post -Uri 'https://api-m.sandbox.paypal.com/v1/oauth2/token' -Headers @{ Authorization = "Basic $basic" } -ContentType 'application/x-www-form-urlencoded' -Body 'grant_type=client_credentials' }
catch { Write-Host "PayPal refused: $($_.Exception.Message)" -ForegroundColor Red; throw 'Nothing was saved. Make sure both keys are from the same Sandbox app (not Live), then run the file again.' }

$folder = Join-Path $env:USERPROFILE '.codementor'
New-Item -ItemType Directory -Force $folder | Out-Null
# Only this Windows user can open the folder.
icacls $folder /inheritance:r /grant:r "$([Security.Principal.WindowsIdentity]::GetCurrent().Name):(OI)(CI)F" | Out-Null
[IO.File]::WriteAllText((Join-Path $folder 'paypal.json'), (@{ PayPal = @{ ClientId = $clientId; Secret = $secret } } | ConvertTo-Json))
$secret = $null; $basic = $null
Write-Host 'Done. PayPal is on. Reload the checkout page. You can close this window.' -ForegroundColor Green
