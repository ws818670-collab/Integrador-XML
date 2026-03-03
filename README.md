# Integrador Fiscal NFe/CTe com Tax Compliance

Sistema de integração de notas fiscais (NFe modelos 55, 57 e CTe) com a plataforma Avalara Tax Compliance.

## Estrutura do Projeto

- **functions/**: Firebase Cloud Functions (Node.js + TypeScript)
  - Autenticação no Avalara Tax Compliance (OAuth 2.0 com token refresh)
  - Parser XML → JSON conforme mapeamentos versionados
  - Pipeline de integração com polling de status
  - Agendamento automático a cada 1h (pronto para ativar)
  - Logging estruturado no Firestore
  - Reprocessamento automático de falhas

- **hosting/**: Interface React (Vite + TypeScript)
  - Tela principal com layout responsivo
  - Formulário de credenciais (client_id/secret) com toggle de visibilidade
  - Seleção de ambiente (sandbox/production) com aviso e confirmação de divergências
  - Painel de logs com status em tempo real (sucesso/falha/processando)
  - Ação de reprocessamento para integrações falhadas
  - Indicadores visuais de ambiente ativo

- **shared/**: Código compartilhado
  - Tipos e Interfaces (TypeScript)
  - Mapeamentos XML → JSON versionados semanticamente (1.0.0)

## Instalação e Configuração

### 1. Clonar dependências

```bash
npm install
```

Instala deps do monorepo raiz + workspaces (functions + hosting).

### 2. Configurar variáveis de ambiente

```bash
cp .env.sample .env
```

Preencher em `.env`:
- `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, etc.
- `AVALARA_SANDBOX_CLIENT_ID`, `AVALARA_SANDBOX_CLIENT_SECRET`
- `AVALARA_PROD_CLIENT_ID`, `AVALARA_PROD_CLIENT_SECRET`

Atualizar `firebase.json` com seu `project_id`.

### 3. Configurar Firebase (primeira vez)

```bash
firebase init
```

Selecionar: Firestore, Storage, Functions, Hosting.

## Desenvolvimento

### Rodar em paralelo (Functions + React dev server)

```bash
npm run dev
```

### Rodar Firebase Emulator

```bash
npm run firebase:emulate
```

Emula Functions, Firestore e Storage localmente na porta 5001 (functions).

## Build

```bash
npm run build
```

Compila TypeScript e Vite para:
- `functions/dist/`
- `hosting/dist/`

## Lint e Format

```bash
npm run lint
npm run format
```

## Deploy para Production

```bash
firebase deploy
```

Faz deploy de Functions, Firestore rules, Storage rules e Hosting.

## Fluxo de Funcionamento

### Manual (via UI)

1. Usuário configura credenciais (client_id/secret) → seleciona ambiente
2. Clica "Executar Agora" para modelo 55 ou 57
3. Sistema:
   - Verifica divergência de ambiente (sandbox/prod)
   - Lê XML da pasta (Storage)
   - Valida estrutura XML
   - Converte para JSON (mapeamento v1.0.0)
   - Autentica no Avalara (refresh token se expirado)
   - Envia documento ao endpoint fiscal
   - **Polling de status** (até 30 tentativas, a cada 2s)
   - Grava resultado (sucesso/falha) no Firestore
4. UI exibe log com status, integrationId e erro (se houver)
5. Se falhar, usuário pode reprocessar via botão "Reprocessar"

### Automático (Scheduler - 1h)

- Cloud Tasks/Scheduler roda a cada 60 minutos
- Lê XMLs pendentes de ambas as pastas (55, 57)
- Processa igual ao fluxo manual
- Registra tudo em logs
- **Email de alerta**: pausado por ora (a implementar)

## Autenticação Avalara

### Endpoints

| Ambiente | Endpoint |
|----------|----------|
| **Sandbox - Auth** | `https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token` |
| **Prod - Auth** | `https://api-gateway.avalarabrasil.com.br/oauth/token` |
| **Sandbox - Envio** | `https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe` |
| **Prod - Envio** | `https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe` |
| **Polling** | `https://api-taxcompliance.avalarabrasil.com.br/v2/integration/{id}` |

### Flow

1. Obter `access_token` via `client_credentials` grant → válido por 24h
2. Refresh automático ao expirar (com 5 min de margem)
3. Injetar header: `Authorization: Bearer {access_token}`

## Mapeamentos XML → JSON

Armazenados em `shared/mappings/` e sincronizados em `functions/src/mappings.ts`:

- **NFe 55** (v1.0.0): IDE, Emitente, Destinatário, itens fiscais
- **CTe 57** (v1.0.0): IDE, Emitente, conhecimento de transporte

Evolução futura: criar schema refinado campo-a-campo com validações.

## Firestore Collections

| Collection | Uso |
|------------|-----|
| `credentials/{uid}` | Armazena credenciais do usuário (client_id, environment) |
| `integration_logs` | Histórico de integrações (status, arquivo, erro) |
| `mapping_versions` | Versões de mapeamentos (1.0.0, 1.1.0, etc.) |

### Firestore Rules

- `credentials`: read/write apenas para usuario autenticado
- `integration_logs`: read/write para usuario autenticado
- `mapping_versions`: read público, write apenas admin

## Storage Folders

- `nfe-55/`: XMLs de NF-e modelo 55
- `nfe-57/`: XMLs de CTe / NF-e modelo 57

Regras: read/write apenas para usuario autenticado.

## Próximas Etapas

- [ ] Implementar email alerts (Firebase Extensions + SendGrid/Mailgun)
- [ ] Refinar parser XML → JSON campo-a-campo
- [ ] Testes unitários (Jest) e E2E (Cypress)
- [ ] Histórico de tentativas e retry exponencial
- [ ] Dashboard de saúde (gráficos, métricas)
- [ ] Suporte a outros modelos (65 - NFC-e, 1B - CT-e OS)
- [ ] Sincronização de mappings com versionamento no Firestore

## Stack Técnico

- **Backend**: Firebase Functions (Node.js 18+) + Firestore + Storage
- **Frontend**: React 18 + Vite + TypeScript
- **Linguagem**: TypeScript (functions + hosting)
- **HTTP**: Axios (client HTTP)
- **XML**: xml2js (parse)
- **Lint**: ESLint + Prettier
- **Build**: TypeScript Compiler + Vite

## Licença

Uso interno - Integrador XML NFe/CTe.


