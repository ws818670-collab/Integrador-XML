# 🧪 Validação: Como Testar Headers de Segurança

## ✅ Checklist Rápido (5 minutos)

### 1. Abrindo a App e Verificando Headers

```
1. Abrir https://integrador-xml.web.app
2. F12 (DevTools)
3. Aba "Network"
4. Recarregar página
5. Click em "index.html" (a primeira requisição)
6. Aba "Response Headers"
```

Você deve ver:

```
strict-transport-security: max-age=63072000; includeSubDomains; preload
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
x-xss-protection: 1; mode=block
content-security-policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; ...
referrer-policy: strict-origin-when-cross-origin
permissions-policy: geolocation=(), microphone=(), camera=()
```

✅ Se ver todos 7 headers = **SUCESSO**

---

### 2. Testar CSP (Console)

```
1. F12 → Console
2. Cole este código:
```

```javascript
const img = document.createElement('img');
img.src = 'https://attacker.com/image.jpg';
document.body.appendChild(img);
```

Resultado esperado:
```
❌ Refused to load the image 'https://attacker.com/image.jpg' 
because it violates the following Content Security Policy directive: 
"img-src 'self' data: https:".
```

✅ Se blocar do domínio não-autorizado = **SUCESSO**

---

### 3. Testar X-Frame-Options (Clickjacking)

```html
<!-- Salve como test-iframe.html -->
<html>
<body>
<h1>Tentativa de Iframe</h1>
<iframe src="https://integrador-xml.web.app" width="800" height="600"></iframe>
</body>
</html>
```

Abra em navegador:
```
Resultado esperado: iframe VAZIO (app não carrega)
❌ Mensagem do navegador: "Refused to display in a frame"

✅ Se iframe fica vazio = SUCESSO
```

---

### 4. Testar HTTPS Enforcement (HSTS)

```
1. Tente acessar http://integrador-xml.web.app (sem HTTPS)
2. Navegador redireciona automaticamente para https://
3. Verifique no Network tab: 307 Temporary Redirect

✅ Se redirecionar automaticamente = SUCESSO
```

---

### 5. Testar Rate Limiting

#### Upload (100/hr)

```bash
# Terminal - fazer múltiplos uploads
for i in {1..101}; do
  curl -X POST \
    -H "Authorization: Bearer YOUR_TOKEN" \
    -F "file=@test.xml" \
    -F "tenantId=YOUR_TENANT" \
    https://us-central1-integrador-xml.cloudfunctions.net/uploadXML
  echo "Upload $i"
done

# Na 101ª requisição:
# ❌ 429 Too Many Requests
# "You have exceeded the rate limit for this operation."

✅ Se 101º falhar = SUCESSO
```

#### Process Manual (50/hr)

```bash
# Fazer 51 processamentos em sequência
for i in {1..51}; do
  curl -X POST \
    -H "Authorization: Bearer YOUR_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"documentId":"test",...}' \
    https://us-central1-integrador-xml.cloudfunctions.net/processXMLManual

  echo "Process $i"
done

# Na 51ª:
# ❌ 429 Too Many Requests
✅ Se 51º falhar = SUCESSO
```

---

### 6. Testar Audit Logging

#### Salvar Credenciais
```
1. UI → Paste credenciais Avalara
2. Click "Salvar"
3. Abrir Firestore Console:
   https://console.firebase.google.com/project/integrador-xml/firestore
4. Collection: audit_logs
5. Procurar por documento com action = "credentials_saved"

Verificar:
✅ userId presente
✅ tenantId presente
✅ timestamp UTC
✅ environment (sandbox/production)
✅ action = "credentials_saved"
```

#### Executar em Produção
```
1. UI → Selecionar environment = "PRODUCTION"
2. Click "Processar XML"
3. Firestore → audit_logs → procurar "production_execution"

Verificar:
✅ environment = "production"
✅ timestamp da execução
✅ userId do executor
```

