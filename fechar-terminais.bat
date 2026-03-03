@echo off
REM ========================================
REM Script para Fechar Terminais Excedentes
REM ========================================

echo.
echo [AVISO] Este script fechara todos os terminais PowerShell
echo exceto o terminal atual.
echo.
echo Pressione CTRL+C para cancelar ou qualquer tecla para continuar...
pause > nul

echo.
echo Fechando terminais PowerShell excedentes...

REM Fechar todos os PowerShell exceto o processo atual
for /f "skip=1 tokens=2" %%i in ('wmic process where "name='powershell.exe' and ProcessId!=%PPID%" get ProcessId') do (
    if "%%i" NEQ "" taskkill /PID %%i /F > nul 2>&1
)

echo.
echo [OK] Terminais fechados com sucesso!
echo.
echo Terminais PowerShell restantes:
powershell -Command "Get-Process powershell -ErrorAction SilentlyContinue | Measure-Object | Select-Object -ExpandProperty Count"

echo.
pause
