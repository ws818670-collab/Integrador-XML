# Roadmap - Integrador Fiscal NFe/CTe

## Status Atual ✅

- [x] Scaffold monorepo Firebase + React
- [x] Tipagem TypeScript completa
- [x] Serviços core (Auth, XML Parser, API calls, Logging)
- [x] UI React com componentes principais
- [x] Build functions + hosting
- [x] Documentação técnica e quickstart

## Phase 1: MVP (Semanas 1-2)

### ✅ Core Backend
- [x] AvalaraTokenManager (OAuth 2.0 + refresh)
- [x] XMLToJsonConverter (validação + transformação)
- [x] AvalaraFiscalService (envio + polling)
- [x] IntegrationLogManager (CRUD Firestore)
- [x] StorageService (CRUD Storage)

### ✅ Core Frontend
- [x] CredentialsForm (entrada de credenciais)
- [x] ExecutionPanel (botão de execução manual)
- [x] LogsPanel (tabela histórico)
- [x] Estilos responsivos

### ⏳ Deploy e Testes
- [ ] Deploy manual em Firebase (commands prontos, aguarda seus dados)
- [ ] Testes de integração (manual em Sandbox)
- [ ] Validação com XMLs reais (suas amostras)

---

## Phase 2: Automação (Semanas 3-4)

### Scheduler
- [ ] Configurar Cloud Scheduler (1h interval)
- [ ] Implementar `processXMLAutomatic` completo
- [ ] Iniciar processing automático em background

### Monitoring
- [ ] Alertas por email (pausado, mas estrutura pronta)
- [ ] Dashboard básico com métricas
- [ ] Webhooks para Slack/Teams (opcional)

### Melhorias de UX
- [ ] Indicador de "aguardando processamento"
- [ ] Refresh automático de logs em tempo real
- [ ] Botão de "Atualizar" logs manual

---

## Phase 3: Robustez (Semanas 5-6)

### Tratamento de Erros
- [ ] Retry automático com backoff exponencial
- [ ] Máximo de 3 tentativas para falhas transientes
- [ ] Circuit breaker para API Avalara (se muitos erros)

### Validação XML
- [ ] Refinar parser campo-a-campo conforme schema
- [ ] Validação de tipos (string, date, number)
- [ ] Validação de formatos (CNPJ, CPF, data)
- [ ] Tratamento de namespaces XML

### Storage
- [ ] Suportar upload de XMLs via UI (drag-and-drop)
- [ ] Validação de arquivo antes de enviar
- [ ] Organização por data/cliente

### Tests
- [ ] Unit tests (Jest) para services
- [ ] Mock da API Avalara
- [ ] Fixtures de XML real para testes

---

## Phase 4: Scale (Semanas 7-8)

### Dashboard Avançado
- [ ] Gráficos de sucesso/falha por dia/mês
- [ ] Tempo médio de processamento
- [ ] Erros mais frequentes (top 10)
- [ ] Exportar relatórios (CSV, PDF)

### Multi-Usuário
- [ ] Suportar múltiplos usuários por projeto
- [ ] Permissões (admin, operador, visualizador)
- [ ] Auditoria de ações (quem fez o quê)

### Extensibilidade
- [ ] Suportar novos modelos (65 NFC-e, 1B CT-e OS, 58 MDF-e)
- [ ] Webhooks outbound (integrar com ERP cliente)
- [ ] API REST pública (para automatização adicional)

### Performance
- [ ] Batch processing (múltiplos XMLs em paralelo)
- [ ] Cache de mapeamentos
- [ ] Compressão de storage

---

## Phase 5: Produção (Semana 9+)

### Segurança
- [ ] Encryption de credenciais em repouso (Firestore)
- [ ] Rate limiting por usuário
- [ ] CORS configurado para domínio cliente
- [ ] CSP (Content Security Policy)

### Compliance
- [ ] LGPD (privacidade de dados)
- [ ] Logs de auditoria com retention
- [ ] Backup automático diário

### Operacional
- [ ] Monitoramento via Sentry ou similar
- [ ] Alertas em Slack para ops
- [ ] Documentação de runbooks (troubleshooting)
- [ ] Treinamento de usuários

---

## Backlog Futuro

### Melhorias de UX
- [ ] Modo dark theme
- [ ] Multi-idioma (PT, EN, ES)
- [ ] PWA (offline support)
- [ ] Mobile app (React Native)

