# Sets up real email sending (sign-up confirmation and password reset) with the Gmail account of the site.
# Needs a Gmail "App password": https://myaccount.google.com/apppasswords (2-Step Verification must be on).
# The password is typed hidden and saved only in .codementor\email.json in your Windows user folder, outside the project.
$ErrorActionPreference = 'Stop'
$gmail = (Read-Host 'Gmail address of the site').Trim()
if ($gmail -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') { throw 'That is not an email address. Run the file again.' }
$secure = Read-Host 'App password (16 letters, nothing shows while you type)' -AsSecureString
$plain = (New-Object Net.NetworkCredential('', $secure)).Password -replace '\s', ''
if ($plain.Length -ne 16) { throw 'An App password has 16 letters. It is not your normal Gmail password. Run the file again.' }

Write-Host 'Sending a test email from this address to itself...'
$smtp = New-Object Net.Mail.SmtpClient('smtp.gmail.com', 587)
$smtp.EnableSsl = $true
$smtp.Credentials = New-Object Net.NetworkCredential($gmail, $plain)
try { $smtp.Send($gmail, $gmail, 'CodeMentor AI test', 'Email sending works.') }
catch { Write-Host "Gmail refused: $($_.Exception.GetBaseException().Message)" -ForegroundColor Red; throw 'Nothing was saved. Check the address and the App password, then run the file again.' }
finally { $smtp.Dispose() }

$folder = Join-Path $env:USERPROFILE '.codementor'
$file = Join-Path $folder 'email.json'
New-Item -ItemType Directory -Force $folder | Out-Null
# Only this Windows user can open the folder.
icacls $folder /inheritance:r /grant:r "$([Security.Principal.WindowsIdentity]::GetCurrent().Name):(OI)(CI)F" | Out-Null
$json = @{ Email = @{ Host = 'smtp.gmail.com'; Port = 587; EnableSsl = $true; User = $gmail; Password = $plain; From = "CodeMentor AI <$gmail>" } } | ConvertTo-Json
[IO.File]::WriteAllText($file, $json)
$plain = $null; $json = $null
Write-Host 'Done. The site can send emails now. You can close this window.' -ForegroundColor Green
