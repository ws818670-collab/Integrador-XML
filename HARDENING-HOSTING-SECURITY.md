# [P2] Hardening do Hosting - Content Security Policy (CSP) e Headers de Segurança

## 📋 Resumo

Implementação completa de hardening de segurança para o frontend React, protegendo contra:
- XSS (Cross-Site Scripting)
- Clickjacking
- Sniffing de MIME-type
- Injections
- Vazamentos de informações via headers
- CSRF (Cross-Site Request Forgery)

---

## 🔒 Headers de Segurança Implementados

### 1. Strict-Transport-Security (HSTS)
```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
```

**O que faz:**
- Força HTTPS por 2 anos (63072000 segundos)
- Inclui subdomínios
- Registra em HSTS preload list (adiciona em navegadores padrão)

**Protege contra:**
- Man-in-the-Middle (MITM)
- Downgrade attacks (SSL/TLS)

---

### 2. X-Content-Type-Options
```
X-Content-Type-Options: nosniff
```

**O que faz:**
- Previne MIME-type sniffing
- Navegador respeita `Content-Type` declarado

**Protege contra:**
- File upload exploits
- XSS via MIME sniffing
- Execução de scripts em contexto errado

---

### 3. X-Frame-Options (Anti-Clickjacking)
```
X-Frame-Options: SAMEORIGIN
```

**O que faz:**
- Permite embedding apenas do mesmo domínio
- Bloqueia todos os frames de domínios externos

**Protege contra:**
- Clickjacking (disfarçar botões perigosos)
- Phishing attacks
- Defacement

---

### 4. X-XSS-Protection
```
X-XSS-Protection: 1; mode=block
```

**O que faz:**
- Ativa XSS protection dos navegadores antigos
- Bloqueia página se XSS detectado

**Compatibilidade:**
- Navegadores modernos usam CSP
- Mantém para compatibilidade com IE/Edge antigos

---

### 5. Content-Security-Policy (CSP)
```
Content-Security-Policy: default-src 'self'; 
  script-src 'self' 'wasm-unsafe-eval'; 
  style-src 'self' 'unsafe-inline'; 
  img-src 'self' data: https:; 
  font-src 'self' data:; 
  connect-src 'self' https://firebaseio.com https://firebase.googleapis.com 
             https://api-gateway.sandbox.avalarabrasil.com.br 
             https://api-gateway.avalarabrasil.com.br; 
  frame-ancestors 'none'; 
  base-uri 'self'; 
  form-action 'self'
```

**Diretrizes Explicadas:**

| Diretiva | Valor | Por quê |
|----------|-------|---------|
| `default-src` | `'self'` | Padrão: recursos do mesmo domínio |
| `script-src` | `'self' 'wasm-unsafe-eval'` | Scripts locais + WASM (React needs) |
| `style-src` | `'self' 'unsafe-inline'` | CSS local + estilos inline (React) |
| `img-src` | `'self' data: https:` | Imagens de qualquer HTTPS seguro |
| `font-src` | `'self' data:` | Fonts locais ou data URIs |
| `connect-src` | Firebase + Avalara APIs | XMLHttpRequest/fetch para APIs |
| `frame-ancestors` | `'none'` | Previne embedding em iframes |
| `base-uri` | `'self'` | `<base>` tag apenas domínio próprio |
| `form-action` | `'self'` | Forms apenas para domínio próprio |

**Protege contra:**
- XSS (inline scripts bloqueados)
- Injections de recursos externos
- Roubo de dados via forms
- Clickjacking

---

### 6. Referrer-Policy
```
Referrer-Policy: strict-origin-when-cross-origin
```

**O que faz:**
- Envia referrer completo apenas para mesmo domain
- Envia apenas origin para domínios diferentes
- Não envia referrer para HTTP (mais inseguro)

**Protege contra:**
- Vazamento de URLs sensíveis em logs de terceiros
- Exposição de tokens em URLs

---

### 7. Permissions-Policy
```
Permissions-Policy: geolocation=(), microphone=(), camera=()
```

**O que faz:**
- Bloqueia acesso a geolocalização
- Bloqueia acesso a microfone
- Bloqueia acesso a câmera

**Protege contra:**
- Acesso não autorizado a hardware sensível
- Malware/scripts maliciosos

---

## 🛡️ Segurança no Frontend (Lado do Cliente)

### Arquivo: `hosting/src/services/securityHardening.ts`

```typescript
// Funções implementadas:

1. sanitizeInput(input)
   - Remove scripts/tags perigosas
   - Previne inline XSS

2. isValidURL(url)
   - Rejeita javascript: e data: URIs
   - Valida protocolo seguro

3. preventClickjacking()
   - Detecta se app rodando em iframe
   - Sai do iframe se não autorizado

4. disableDangerousFeatures()
   - Bloqueia drag & drop malicioso
   - Valida conteúdo de copy-paste

5. setupCSPReporting()
   - Log de violações de CSP
   - Debug de problemas de segurança

6. validateSecureConnection()
   - Força HTTPS em produção
   - Aviso em localhost/dev

7. initializeSecurityHardening()
   - Inicializa todas proteções
   - Chamado no startup do App
```

