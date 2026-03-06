@echo off
echo Configurando permissoes para todas as Cloud Functions...
echo.

REM Lista de funções callable que precisam de permissão pública
set FUNCTIONS=createTenant avalaraAuth saveCredentialsSecurely processXMLDirect getLogs createUserSecurely linkUserToClients queryLogs

for %%F in (%FUNCTIONS%) do (
    echo.
    echo Configurando %%F...
    gcloud functions add-invoker-policy-binding %%F --project=integrador-xml --region=us-central1 --member=allUsers --quiet
)

echo.
echo ============================================
echo Todas as permissoes configuradas!
echo ============================================
pause
