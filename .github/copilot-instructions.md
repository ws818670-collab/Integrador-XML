<!-- Use this file to provide workspace-specific custom instructions to Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->

# Integrador Fiscal NFe/CTe - Instruções para Copilot

## Resumo do Projeto

Sistema de integração de documentos fiscais (NF-e modelos 55, 57 e CTe) com a plataforma Avalara Tax Compliance via Firebase Backend + React Frontend.

**Status**: ✅ MVP Completo (pronto para configuração e deploy)

## Stack Técnico

- **Backend**: Firebase Cloud Functions (Node.js 18+, TypeScript)
- **Frontend**: React 18 + Vite + TypeScript
- **Database**: Firestore (NoSQL)
- **Storage**: Cloud Storage
- **APIs Externas**: Avalara Tax Compliance (OAuth 2.0 + Fiscal Endpoints)

## Estrutura de Pastas

```
├── functions/          # Backend (Cloud Functions)
├── hosting/            # Frontend (React + Vite)
├── shared/             # Código compartilhado (types, mappings)
├── .env.sample         # Template variáveis
├── firebase.json       # Config Firebase
└── [Documentação]      # README, QUICKSTART, TECHNICAL, etc
```

## Guias de Documentação

Leia na ordem:
1. **SUMMARY.md** - Visão geral (este arquivo)
2. **QUICKSTART.md** - Setup inicial (5 min)
3. **TECHNICAL.md** - Arquitetura detalhada
4. **DATA-STRUCTURE.md** - Schema Firestore/Storage
5. **EXAMPLE-TEST.md** - Testes manuais
6. **ROADMAP.md** - Desenvolvimento futuro

## Features Principais

### Backend
- ✅ Autenticação Avalara (OAuth 2.0 + refresh token 24h)
- ✅ Processamento manual de XMLs (via Cloud Functions)
- ✅ Processamento automático (Scheduler preparado para 1h)
- ✅ Parser XML → JSON com validação
- ✅ Integração fiscal com polling de status (até 30x)
- ✅ Logging estruturado em Firestore
- ✅ Reprocessamento de falhas

### Frontend
- ✅ UI React responsiva (3 painéis principais)
- ✅ Formulário de credenciais (Client ID/Secret)
- ✅ Seleção de ambiente (sandbox/production)
- ✅ Botão de execução manual
- ✅ Painel de logs com histórico
- ✅ Indicadores visuais de status

## Próximas Tarefas

1. **Setup Firebase**
   ```bash
   firebase init
   # Selecionar seu projeto
   ```

2. **Configurar .env**
   ```bash
   cp .env.sample .env
   # Preencher com credenciais Avalara Sandbox
   ```

3. **Testar Localmente**
   ```bash
   npm install
   npm run dev
   # UI: http://localhost:3000
   # Emulator: http://localhost:4000
   ```

4. **Deploy**
   ```bash
   npm run build
   firebase deploy
   ```

## Convenções de Código

- **TypeScript**: Strict mode habilitado
- **Nomes**: camelCase para variáveis/funções, PascalCase para classes/componentes
- **Imports**: Caminhos relativos (futuro: path aliases @shared/*)
- **Comentários**: Apenas para lógica complexa, código auto-documentável
- **Componentes React**: Functional components com hooks
- **Services**: Classes com métodos assíncronos, sem estado (stateless)

## Padrões de Erro

- Avisos via `window.alert()` (futuro: modal component)
- Logs em console + Firestore
- Throws `HttpsError` em Cloud Functions
- Retry automático com polling (não throw imediato)

## Firestore Schema

### Collections
- `credentials/{uid}` - Credenciais Avalara do usuário
- `integration_logs` - Histórico de integrações
- `mapping_versions` - Versões de mapeamentos (v1.0.0+)

### Rules
- Autenticação obrigatória para read/write
- Admin-only para delete logs

## Cloud Functions Exposed

1. **healthCheck** (HTTP GET) - Health check
2. **avalaraAuth** (Callable) - Autenticar credenciais
3. **processXMLManual** (Callable) - Processar manualmente
4. **processXMLAutomatic** (Pub/Sub) - Scheduler 1h
5. **reprocessIntegration** (Callable) - Retry
6. **getLogs** (Callable) - Buscar logs

## Mapeamentos XML → JSON

Versão semântica: **v1.0.0**

Suportados:
- NFe modelo 55 (Nota Fiscal de Produto)
- CTe modelo 57 (Conhecimento de Transporte)

Arquivo: `shared/mappings/index.ts` + `functions/src/mappings.ts`

## Ambiente

- **Sandbox**: Para testes (sem custo)
- **Production**: Para documentos reais

Seleção via UI com aviso de divergência.

## Performance

- **Token Avalara**: Cache em memória (TTL 24h)
- **Polling**: 30 tentativas máximo, 2s delay
- **Build**: <2s (functions) + <2s (hosting)
- **Batch**: Preparado para múltiplos XMLs (futuro)

## Segurança

- ✅ Firestore rules restritivas
- ✅ Storage rules por usuário
- ✅ Token em memória (não persiste)
- ✅ Client Secret não gravado
- ⏳ Encryption em repouso (futuro)
- ⏳ Rate limiting (futuro)

## Troubleshooting Rápido

| Erro | Solução |
|------|---------|
| 401 Unauthorized | Validar Client ID/Secret |
| XML parse error | Validar XML com xmllint |
| Polling timeout | Aumentar maxAttempts ou delayMs |
| Firestore 403 | Verificar security rules |

Veja **TECHNICAL.md** para troubleshooting completo.

## Comando Úteis

```bash
npm install              # Instalar deps
npm run dev              # Dev mode
npm run build            # Build prod
npm run firebase:emulate # Emulator local
npm run lint             # ESLint
npm run format           # Prettier
firebase deploy          # Deploy
firebase functions:log   # Ver logs
```

## Próximas Fases (Roadmap)

Phase 2: Automação (2 semanas) - Scheduler + Email alerts
Phase 3: Robustez (2 semanas) - Retry, validação, tests
Phase 4: Scale (2 semanas) - Dashboard, multi-usuário
Phase 5: Produção (1+ semana) - Segurança, compliance

Veja **ROADMAP.md** para detalhes.

## Contatos

- **Avalara**: https://www.avalara.com.br/
- **Firebase**: https://firebase.google.com/docs
- **React**: https://react.dev

---

**Última atualização**: 13/01/2026
**Status**: ✅ MVP Pronto