---

## 🎯 Cache Policy

### index.html (SPA entrypoint)
```
Cache-Control: no-cache, no-store, must-revalidate
```
- Browser sempre valida com servidor
- Garante código mais recente

### assets/* (bundles versionados)
```
Cache-Control: public, max-age=31536000, immutable
```
- Cache longo (1 ano)
- Versionado pelo Vite (hash no filename)
- Seguro pois nome muda a cada build

---

## 🔍 Como Verificar os Headers

### No Browser DevTools
```
1. F12 → Network tab
2. Recarregar página
3. Clicar em index.html
4. Response headers → procurar por:
   - Strict-Transport-Security
   - Content-Security-Policy
   - X-Content-Type-Options
   - etc.
```

### Via curl
```bash
curl -i https://integrador-xml.web.app

# Procurar por headers na resposta HTTP
strict-transport-security: max-age=63072000; includeSubDomains; preload
x-content-type-options: nosniff
content-security-policy: default-src 'self'; ...
```

### Via online tools
- https://securityheaders.com
- https://csp-evaluator.withgoogle.com

---

## ⚠️ CSP Violations (Debugging)

Se algum recurso não carregar e houver CSP error:

**Solução:**
1. Abrir DevTools → Console
2. Procurar por "Refused to load" ou "Refused to execute"
3. Adicionar origem em `firebase.json` → `hosting.headers[CSP].value`
4. `firebase deploy --only hosting`

**Exemplo:**
Se imagem não carregar de `https://example.com`:
```json
"img-src": "'self' data: https: https://example.com"
```

---

## 🚀 Exemplos de Ataque Prevenido

### Ataque 1: Inline XSS
```html
<!-- Tentativa de atacante -->
<button onclick="alert('hacked')">Click</button>

CSP bloqueia automaticamente:
❌ 'unsafe-inline' não está em script-src
Errado no console: "Refused to execute inline event handler"
```

### Ataque 2: Injeção de Script Externo
```html
<!-- Tentativa de atacante -->
<script src="https://attacker.com/malware.js"></script>

CSP bloqueia:
❌ https://attacker.com não está em script-src
Erro no console: "Refused to load the script 'https://attacker.com/malware.js'"
```

### Ataque 3: Clickjacking
```html
<!-- Atacante tenta usar sua app em iframe -->
<iframe src="https://integrador-xml.web.app"></iframe>

Header X-Frame-Options: SAMEORIGIN bloqueia:
❌ Frame rejeitado pelo navegador
```

### Ataque 4: Roubo de Referrer
```html
<!-- Link para site malicioso (usuário clica) -->
<a href="https://attacker.com">Link</a>

Referrer-Policy strict-origin-when-cross-origin envia:
✅ Apenas origin (https://integrador-xml.web.app)
❌ Nunca envia URL completa com tokens
```

---

## 📊 Comparação: Antes vs Depois

### Antes
```
❌ Sem HSTS
❌ MIME sniffing possível
❌ Pode ser inserido em iframe
❌ XSS via inline scripts
❌ URLs completas expostas em referrer
❌ Scripts de domínios arbitrários carregados
```

### Depois
```
✅ HSTS por 2 anos
✅ Navegador respeita Content-Type
✅ Protegido contra clickjacking
✅ CSP rejeita inline scripts
✅ Referrer minimizado
✅ Apenas scripts autorizados carregam
```

---

## 🔐 Checklist de Segurança

- [x] HSTS ativado
- [x] X-Content-Type-Options: nosniff
- [x] X-Frame-Options: SAMEORIGIN
- [x] X-XSS-Protection habilitado
- [x] CSP configurada (não nível máximo para manter React funcionando)
- [x] Referrer-Policy restritiva
- [x] Permissions-Policy bloqueando hardware
- [x] Cache bom para index.html (assets imutáveis)
- [x] HTTPS obrigatório (Firebase Hosting)
- [x] Sanitização de inputs no frontend
- [x] Validação de URLs
- [x] CSP reporting/debugging

---

## 🛠️ Manutenção

### Se adicionar novo recurso externo
1. Validar se já está em CSP
2. Se não, adicionar em `firebase.json`
3. Testar em http://localhost:3000 (dev)
4. Deploy: `firebase deploy --only hosting`

### Exemplo: Adicionar Google Analytics
```json
"script-src": "'self' 'wasm-unsafe-eval' https://www.googletagmanager.com",
"connect-src": "'self' https://firebaseio.com ... https://www.google-analytics.com"
```

---

## 📚 Referências

- [OWASP CSP Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)
- [MDN Content-Security-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy)
- [Security Headers](https://securityheaders.com)
- [CSP Evaluator](https://csp-evaluator.withgoogle.com)

---

## ✅ Deploy Status

✅ firebase.json atualizado com headers
✅ securityHardening.ts implementado
✅ App.tsx inicializa hardening
✅ Build bem-sucedido
✅ Deploy em produção

**URL**: https://integrador-xml.web.app
**Data**: 12/02/2026

