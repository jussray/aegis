@echo off
setlocal
set "AEGIS_HOME=%LOCALAPPDATA%\AegisWorkspace"
if not exist "%AEGIS_HOME%" mkdir "%AEGIS_HOME%" || goto :failed
if exist "%AEGIS_HOME%\Launch-Aegis.cmd" (
  echo Aegis launcher already exists. No files replaced.
  pause
  exit /b 1
)
copy /-y "%~dp0Launch-Aegis.cmd" "%AEGIS_HOME%\Launch-Aegis.cmd" >nul || goto :failed
powershell.exe -NoProfile -Command "$p=Join-Path ([Environment]::GetFolderPath('Programs')) 'Aegis Security Workspace.lnk'; if(Test-Path -LiteralPath $p){throw 'Shortcut already exists; not replacing'}; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($p); $s.TargetPath=Join-Path $env:AEGIS_HOME 'Launch-Aegis.cmd'; $s.WorkingDirectory=$env:AEGIS_HOME; $s.Description='Aegis cloud security workspace'; $s.Save(); if(-not(Test-Path -LiteralPath $p)){throw 'Shortcut not created'}" || goto :failed
echo Aegis installed. Open Aegis Security Workspace from Start.
pause
exit /b 0
:failed
echo Installation incomplete. No existing files were intentionally removed.
pause
exit /b 1
