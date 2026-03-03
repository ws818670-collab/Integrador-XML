# 🎨 Sistema de Upload XML - Diagrama Visual

## 📊 Arquitetura Completa

```
┌──────────────────────────────────────────────────────────────────────────┐
│                    INTEGRADOR FISCAL - NFe/CTe                           │
│                        Sistema de Upload XML                             │
└──────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                              USUÁRIO FINAL                                  │
│                         (Navegar + Fazer Upload)                           │
└─────────────────────────┬───────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          FRONTEND (React 18)                               │
│                          localhost:5173                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────┐        │
│  │  📁 Upload Panel                                               │        │
│  │  ═══════════════════════════════════════════════════════════   │        │
│  │  ┌──────────────────────────────────────────────────────────┐  │        │
│  │  │     📤 Drag & Drop Zone                                │  │        │
│  │  │                                                        │  │        │
│  │  │   Arraste XMLs aqui ou clique para selecionar         │  │        │
│  │  │   [🔍 Selecionar Arquivos]                            │  │        │
│  │  └──────────────────────────────────────────────────────────┘  │        │
│  │                                                                 │        │
│  │  ✅ Arquivos Selecionados (2)                                 │        │
│  │  ┌──────────────────────────────────────────────────────────┐  │        │
│  │  │ 📄 nota_001.xml    125 KB      [✕ Remove]              │  │        │
│  │  │ 📄 nota_002.xml     98 KB      [✕ Remove]              │  │        │
│  │  └──────────────────────────────────────────────────────────┘  │        │
│  └────────────────────────────────────────────────────────────────┘        │
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────┐        │
│  │  🚀 Execution Panel                                            │        │
│  │  ═══════════════════════════════════════════════════════════   │        │
│  │  Modelo: [NF-e 55 ▼]                                          │        │
│  │  [▶️ Iniciar Processamento]                                    │        │
│  │  ℹ️ Ambiente: Sandbox                                         │        │
│  └────────────────────────────────────────────────────────────────┘        │
│                                                                             │
│  ┌────────────────────────────────────────────────────────────────┐        │
│  │  📊 Logs Panel                                                 │        │
│  │  ═══════════════════════════════════════════════════════════   │        │
│  │  Total: 2 integrações                                          │        │
│  │  ┌────────────────────────────────────────────────────────────┤        │
│  │  │ ✅ nota_001 | Modelo 55 | Sucesso | 26/01/2026 10:30    │        │
│  │  │ ⏳ nota_002 | Modelo 55 | Processando | 26/01/2026 10:31│        │
│  │  └────────────────────────────────────────────────────────────┘        │
│  └────────────────────────────────────────────────────────────────┘        │
│                                                                             │
│  🔗 Components Utilizados:                                                 │
│     • XMLUploadPanel.tsx ............ Upload interface                     │
│     • ExecutionPanel.tsx ........... Controle de execução                  │
│     • LogsPanel.tsx ............... Histórico                             │
│     • App.tsx ..................... Integração geral                      │
│     • App.css ..................... Estilos                               │
│                                                                             │
│  📡 Services Utilizados:                                                   │
│     • xmlService.ts ............... Operações com XML                     │
│     • firebase-config.ts .......... Configuração Firebase                │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                  ┌─────────────────┼─────────────────┐
                  │                 │                 │
                  ▼                 ▼                 ▼
        ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
        │  Validação       │  │  Leitura Arquivo │  │ Detecção Modelo  │
        ├──────────────────┤  ├──────────────────┤  ├──────────────────┤
        │ • Extensão .xml  │  │ FileReader API   │  │ NFe → Modelo 55  │
        │ • Tamanho max    │  │ readAsText()     │  │ CTe → Modelo 57  │
        │ • Estrutura XML  │  │                  │  │                  │
        └──────────────────┘  └──────────────────┘  └──────────────────┘
                                    │
                                    ▼
                    ┌───────────────────────────────┐
                    │  Callable Function - Firebase │
                    │  processXMLManual()           │
                    └───────────────────────────────┘
                                    │
                ┌───────────────────┼───────────────────┐
                │                   │                   │
                ▼                   ▼                   ▼
    ┌─────────────────────┐ ┌──────────────────┐ ┌─────────────────┐
    │  BACKEND            │ │  INTEGRAÇÃO      │ │  LOGGING        │
    │  Cloud Functions    │ │  Avalara API     │ │  Firestore      │
    ├─────────────────────┤ ├──────────────────┤ ├─────────────────┤
    │ • Validação Auth    │ │ • Convert JSON   │ │ • Status        │
    │ • Parse XML         │ │ • Enviar Fiscal  │ │ • Timestamps    │
    │ • Conv XML → JSON   │ │ • Polling Status │ │ • Erros         │
    │ • Gerenciar Erros   │ │ • Retornar OK    │ │ • Métricas      │
    └─────────────────────┘ └──────────────────┘ └─────────────────┘
            │                        │                    │
            └────────────────────────┼────────────────────┘
                                     ▼
                    ┌───────────────────────────────┐
                    │   RESPOSTA AO CLIENTE         │
                    │  • Sucesso / Erro             │
                    │  • Integration ID             │
                    │  • Timestamp                  │
                    └───────────────────────────────┘
                                     │
                                     ▼
                    ┌───────────────────────────────┐
                    │   UPDATE INTERFACE            │
                    │  • Remove de selecionados     │
                    │  • Mostra em enviados         │
                    │  • Atualiza status logs       │
                    │  • Feedback visual            │
                    └───────────────────────────────┘
```

