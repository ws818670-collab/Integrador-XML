@echo off
echo Configurando permissoes de invocacao para Cloud Functions...
echo.

REM Configurar projeto
gcloud config set project integrador-xml

echo.
echo Adicionando permissao publica para createTenant...
gcloud functions add-iam-policy-binding createTenant ^
  --region=us-central1 ^
  --member=allUsers ^
  --role=roles/cloudfunctions.invoker ^
  --gen2

echo.
echo Verificando permissoes...
gcloud functions get-iam-policy createTenant --region=us-central1 --gen2

echo.
echo Concluido!
pause
