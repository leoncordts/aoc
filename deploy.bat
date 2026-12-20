@echo off
setlocal

:: Der GitHub-Token kommt NICHT mehr in diese Datei (das Repo ist oeffentlich).
:: Einmalig als Benutzer-Umgebungsvariable setzen (neues Terminal danach oeffnen):
::   setx GH_TOKEN "dein_token"
:: Der Token braucht nur Zugriff auf dieses Repo mit "Contents: Read and write" (fine-grained).
if "%GH_TOKEN%"=="" (
  echo [FEHLER] GH_TOKEN ist nicht gesetzt.
  echo Einmalig ausfuehren:  setx GH_TOKEN "dein_token"   und dann ein neues Terminal oeffnen.
  pause
  exit /b 1
)

echo [1/3] Version wird erhoeht...
:: Erhoeht die Version in der package.json (0.0.1 -> 0.0.2)
call npm version patch --no-git-tag-version || goto :fail

echo [2/3] Frontend wird gebaut...
call npm run build || goto :fail

echo [3/3] .exe wird erstellt und zu GitHub hochgeladen...
call npx electron-builder build --win --publish always || goto :fail

echo.
echo ======================================================
echo DEPLOY ERFOLGREICH!
echo Die neue Version ist jetzt als Release auf GitHub.
echo ======================================================
pause
exit /b 0

:fail
echo.
echo [FEHLER] Deploy abgebrochen, siehe Ausgabe oben.
pause
exit /b 1