---

### 7. Teste de Segurança Online (Grátis)

#### SecurityHeaders.com
```
1. Abrir https://securityheaders.com
2. Colar: integrador-xml.web.app
3. Click "Scan"

Esperado:
✅ Grade A ou A+
✅ Todos 7 headers presentes
```

#### CSP Evaluator (Google)
```
1. Abrir https://csp-evaluator.withgoogle.com
2. Colar sua CSP:
   default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; ...
3. Click "Evaluate"

Esperado:
✅ Sem "Severity: HIGH" violations
⚠️ Warnings sobre 'wasm-unsafe-eval' é OK (React needs)
```

---

## 🐛 Troubleshooting

### Problema: Headers não aparecem

**Solução**:
```bash
# Verificar se firebase.json está correto
firebase deploy --only hosting

# Verificar em produção
curl -i https://integrador-xml.web.app 2>&1 | head -30
```

### Problema: CSP bloqueando recurso legítimo

**Verificar no console**:
```
Refused to load... because it violates CSP
```

**Solução**:
1. Anotar a URL do recurso
2. Abrir `firebase.json`
3. Adicionar domínio à diretiva apropriada
4. Deploy: `firebase deploy --only hosting`

**Exemplo**:
```json
"img-src": "'self' data: https: https://my-cdn.com"
```

### Problema: App não carrega em iframe

**Esperado?** Sim, se iframe é de domínio externo (X-Frame-Options: SAMEORIGIN)

**Se precisa embedar em iframe mesmo domínio**:
```json
"X-Frame-Options": "ALLOW-FROM https://integrador-xml.web.app"
```

---

## 📊 Tabela de Testes

| Teste | Como | Esperado | Status |
|-------|------|----------|--------|
| Headers presentes | DevTools Network | 7 headers | ✅ |
| CSP bloqueia externo | Console test | "Refused to load" | ✅ |
| X-Frame-Options | iframe test | iframe vazio | ✅ |
| HSTS redireciona | http:// | 307 → https:// | ✅ |
| Rate limit 100 uploads | for loop 101x | 429 na 101ª | ✅ |
| Rate limit 50 process | for loop 51x | 429 na 51ª | ✅ |
| Audit log | Firestore | entrada em audit_logs | ✅ |
| SecurityHeaders.com | Website | Grade A+ | ✅ |
| CSP Evaluator | Website | Sem violations altas | ✅ |

---

## 🎬 Cenário Completo de Teste (10 minutos)

### Step 1: Abrir App
```
https://integrador-xml.web.app
```

### Step 2: Verificar Headers
```
F12 → Network → index.html → Response Headers
✅ Ver 7 headers
```

### Step 3: Testar CSP Console
```
F12 → Console → colar:
img.src = 'https://attacker.com/img.jpg'
✅ Ver "Refused to load"
```

### Step 4: Testar Audit
```
1. Salvar credenciais Avalara
2. Abrir Firestore Console
3. audit_logs collection
✅ Ver entrada com action = "credentials_saved"
```

### Step 5: Online Scan
```
1. https://securityheaders.com
2. Colar: integrador-xml.web.app
✅ Ver Grade A+
```

---

## ✅ Resultado Final

Se todos os testes passarem:

```
🎉 SEGURANÇA VALIDADA

✅ Headers de segurança ativos
✅ CSP protegendo contra XSS
✅ Rate limiting funcionando
✅ Audit logging registrando
✅ App pronto para produção
```

---

## 💾 Salvar Resultado

Após validar, capturar screenshots:

```
1. SecurityHeaders.com resultado (A+)
2. DevTools headers (7 headers visíveis)
3. CSP Evaluator resultado (sem violations altas)
4. Firestore audit_logs (entrada visível)
```

Arquivar como evidência de compliance/hardening.

---

**Última atualização**: 12/02/2026  
**Tempo estimado de validação**: 10-15 minutos