## 🔄 Fluxo de Dados

```
USUÁRIO SELECIONA XML
        │
        ▼
   VALIDAÇÃO
        │
        ├─ Extensão .xml? ──✗──> ❌ ERRO
        │
        ├─ Tamanho < 10MB? ──✗──> ❌ ERRO
        │
        ├─ XML válido? ──✗──> ❌ ERRO
        │
        └─ ✅ OK
           │
           ▼
   ADICIONA À LISTA
   (visual feedback)
        │
        ▼
   USUÁRIO CLICA
   "INICIAR PROCESSAMENTO"
        │
        ▼
   ENVIA PARA BACKEND
   (Cloud Function)
        │
        ├─ Validar autenticação
        ├─ Validar dados
        ├─ Parse XML
        ├─ Converter para JSON
        ├─ Enviar para Avalara
        ├─ Registrar em Firestore
        │
        ▼
   RECEBE RESPOSTA
        │
        ├─ Sucesso?
        │  ├─ ✅ SIM
        │  │  ├─ Remove selecionados
        │  │  ├─ Move para enviados
        │  │  ├─ Atualiza logs
        │  │  └─ Mostra confirmação
        │  │
        │  └─ ❌ NÃO
        │     ├─ Mostra erro
        │     ├─ Mantém na fila
        │     └─ Oferece retry
        │
        └─ FIM
```

## 🗂️ Estrutura de Pastas

```
Integrador XML NFE/
│
├── 📖 Documentação Raiz
│   ├── README-UPLOAD.md ................. Página inicial
│   ├── UPLOAD-SUMMARY.md ............... Resumo executivo
│   ├── UPLOAD-SETUP.md ................. Configuração
│   ├── UPLOAD-INDEX.md ................. Índice e navegação
│   ├── UPLOAD-IMPLEMENTATION.md ........ Técnico
│   ├── TESTE-RAPIDO.md ................. Tutorial
│   └── PREVIEW-UPLOAD.html ............. Preview visual
│
├── hosting/ (Frontend React)
│   ├── XML-UPLOAD-GUIDE.md ............. Guia do componente
│   │
│   └── src/
│       ├── components/
│       │   ├── XMLUploadPanel.tsx ....... 🆕 Upload
│       │   ├── ExecutionPanel.tsx ....... Execução
│       │   ├── LogsPanel.tsx ............ Logs
│       │   ├── CredentialsForm.tsx ...... Credenciais
│       │   └── ...
│       │
│       ├── services/
│       │   ├── xmlService.ts ............ 🆕 Serviço XML
│       │   └── ...
│       │
│       ├── firebase-config.ts .......... 🆕 Firebase
│       ├── App.tsx ..................... 🔄 Integração
│       ├── App.css ..................... 🔄 Estilos
│       └── ...
│
├── functions/ (Backend)
│   └── src/
│       └── callables/
│           ├── processXMLManual.example.ts .. 🆕 Exemplo
│           ├── processXMLManual.ts .......... (a criar)
│           └── ...
│
└── ... (outros arquivos do projeto)
```

## 📋 Components & Services

```
XMLUploadPanel.tsx
├── Props
│   ├── onFilesSelected(files: File[])
│   ├── isProcessing?: boolean
│   ├── uploadedFiles?: XMLFile[]
│   └── onRemoveFile?(fileId: string)
│
├── State
│   ├── dragActive: boolean
│   ├── selectedFiles: File[]
│   └── (gerenciado por App.tsx)
│
├── Features
│   ├── Drag & Drop
│   ├── File Picker
│   ├── Validação
│   ├── Preview
│   ├── Remoção
│   └── Feedback Visual
│
└── Events
    ├── onDragEnter
    ├── onDragLeave
    ├── onDragOver
    ├── onDrop
    ├── onFileInput
    └── onClick (buttons)


xmlService.ts
├── processXMLManual()
│   ├── Input: content, fileName, modelo
│   └── Output: { success, integrationId, message }
│
├── readXMLFile()
│   ├── Input: File
│   └── Output: string (XML content)
│
├── detectXMLModelo()
│   ├── Input: xmlContent
│   └── Output: '55' | '57' | null
│
└── isValidXML()
    ├── Input: content
    └── Output: boolean


firebase-config.ts
├── Inicializa
│   ├── app
│   ├── auth
│   ├── firestore
│   ├── storage
│   └── functions
│
└── Emuladores (dev)
    ├── connectFunctionsEmulator
    ├── connectFirestoreEmulator
    └── connectStorageEmulator
```

