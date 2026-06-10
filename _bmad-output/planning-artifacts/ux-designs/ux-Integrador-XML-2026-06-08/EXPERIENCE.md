---
name: Integrador-XML
status: final
project_name: Integrador-XML
updated: '2026-06-08'
sources:
  - _bmad-output/planning-artifacts/prd-integrador-xml-001/prd.md
  - _bmad-output/planning-artifacts/architecture.md
  - _bmad-output/project-context.md
---

# Integrador-XML — Experience Spine

## Foundation

Desktop web SPA (≥ 1024px). React 19 + Tailwind CSS 4, componentes customizados sem biblioteca externa. `DESIGN.md` é a referência de identidade visual — este documento especifica apenas o comportamento.

Dois perfis de usuário com UIs distintas:
- **Operador:** acessa Dashboard, Upload XML, Logs do(s) seu(s) tenant(s)
- **Admin:** superset do Operador + Gestão de Tenants, Usuários e Configurações (credenciais, regras fiscais, overrides, retenção)

Single-tenant por sessão — o tenant ativo é selecionado no topbar. Usuários com acesso a múltiplos tenants trocam de tenant sem sair.

→ Mockups de tela-chave: [mockups/upload-xml.html](mockups/upload-xml.html), [mockups/logs.html](mockups/logs.html). Spine vence em conflito.

## Information Architecture

| Superfície | Rota | Perfil | Propósito |
|---|---|---|---|
| Login | `/login` | Todos | Autenticação Firebase |
| Dashboard | `/` | Operador + Admin | Resumo de status: contadores por estado, integrações recentes, tenant ativo |
| Upload XML | `/upload` | Operador + Admin | Seleção de ambiente + upload de arquivos XML |
| Logs | `/logs` | Operador + Admin | Lista de integrações com filtros; detalhe ao clicar na linha |
| Admin — Tenants | `/admin/tenants` | Admin | CRUD de tenants |
| Admin — Usuários | `/admin/users` | Admin | CRUD de usuários e grupos de acesso |
| Configurações — Credenciais | `/settings/credentials` | Admin | Credenciais Avalara por tenant/ambiente |
| Configurações — Regras Fiscais | `/settings/fiscal-rules` | Admin | Versões de regras de mapeamento por modelo |
| Configurações — Tax Codes | `/settings/tax-codes` | Admin | Overrides de código fiscal por tenant |
| Configurações — Retenção | `/settings/retention` | Admin | Política de retenção de dados |

**Sidebar — Operador:**
```
[Logo] INTEGRADOR XML
─────────────────────
MENU
  [📊] Dashboard
  [⬆️] Upload XML
  [📋] Logs
─────────────────────
[avatar] {user_name}
[→] Sair
```

**Sidebar — Admin:**
```
[Logo] INTEGRADOR XML
─────────────────────
MENU
  [📊] Dashboard
  [⬆️] Upload XML
  [📋] Logs
─────────────────────
ADMINISTRAÇÃO
  [🏢] Tenants
  [👥] Usuários
─────────────────────
CONFIGURAÇÕES
  [🔑] Credenciais
  [📐] Regras Fiscais
  [🏷️] Tax Codes
  [🗄️] Retenção
─────────────────────
[avatar] {user_name}
[→] Sair
```

**Topbar:** logo à esquerda · seletor de tenant (dropdown, visível se acesso a > 1 tenant) · env badge (SANDBOX/PRODUÇÃO) · toggle de tema (dark/light) · avatar + nome

Modal stacks: máximo 1 nível de profundidade. Confirmação de ação em produção usa `Dialog` com texto explícito sobre o risco.

## Voice and Tone

Microcopy em português brasileiro. Direto, sem jargão técnico visível ao operador.

| Do | Don't |
|---|---|
| "Selecione o ambiente antes de enviar" | "Configure o parâmetro de ambiente da requisição" |
| "2 arquivos aceitos · 1 rejeitado (acima de 10MB)" | "Erro de validação: tamanho excedido em 1 arquivo" |
| "Processando... aguarde" | "Loading..." |
| "Falha na integração. Tente reprocessar." | "HTTP 422 Unprocessable Entity" |
| "Ambiente de produção selecionado. Confirme para continuar." | "Are you sure?" |
| "Nenhuma integração encontrada para este período" | "No results" |
| "Credenciais salvas com sucesso" | "Record updated successfully" |

