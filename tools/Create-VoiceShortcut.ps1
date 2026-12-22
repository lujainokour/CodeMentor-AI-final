# Creates a desktop shortcut that opens CodeMentor in Chrome, ready for the voice call (blind students: press any key once it opens).
param([string]$Url = 'http://localhost:5198/pages/student/dashboard.html', [string]$Name = 'CodeMentor Voice')
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LocalAppData\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Google Chrome was not found.' }
$link = Join-Path ([Environment]::GetFolderPath('Desktop')) "$Name.lnk"
$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($link)
$s.TargetPath = $chrome; $s.Arguments = "--new-window `"$Url`""; $s.Description = 'Opens CodeMentor ready for the voice call'
$s.Hotkey = 'Ctrl+Alt+V'   # Windows shortcut key: opens the site from anywhere
$s.Save()
"Created: $link (shortcut key Ctrl+Alt+V)"