## 📊 Fluxo de Estados

```
┌─────────────────────────────────────────────────────────────┐
│                   UPLOAD STATE MACHINE                      │
└─────────────────────────────────────────────────────────────┘

INICIAL
  │
  ├─ Arrastar arquivo ──→ DRAG_ACTIVE
  │                            │
  │                      Solta arquivo
  │                            │
  │                            ▼
  │                      ARQUIVO_ADICIONADO
  │                            │
  ├─ Clica seleção ─────→ FILE_PICKER_OPEN
  │                            │
  │                      Seleciona arquivo
  │                            │
  │                            ▼
  │                      ARQUIVO_ADICIONADO
  │                            │
  ├──────────────────────────┘
  │
  ├─ Clica remover ──────→ ARQUIVO_REMOVIDO
  │
  ├─ Clica executar ──────→ PROCESSANDO
  │                            │
  │                      Backend processa
  │                            │
  │                    ┌───────┴───────┐
  │                    │               │
  │              SUCESSO        ERRO_PROCESSAMENTO
  │                    │               │
  │                    └───────┬───────┘
  │                            │
  │                      LISTA_ATUALIZADA
  │                            │
  └─→────────────────────→ (volta ao início)
```

## 🎯 Estados Visuais

```
┌──────────────────────────────────────┐
│  ZONE_NORMAL (padrão)               │
│  Cinza tracejado                     │
│  Fundo #f8fafc                       │
│  Cursor: pointer                     │
│  "Arraste aqui..."                  │
└──────────────────────────────────────┘
         │
         └─ Usuário passa mouse
                 │
                 ▼
┌──────────────────────────────────────┐
│  ZONE_HOVER                          │
│  Azul claro                          │
│  Fundo #eff6ff                       │
│  Cursor: pointer                     │
└──────────────────────────────────────┘
         │
         └─ Usuário arrasta
                 │
                 ▼
┌──────────────────────────────────────┐
│  ZONE_ACTIVE (dragover)              │
│  Azul borda/fundo                    │
│  Sombra azul                         │
│  "Solte aqui!"                       │
└──────────────────────────────────────┘
         │
         └─ Usuário solta
                 │
                 ▼
┌──────────────────────────────────────┐
│  FILES_LIST (selecionados)           │
│  Fundo verde (#f0fdf4)               │
│  Borda verde (#bbf7d0)               │
│  "✅ Arquivos Selecionados"         │
└──────────────────────────────────────┘
         │
         └─ Clica executar
                 │
                 ▼
┌──────────────────────────────────────┐
│  PROCESSING                          │
│  Botão ▶️ → ⏳                       │
│  "Processando..."                    │
│  Desabilitado                        │
└──────────────────────────────────────┘
         │
    ┌────┴────┐
    │          │
    ▼          ▼
 SUCCESS     ERROR
    │          │
    └────┬────┘
         │
         ▼
┌──────────────────────────────────────┐
│  UPLOADED_FILES (enviados)           │
│  Fundo azul (#f0f9ff)                │
│  Borda azul (#bae6fd)                │
│  "📦 Arquivos no Sistema"            │
│  Status: ✅ ENVIADO ou ⏳ PROCESSANDO│
└──────────────────────────────────────┘
```

## 📐 Responsive Design

```
DESKTOP (> 768px)
┌─────────────────────┬──────────────────┐
│                     │                  │
│  XMLUploadPanel     │  ExecutionPanel  │
│  (50% width)        │  (50% width)     │
│                     │                  │
└─────────────────────┴──────────────────┘
┌────────────────────────────────────────┐
│  LogsPanel (100%)                      │
└────────────────────────────────────────┘


MOBILE (< 768px)
┌────────────────────────────────────────┐
│                                        │
│      XMLUploadPanel (100%)             │
│                                        │
├────────────────────────────────────────┤
│                                        │
│      ExecutionPanel (100%)             │
│                                        │
├────────────────────────────────────────┤
│                                        │
│      LogsPanel (100%)                  │
│                                        │
└────────────────────────────────────────┘
```

---

**Versão**: 1.0.0  
**Data**: 26/01/2026  
**Status**: ✅ Completo