Mensagens de erro: orientadas à ação ("Tente reprocessar", "Verifique o arquivo e envie novamente"). Nunca expor stack traces, IDs internos ou mensagens raw da API Avalara ao operador.

Admins veem mensagens de erro com mais detalhe técnico (código de erro, modelo, versão de regra aplicada) — mas ainda em português.

## Component Patterns

Comportamental. Especificações visuais em `DESIGN.md.Components`.

| Componente | Uso | Regras comportamentais |
|---|---|---|
| Status badge | Logs, Dashboard, detalhe de integração | Sempre uma palavra (PENDING, SENT, confirmed…). Cor definida em `DESIGN.md`. Atualiza em tempo real via onSnapshot — sem refresh manual. |
| Env badge | Topbar, tela de Upload | Sempre visível. Clique no badge abre o seletor de ambiente. Trocar para produção exige confirmação em Dialog. |
| Upload zone | Upload XML | Drag-and-drop + clique para selecionar arquivos. Aceita múltiplos XMLs por upload. Validação instantânea de tamanho (> 10MB = rejeitado com badge inline). Hover e drag-over têm feedback visual. |
| Arquivo na fila | Upload XML | Card inline por arquivo: nome, tamanho, status de validação (válido/inválido) + botão de remover. Arquivos inválidos não bloqueiam os válidos. |
| Log row | Logs | Linha clicável. Expand inline ou painel lateral com detalhe. Mostra: status badge, modelo (NF-e 55 / CT-e 57), arquivo, ambiente, timestamp, usuário. |
| Log detail | Logs (expand) | Status completo com timestamps de cada transição, versão de regra aplicada, errorMessage se houver, botão "Reprocessar" para estados FAILED/rejected. |
| Confirmation dialog | Produção, ações destrutivas | Título em vermelho para produção. Texto descreve a consequência específica. Botão de confirmação em `button-danger` (produção) ou `button-primary` (ação reversível). |
| Tenant selector | Topbar | Dropdown com lista de tenants acessíveis. Tenant ativo com checkmark. Troca de tenant recarrega o estado global sem logout. |

## State Patterns

| Estado | Superfície | Tratamento |
|---|---|---|
| Carregamento inicial | Qualquer lista/tabela | Skeleton rows (3-5) correspondendo ao layout esperado. Sem spinner genérico no centro da tela. |
| Lista vazia | Logs, Tenants, Usuários | Texto central: `{typography.subheading}` + mensagem contextual. Botão de ação primária quando aplicável ("Fazer primeiro upload"). |
| Upload em progresso | Upload XML | Overlay de progresso com barra e contador (ex: "Processando 2 de 3 arquivos…"). Botão "Cancelar" disponível até envio ao Avalara. |
| Integração em tempo real | Logs | Linha atualiza badge de status sem recarregar. Transição de status tem highlight breve (200ms) na linha para chamar atenção. |
| Erro de upload | Upload XML | Toast não-destrutivo: "X arquivo(s) rejeitado(s)". Detalhes inline na fila de arquivos. Arquivos válidos continuam disponíveis para envio. |
| Erro de integração (FAILED) | Logs | Badge vermelho na linha. Detalhe mostra mensagem de erro limpa + botão "Reprocessar". Nenhum bloqueio de fluxo — outros logs continuam normais. |
| Sessão expirada | Global | Toast: "Sua sessão expirou. Fazendo login novamente." Redirect para `/login` com return URL preservada. |
| Sem acesso ao tenant | Qualquer tela | Redirect silencioso para Dashboard com toast: "Você não tem acesso a este tenant." |
| Ambiente produção ativo | Topbar | Env badge vermelho sempre visível. Faixa sutil vermelha no topo da sidebar para reforço passivo de contexto. |
| Toggle de tema | Global | Preferência salva no Firestore via `saveUserPreferences()`. Aplicada imediatamente sem reload via `data-theme` no `<html>`. |

## Interaction Primitives

**Mouse:** toda ação acessível via clique direto. Hover em log rows revela ações rápidas ("Ver detalhe", "Reprocessar"). Drag-and-drop na upload zone com fallback de clique.

**Teclado:** navegação por Tab em formulários e tabelas. `Escape` fecha dialogs e painéis laterais. `Enter` confirma diálogos. Sem atalhos de teclado globais — o produto não é power-user-first.

**Upload:** múltiplos arquivos em um único gesto (drag ou Ctrl+clique no file picker). Nenhum limite de quantidade por upload além da validação por arquivo.

