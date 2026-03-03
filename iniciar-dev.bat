@echo off
REM ========================================
REM Script Otimizado para Desenvolvimento
REM ========================================

echo.
echo ====================================
echo   INTEGRADOR NFE/CTE - DEV MODE
echo ====================================
echo.

REM Verificar se ha muitos processos rodando
for /f %%i in ('powershell -Command "(Get-Process powershell -ErrorAction SilentlyContinue).Count"') do set PS_COUNT=%%i

if %PS_COUNT% GTR 5 (
    echo [AVISO] Detectados %PS_COUNT% processos PowerShell ativos!
    echo Recomenda-se executar 'limpar-sistema.bat' primeiro.
    echo.
    echo Deseja continuar mesmo assim? (S/N^)
    choice /C SN /N /M "Sua escolha: "
    if errorlevel 2 goto :fim
)

echo.
echo [1/3] Verificando dependencias...
if not exist "node_modules\" (
    echo Instalando dependencias...
    call npm install --silent
)

if not exist "functions\node_modules\" (
    echo Instalando dependencias do backend...
    cd functions
    call npm install --silent
    cd ..
)

if not exist "hosting\node_modules\" (
    echo Instalando dependencias do frontend...
    cd hosting
    call npm install --silent
    cd ..
)

echo [2/3] Parando processos antigos...
taskkill /F /IM node.exe /T > nul 2>&1

echo [3/3] Iniciando ambiente de desenvolvimento...
echo.
echo ====================================
echo   AMBIENTE INICIADO
echo ====================================
echo   Backend:  http://localhost:5001
echo   Frontend: http://localhost:3000
echo   Emulator: http://localhost:4000
echo ====================================
echo.
echo Pressione CTRL+C para encerrar
echo.

REM Usar CMD ao invés de PowerShell conforme instrucoes
cmd /c "npm run dev"

:fim
