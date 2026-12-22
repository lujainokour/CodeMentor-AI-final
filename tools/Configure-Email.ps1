# Sets up real email sending (sign-up confirmation and password reset) with a free Gmail account.
# Needs a Gmail "App password" (Google Account > Security > 2-Step Verification > App passwords). The password is typed hidden and stored only in dotnet user-secrets.
param([string]$Gmail = (Read-Host 'Gmail address that sends the emails'))
$secure = Read-Host 'Gmail App password (16 letters, hidden)' -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)) -replace '\s', ''
if ($plain.Length -ne 16) { throw 'An App password has 16 letters. Create one at https://myaccount.google.com/apppasswords' }
$project = Join-Path $PSScriptRoot '..\src\CodeMentorAI.Mvc'
@{ 'Email:Host' = 'smtp.gmail.com'; 'Email:Port' = '587'; 'Email:EnableSsl' = 'true'; 'Email:User' = $Gmail; 'Email:Password' = $plain; 'Email:From' = $Gmail } | ConvertTo-Json -Compress | dotnet user-secrets set --project $project | Out-Null
$plain = $null
'Email is set up. Restart the app, then sign up again (or sign in) to receive the confirmation email.'