**Confirmação de produção:** o usuário deve clicar explicitamente em "Confirmar" em um Dialog — nunca há ação automática em produção. O Dialog nomeia o tenant e o ambiente na mensagem.

**Reprocessamento:** botão inline no detalhe do log para estados FAILED e rejected. Não há fila de reprocessamento em lote — operação é por documento.

**Proibido:** scroll infinito (paginação em listas longas), drag-to-reorder, hover-only affordances, modal sobre modal.

## Accessibility Floor

Comportamental. Contraste visual especificado em `DESIGN.md` (dark theme: slate-100 sobre slate-900 ≥ 7:1; status badges com background sutil garantem AA).

- WCAG 2.1 AA para todas as superfícies.
- Labels explícitos em todos os inputs e selects — nunca apenas placeholder como label.
- Dialogs de confirmação anunciados via `role="dialog"` + `aria-labelledby`.
- Status badges com `aria-label` descritivo ("Status: confirmado") — cor não é o único canal de informação.
- Toast acessível via `aria-live="polite"`.
- Upload zone com `role="button"` e instruções via `aria-describedby`.
- `Tab` segue ordem de leitura em todos os formulários.
- Env badge com `aria-label="Ambiente: produção"` ou `"Ambiente: sandbox"`.

## Key Flows

### Fluxo 1 — João faz upload de XMLs de NFe (Operador, analista fiscal)

João trabalha em uma transportadora de médio porte. Todo dia útil ele recebe XMLs do ERP e precisa integrá-los no Avalara antes do fechamento do dia. Ele não tem background técnico — o sistema tem que ser óbvio.

1. João abre o Integrador XML. Já está autenticado — cai direto no Dashboard.
2. Dashboard mostra o resumo do dia: "0 pendentes · 0 falhas". O env badge no topbar mostra **SANDBOX** em verde.
3. João clica em "Upload XML" na sidebar.
4. Tela de Upload: dropzone central, env badge repetido abaixo do título. Ambiente atual é sandbox.
5. Ele arrasta 4 arquivos XML para a dropzone. Validação instantânea:
   - 3 arquivos: ✅ válidos (NFe modelo 55)
   - 1 arquivo: ❌ inválido — "arquivo.xml excede 10MB"
6. João remove o inválido, clica "Processar 3 arquivos".
7. Overlay de progresso: "Processando 1 de 3…" → "2 de 3…" → "3 de 3…"
8. **Clímax:** Redirect automático para Logs. As 3 linhas aparecem com badge PENDING → PROCESSING → SENT → **confirmed** (verde) sem João precisar recarregar. Em ~30 segundos, tudo verde. Ele fecha o laptop.

Falha: 1 integração volta FAILED. Badge vermelho aparece na linha. João clica, vê "Código de erro: 422 — documento duplicado". Clica "Reprocessar" — o sistema re-envia e a linha atualiza para SENT → confirmed.

---

### Fluxo 2 — Carlos faz onboarding de novo cliente (Admin)

Carlos é gerente de implantação interno. O cliente "Transportes Rápidos Ltda" vai ao ar na sexta-feira. Hoje é quarta.

1. Carlos abre o sistema como Admin. Sidebar mostra as seções de Administração e Configurações.
2. Admin → Tenants → "Novo Tenant". Preenche nome e CNPJ. Salva.
3. Tenant "Transportes Rápidos Ltda" criado. Carlos entra nas configurações do tenant.
4. Configurações → Credenciais. Seleciona ambiente "sandbox". Preenche `clientId` e `clientSecret`. Salva — sistema armazena clientId no Firestore, clientSecret no Secret Manager. Confirmação: "Credenciais salvas".
5. Carlos vai para Upload XML. Env badge mostra **SANDBOX**. Faz upload de um XML de teste.
6. Logs: integração vai para confirmed. ✅ Sandbox funcionando.
7. Carlos volta para Credenciais → seleciona "produção". Preenche as credenciais de produção. Salva.
8. Admin → Usuários → cria conta para João (analista do cliente), vincula ao tenant "Transportes Rápidos Ltda".
9. **Clímax:** Carlos envia link de acesso para João. Fecha o card do cliente como "Pronto para Go Live". Nenhuma linha de código foi escrita pelo cliente.

Falha em produção: Carlos tenta salvar credenciais de produção e o sistema não consegue acessar o Secret Manager. Toast: "Erro ao salvar credencial de produção. Tente novamente ou contate o suporte." Credencial de sandbox permanece intacta — a falha é isolada.
