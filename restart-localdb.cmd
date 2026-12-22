@echo off
rem Fixes "Something went wrong on the server" / "The database is not reachable" in development.
rem Only needed if you switch the connection string back to LocalDB; the site now uses SQL Server (Server=.).
rem Cause: LocalDB (MSSQLLocalDB) stopped and a leftover sqlservr.exe from LocalDB keeps it from starting again.
rem This stops the instance, ends only LocalDB's own leftover sqlservr.exe, starts LocalDB and checks the database.
rem No data is deleted.
echo Restarting LocalDB (MSSQLLocalDB)...
sqllocaldb stop MSSQLLocalDB -k >nul 2>&1
powershell -NoProfile -Command "Get-Process sqlservr -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\LocalDB\Binn\sqlservr.exe' } | ForEach-Object { Write-Host ('Ending leftover LocalDB process ' + $_.Id); Stop-Process -Id $_.Id -Force }"
timeout /t 2 /nobreak >nul
sqllocaldb start MSSQLLocalDB
sqlcmd -S "(localdb)\MSSQLLocalDB" -d CodeMentorAI_Mvc_Dev -E -l 60 -Q "SET NOCOUNT ON; SELECT 'Database is ready' AS Status" -h -1
if errorlevel 1 (
  echo.
  echo The database did not answer. Run this file once more, or restart Windows.
) else (
  echo.
  echo Done. Reload the page in the browser ^(no need to restart the app^).
)
pause
