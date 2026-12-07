@echo off
cd /d "C:\Users\Usuario\Desktop\jobhunter-ai-v1.2.1\jobhunter-ai" || exit /b 1

echo ======================================== >> "logs\jobhunter-daily.log"
echo Inicio: %date% %time% >> "logs\jobhunter-daily.log"

call "C:\Program Files\nodejs\npm.cmd" run linkedin:full >> "logs\jobhunter-daily.log" 2>&1

set "RESULT=%errorlevel%"
echo Fin: %date% %time% - Codigo: %RESULT% >> "logs\jobhunter-daily.log"

exit /b %RESULT%
