@echo off
REM ========================================
REM Script de Limpeza Completa do Sistema
REM ========================================

echo.
echo ====================================
echo   LIMPEZA COMPLETA DO SISTEMA
echo ====================================
echo.
echo Este script vai:
echo 1. Fechar terminais PowerShell excedentes
echo 2. Matar processos Node.js orfaos
echo 3. Limpar cache do Firebase
echo 4. Liberar memoria do sistema
echo.
echo Pressione CTRL+C para cancelar ou qualquer tecla para continuar...
pause > nul

echo.
echo [1/4] Fechando terminais PowerShell excedentes...
for /f "skip=1 tokens=2" %%i in ('wmic process where "name='powershell.exe'" get ProcessId 2^>nul') do (
    if "%%i" NEQ "" if "%%i" NEQ "%PPID%" taskkill /PID %%i /F > nul 2>&1
)

echo [2/4] Encerrando processos Node.js orfaos...
taskkill /F /IM node.exe /T > nul 2>&1

echo [3/4] Limpando cache do Firebase Emulator...
if exist "%USERPROFILE%\.cache\firebase" (
    rd /s /q "%USERPROFILE%\.cache\firebase" 2>nul
)

echo [4/4] Liberando memoria...
powershell -Command "[System.GC]::Collect(); [System.GC]::WaitForPendingFinalizers()"

echo.
echo ====================================
echo   LIMPEZA CONCLUIDA!
echo ====================================
echo.
echo Status do sistema:
echo.
powershell -Command "$ps = Get-Process powershell -ErrorAction SilentlyContinue; $node = Get-Process node -ErrorAction SilentlyContinue; Write-Host 'PowerShell: ' $ps.Count ' processos'; Write-Host 'Node.js: ' $node.Count ' processos'"

echo.
pause
