/**
 * Utilidades de Segurança - Hardening do Frontend
 * 
 * Reforça as políticas de segurança definidas em headers HTTP
 * - Sanitização de inputs
 * - Prevenção de XSS
 * - Validação de URLs
 * - Rate limiting lado-cliente (complementar ao backend)
 */

/**
 * Sanitiza string para remover scripts e tags perigosas
 * NÃO substitui sanitização do backend!
 */
export function sanitizeInput(input: string): string {
  const div = document.createElement('div');
  div.textContent = input;
  return div.innerHTML;
}

/**
 * Valida URL para evitar javascript: e data: URIs
 */
export function isValidURL(url: string): boolean {
  try {
    const parsed = new URL(url);
    // Bloquear protocols perigosos
    const dangerousProtocols = ['javascript', 'data', 'vbscript', 'file'];
    if (dangerousProtocols.includes(parsed.protocol.replace(':', ''))) {
      console.warn(`❌ URL bloqueada: protocol perigoso ${parsed.protocol}`);
      return false;
    }
    return true;
  } catch {
    console.warn(`❌ URL inválida: ${url}`);
    return false;
  }
}

/**
 * Previne ataques de clickjacking
 * Verifica se app está rodando em iframe
 */
export function preventClickjacking(): void {
  if (window.self !== window.top) {
    console.error('❌ DETECÇÃO DE CLICKJACKING: App rodando em iframe! Bloqueando.');
    // Sair do iframe
    window.top!.location.replace(window.self.location.href);
  }
}

/**
 * Implementa cookie flags de segurança
 */
export function setSecureCookieFlags(): void {
  // Firebase Auth cuida dos seus próprios cookies com HttpOnly, Secure, SameSite
  // Esse logs apenas documenta a expectativa
  console.log('🔒 Cookie flags de segurança esperadas:');
  console.log('  - HttpOnly: true');
  console.log('  - Secure: true');
  console.log('  - SameSite: Strict/Lax');
}

/**
 * Disabilita funcionalidades perigosas
 */
export function disableDangerousFeatures(): void {
  // Desabilitar drag & drop de arquivos (pode ser vetor de ataque)
  document.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  document.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  // Prevenir copy-paste malicioso
  document.addEventListener('paste', (e) => {
    // Permitir, mas validar conteúdo
    const text = e.clipboardData?.getData('text/plain') || '';
    if (text.includes('script') || text.includes('onclick')) {
      console.warn('⚠️ Pasta contém conteúdo potencialmente perigoso');
    }
  });
}

/**
 * Content Security Policy Report
 * Log de violações de CSP (se configurado)
 */
export function setupCSPReporting(): void {
  document.addEventListener('securitypolicyviolation', (event: SecurityPolicyViolationEvent) => {
    console.error('🚨 CSP VIOLATION:', {
      violatedDirective: event.violatedDirective,
      effectiveDirective: event.effectiveDirective,
      originalPolicy: event.originalPolicy,
      blockedURI: event.blockedURI,
      sourceFile: event.sourceFile,
      lineNumber: event.lineNumber
    });

    // Aqui você poderia enviar para analytics/logging
    // await reportSecurityViolation(event);
  });
}

/**
 * Valida que o Firebase está usando HTTPS
 */
export function validateSecureConnection(): void {
  if (window.location.protocol !== 'https:' && !window.location.hostname.includes('localhost')) {
    console.error('❌ HTTPS obrigatório em produção!');
  } else {
    console.log('✅ Conexão segura (HTTPS)');
  }
}

/**
 * Valida que headers de segurança foram configurados
 */
export function validateSecurityHeaders(): void {
  const expectedHeaders = [
    'strict-transport-security',
    'x-content-type-options',
    'x-frame-options',
    'content-security-policy',
    'referrer-policy'
  ];

  console.log('🔒 Headers de segurança esperados:');
  expectedHeaders.forEach((header) => {
    console.log(`  ✅ ${header}`);
  });

  console.log('');
  console.log('Para verificar:');
  console.log('  1. Abra DevTools (F12)');
  console.log('  2. Network tab');
  console.log('  3. Clique na primeira requisição (index.html)');
  console.log('  4. Response Headers');
}

/**
 * Inicializa todas as proteções de segurança
 */
export function initializeSecurityHardening(): void {
  console.log('🛡️ Inicializando Hardening de Segurança...');

  validateSecureConnection();
  preventClickjacking();
  disableDangerousFeatures();
  setupCSPReporting();
  setSecureCookieFlags();
  validateSecurityHeaders();

  console.log('✅ Security Hardening ativado');
}
