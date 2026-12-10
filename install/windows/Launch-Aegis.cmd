@echo off
setlocal
set "AEGIS_URL=https://www.aegis.jussco.company/"
for %%B in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe") do (
  if exist "%%~B" (start "" "%%~B" --app="%AEGIS_URL%" & exit /b)
)
start "" "%AEGIS_URL%"