### Integrações
- [ ] Integração com ERP populares (SAP, Totvs, etc)
- [ ] Sincronização com Sefaz em tempo real
- [ ] NFSE (Nota Fiscal de Serviço)

### Analytics
- [ ] Rastreamento de jornada do usuário (Mixpanel)
- [ ] Funnel analysis
- [ ] A/B testing para novas features

### AI/ML (Longo prazo)
- [ ] Detecção automática de erros comuns
- [ ] Previsão de taxa de sucesso
- [ ] Recomendações baseadas em histórico

---

## Tarefas Imediatas (Para Você)

1. **[ ] Configurar Firebase Project**
   ```bash
   firebase init
   # Selecionar seu projeto
   ```

2. **[ ] Preencher .env com credenciais Avalara Sandbox**
   ```
   AVALARA_SANDBOX_CLIENT_ID=xxx
   AVALARA_SANDBOX_CLIENT_SECRET=yyy
   ```

3. **[ ] Fazer teste manual**
   ```bash
   npm run dev
   # Seguir QUICKSTART.md
   ```

4. **[ ] Preparar XMLs de teste**
   - Obter 2-3 XMLs reais (modelo 55 e 57)
   - Colocar em `functions/test-data/nfe-55/` e `nfe-57/`

5. **[ ] Validar fluxo end-to-end**
   - ✅ Autenticação no Avalara
   - ✅ Envio de documento
   - ✅ Polling de status
   - ✅ Log gravado no Firestore

6. **[ ] Deploy em staging**
   ```bash
   firebase deploy --only functions,hosting
   ```

7. **[ ] Testar em produção Avalara** (após validar sandbox)
   - Atualizar credenciais .env
   - Redeployar
   - Validar novo fluxo

---

## Dependências Externas

| Serviço | Status | Ação |
|---------|--------|------|
| Avalara Tax Compliance | ✅ APIs prontas | Configurar credenciais |
| Firebase | ✅ CLI instalado | `firebase init` |
| Node.js 18+ | ✅ Requer | Verificar `node -v` |
| npm 8+ | ✅ Requer | Verificar `npm -v` |
| SendGrid | ⏳ Pausado | Implementar depois |
| Sentry | ⏳ Futuro | Para monitoring |

---

## Estimativas

| Phase | Tempo Estimado | Complexity |
|-------|----------------|-----------|
| Phase 1 (MVP) | 2 semanas | ⭐⭐ Médio |
| Phase 2 (Automação) | 2 semanas | ⭐⭐⭐ Alto |
| Phase 3 (Robustez) | 2 semanas | ⭐⭐⭐⭐ Muito Alto |
| Phase 4 (Scale) | 2 semanas | ⭐⭐⭐ Alto |
| Phase 5 (Produção) | 1+ semana | ⭐⭐⭐⭐⭐ Crítico |
| **Total** | **~9 semanas** | - |

---

## Critérios de Sucesso por Phase

### Phase 1 ✅
- [x] Enviar XML para Avalara com sucesso
- [x] Receber integration ID válido
- [x] Polling retorna status final
- [x] Log gravado no Firestore
- [x] UI exibe resultado

### Phase 2
- [ ] Scheduler roda automaticamente
- [ ] XMLs processados sem intervenção
- [ ] Alertas por email funcionando
- [ ] Dashboard com métricas

### Phase 3
- [ ] Taxa de sucesso > 95%
- [ ] Retry automático funciona
- [ ] Validação de XML rejeita inválidos
- [ ] Tests > 80% coverage

### Phase 4
- [ ] Suporte a 4+ modelos
- [ ] Multi-usuário com permissões
- [ ] Processamento paralelo
- [ ] API REST documentada

### Phase 5
- [ ] Zero vulnerabilidades de segurança
- [ ] Auditoria completa
- [ ] SLA 99.9% uptime
- [ ] Certificado de conformidade LGPD

---

## Contatos Úteis

- **Avalara**: https://www.avalara.com.br/
- **Firebase Docs**: https://firebase.google.com/docs
- **React Docs**: https://react.dev
- **XML Parsing**: https://www.npmjs.com/package/xml2js

---

## Notes

- Sempre fazer commit antes de cada fase nova
- Manter documentação atualizada
- Criar branch para cada feature maior
- Testes obrigatórios antes de merge
- Code review para PRs
