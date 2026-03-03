# Quick Start - Integrador Fiscal NFe/CTe

## Setup Inicial (5 min)

### 1. Instalar Dependências

```bash
npm install
```

Instala tudo automaticamente (monorepo + workspaces).

### 2. Configurar Firebase

```bash
npm install -g firebase-cli
firebase login
firebase init
```

Selecionar:
- ✅ Firestore Database
- ✅ Cloud Storage
- ✅ Cloud Functions
- ✅ Hosting

### 3. Criar .env

```bash
cp .env.sample .env
```

Preencher:

```env
# Firebase (obter do firebase console)
FIREBASE_PROJECT_ID=seu-projeto
FIREBASE_API_KEY=sua-chave
FIREBASE_AUTH_DOMAIN=seu-projeto.firebaseapp.com
FIREBASE_DATABASE_URL=https://seu-projeto.firebaseio.com
FIREBASE_STORAGE_BUCKET=seu-projeto.appspot.com
FIREBASE_MESSAGING_SENDER_ID=seu-sender-id
FIREBASE_APP_ID=seu-app-id

# Avalara Sandbox (para testes)
AVALARA_SANDBOX_CLIENT_ID=seu-sandbox-id
AVALARA_SANDBOX_CLIENT_SECRET=seu-sandbox-secret

# Avalara Production (depois)
AVALARA_PROD_CLIENT_ID=seu-prod-id
AVALARA_PROD_CLIENT_SECRET=seu-prod-secret

NODE_ENV=development
```

### 4. Atualizar firebase.json

```json
{
  "projects": {
    "default": "seu-projeto-id"
  },
  ...
}
```

## Desenvolvimento Local

### Rodar Tudo

```bash
npm run dev
```

Abre:
- React dev server: http://localhost:3000
- Firebase Emulator: http://localhost:4000
- Functions: http://localhost:5001

### Apenas Firebase Emulator

```bash
npm run firebase:emulate
```

### Build

```bash
npm run build
```

Compila `functions/dist/` e `hosting/dist/`.

## Primeiro Teste Manual

### 1. Preparar XML

Copiar arquivo NFe válido (modelo 55 ou 57) para:
- `functions/test-data/nfe-55/seu-arquivo.xml` (modelo 55)
- `functions/test-data/nfe-57/seu-arquivo.xml` (modelo 57)

### 2. Abrir UI

```
http://localhost:3000
```

### 3. Preencher Credenciais

1. **Client ID**: Cole seu Avalara Sandbox Client ID
2. **Client Secret**: Cole seu Avalara Sandbox Client Secret
3. **Ambiente**: Selecione "Sandbox (Teste)"
4. Clique "Salvar Credenciais"

### 4. Executar Integração

1. **Modelo**: Selecione "NFe 55" (ou 57)
2. Clique "▶️ Executar Agora"
3. Espere processing (⏳)
4. Se sucesso (✅): vê integrationId e status
5. Se erro (❌): vê mensagem de erro

### 5. Ver Logs

Todos os testes aparecem em "Histórico de Integrações" com:
- Status (✅/❌/⏳)
- Nome do arquivo
- Data
- Ação de reprocessamento (se falhar)

## Estrutura de Pastas

```
.
├── functions/           # Cloud Functions (Node.js + TypeScript)
│   ├── src/
│   │   ├── index.ts     # Funções exportadas
│   │   ├── types.ts     # Interfaces TypeScript
│   │   ├── mappings.ts  # XML → JSON mappings
│   │   └── services/
│   │       ├── avalaraTokenManager.ts
│   │       ├── avalaraFiscalService.ts
│   │       ├── xmlToJsonConverter.ts
│   │       ├── integrationLogManager.ts
│   │       └── storageService.ts
│   ├── dist/            # Build output
│   ├── package.json
│   └── tsconfig.json
│
├── hosting/             # React UI (Vite)
│   ├── src/
│   │   ├── App.tsx      # Componente principal
│   │   ├── main.tsx     # Entry point
│   │   ├── index.css    # Reset CSS
│   │   ├── App.css      # Estilos
│   │   ├── components/
│   │   │   ├── CredentialsForm.tsx
│   │   │   ├── ExecutionPanel.tsx
│   │   │   └── LogsPanel.tsx
│   │   ├── services/    # Clients HTTP (futuro)
│   │   ├── types/       # Tipos compartilhados
│   │   └── styles/      # CSS modular
│   ├── dist/            # Build output
│   ├── vite.config.ts
│   ├── package.json
│   └── tsconfig.json
│
├── shared/              # Código compartilhado
│   ├── types/
│   │   └── index.ts     # Interfaces globais
│   └── mappings/
│       └── index.ts     # Mapeamentos XML → JSON
│
├── package.json         # Monorepo workspace
├── firebase.json        # Config Firebase
├── firestore.rules      # Regras Firestore
├── firestore.indexes.json
├── storage.rules        # Regras Storage
├── .env.sample          # Template variáveis
├── .gitignore
├── README.md            # Documentação
└── TECHNICAL.md         # Técnico (você está aqui)
```

## Comandos Úteis

```bash
# Instalar deps
npm install

# Dev (Functions + React)
npm run dev

# Emulator Firebase
npm run firebase:emulate

# Build
npm run build

# Lint
npm run lint

# Format
npm run format

# Deploy (production)
firebase deploy

# Ver logs das functions
firebase functions:log

# Testar autenticação
curl -X POST https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token \
  -d "grant_type=client_credentials&client_id=YOUR_ID&client_secret=YOUR_SECRET"
```

## Próximas Implementações

1. **Email Alerts**
   - SendGrid ou Firebase Extensions
   - Alerta ao admin se 5+ falhas em 1h

2. **Refinamento de Parser XML → JSON**
   - Extrair campo-a-campo conforme schema
   - Validações de tipo/formato
   - Tratamento de namespaces

3. **Testes**
   - Unit (Jest)
   - E2E (Cypress)
   - Fixtures de XML real

4. **Dashboard de Saúde**
   - Métricas de integração
   - Gráficos de sucesso/falha
   - Tempo médio de processamento

5. **Suporte a Mais Modelos**
   - NFC-e (modelo 65)
   - CT-e OS (modelo 1B)
   - MDF-e (modelo 58)

## Troubleshooting

### Error: "Could not find Firebase config"
```bash
firebase init
# Selecionar seu projeto
```

### Error: "401 Unauthorized" ao enviar
- Verificar Client ID/Secret em `.env`
- Validar em: https://www.avalara.com.br/ (dashboard)

### Error: "XML parse error"
- Validar XML offline: `xmllint seu-arquivo.xml`
- Checar encoding UTF-8 sem BOM

### Emulator não inicia
```bash
firebase emulators:start --only functions,firestore,storage
```

### Limpar dados Emulator
```bash
rm -rf .firebase/
firebase emulators:start
```

## Suporte

Documentação detalhada em `TECHNICAL.md`.

Para dúvidas: `README.md` e `TECHNICAL.md`.
