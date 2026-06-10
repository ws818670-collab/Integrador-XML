---
name: Integrador-XML
status: final
project_name: Integrador-XML
updated: '2026-06-08'
colors:
  # === Dark theme (padrão) ===
  background: '#0F172A'
  background-raised: '#1E293B'
  background-sunken: '#0B1120'
  foreground: '#F1F5F9'
  foreground-muted: '#94A3B8'
  border: '#334155'
  # Ação primária
  primary: '#3B82F6'
  primary-foreground: '#FFFFFF'
  primary-hover: '#2563EB'
  primary-subtle: '#1E3A5F'
  # === Light theme (aplicado via data-theme="light") ===
  background-light: '#F8FAFC'
  background-raised-light: '#FFFFFF'
  background-sunken-light: '#F1F5F9'
  foreground-light: '#0F172A'
  foreground-muted-light: '#64748B'
  border-light: '#E2E8F0'
  primary-subtle-light: '#EFF6FF'
  # === Status de integração — cores semânticas fixas ===
  status-pending: '#F59E0B'
  status-pending-bg: '#1C1407'
  status-processing: '#3B82F6'
  status-processing-bg: '#0C1B3F'
  status-sent: '#8B5CF6'
  status-sent-bg: '#1A0D33'
  status-confirmed: '#10B981'
  status-confirmed-bg: '#061A10'
  status-rejected: '#EF4444'
  status-rejected-bg: '#1F0707'
  status-failed: '#EF4444'
  status-failed-bg: '#1F0707'
  # === Indicadores de ambiente — distinção crítica ===
  env-production: '#EF4444'
  env-production-bg: '#1F0707'
  env-production-border: '#7F1D1D'
  env-sandbox: '#10B981'
  env-sandbox-bg: '#061A10'
  env-sandbox-border: '#065F46'
typography:
  font-family: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
  font-mono: "'JetBrains Mono', 'Fira Code', monospace"
  display:
    fontFamily: "'Inter', sans-serif"
    fontSize: '24px'
    fontWeight: '600'
    lineHeight: '1.25'
    letterSpacing: '-0.02em'
  heading:
    fontSize: '18px'
    fontWeight: '600'
    lineHeight: '1.3'
  subheading:
    fontSize: '12px'
    fontWeight: '600'
    lineHeight: '1.4'
    letterSpacing: '0.08em'
    textTransform: 'uppercase'
  body:
    fontSize: '14px'
    fontWeight: '400'
    lineHeight: '1.5'
  small:
    fontSize: '12px'
    fontWeight: '400'
    lineHeight: '1.4'
  mono:
    fontFamily: "{typography.font-mono}"
    fontSize: '13px'
    fontWeight: '400'
    lineHeight: '1.5'
rounded:
  sm: '4px'
  md: '6px'
  lg: '8px'
  xl: '12px'
  full: '9999px'
spacing:
  sidebar-width: '240px'
  topbar-height: '56px'
  content-max-width: '1200px'
  panel-padding: '24px'
  card-padding: '16px'
components:
  button-primary:
    background: '{colors.primary}'
    foreground: '{colors.primary-foreground}'
    hover-background: '{colors.primary-hover}'
    radius: '{rounded.md}'
    padding: '8px 16px'
    font-weight: '500'
    font-size: '14px'
  button-danger:
    background: '{colors.status-failed}'
    foreground: '#FFFFFF'
    hover-background: '#DC2626'
    radius: '{rounded.md}'
    padding: '8px 16px'
    font-weight: '500'
  button-ghost:
    background: 'transparent'
    foreground: '{colors.foreground-muted}'
    hover-background: '{colors.background-raised}'
    radius: '{rounded.md}'
    padding: '8px 16px'
  status-badge:
    radius: '{rounded.full}'
    padding: '2px 10px'
    font-size: '12px'
    font-weight: '500'
  env-badge:
    radius: '{rounded.full}'
    padding: '3px 10px'
    font-size: '11px'
    font-weight: '600'
    letterSpacing: '0.05em'
    textTransform: 'uppercase'
    border-width: '1px'
  nav-item-active:
    background: '{colors.primary-subtle}'
    foreground: '{colors.primary}'
    radius: '{rounded.md}'
    font-weight: '500'
  card:
    background: '{colors.background-raised}'
    border: '1px solid {colors.border}'
    radius: '{rounded.lg}'
    padding: '{spacing.card-padding}'
  data-table:
    header-background: '{colors.background-raised}'
    header-foreground: '{colors.foreground-muted}'
    row-hover: '{colors.background-raised}'
    border: '{colors.border}'
    font-size: '14px'
  input:
    background: '{colors.background-sunken}'
    border: '1px solid {colors.border}'
    foreground: '{colors.foreground}'
    placeholder: '{colors.foreground-muted}'
    radius: '{rounded.md}'
    focus-ring: '{colors.primary}'
    padding: '8px 12px'
    font-size: '14px'
  upload-zone:
    background: '{colors.background-sunken}'
    border: '2px dashed {colors.border}'
    hover-border: '{colors.primary}'
    active-background: '{colors.primary-subtle}'
    radius: '{rounded.xl}'
    padding: '48px 24px'
  sidebar:
    background: '{colors.background-raised}'
    border-right: '1px solid {colors.border}'
    width: '{spacing.sidebar-width}'
  topbar:
    background: '{colors.background}'
    border-bottom: '1px solid {colors.border}'
    height: '{spacing.topbar-height}'
---

## Brand & Style

O Integrador-XML é um middleware fiscal B2B. Sua função é eliminar fricção técnica — o operador fiscal não deveria precisar pensar no sistema, apenas no resultado. O design segue a mesma filosofia: **invisível quando tudo vai bem, claro e imediato quando algo precisa de atenção**.

A identidade visual é instrumental, não expressiva. Não há marca pessoal para defender; há clareza de dados para garantir. Dois princípios governam tudo:

1. **Status é o produto.** O estado de cada integração (PENDING → PROCESSING → SENT → confirmed|rejected|FAILED) é a informação mais importante que o sistema exibe. As cores de status são inegociáveis — semânticas, consistentes, imediatamente legíveis.

2. **Ambiente é risco.** Produção e sandbox são contextos radicalmente diferentes. O ambiente de produção deve ser visualmente inequívoco — vermelho, explícito, pedindo atenção antes de qualquer ação.

O tema dark é o padrão por refletir o contexto de uso (ambientes corporativos, monitores de mesa, sessões longas) e por dar mais contraste aos badges coloridos de status. O toggle para light mode é oferecido sem hierarquia — é preferência do usuário.

## Colors

**Palette base (dark):** Slate-900 (`#0F172A`) como fundo, Slate-800 (`#1E293B`) para superfícies elevadas (sidebar, cards). Blue-500 (`#3B82F6`) como cor primária — ação, navegação ativa, links.

**Status de integração — sistema semântico fechado:**

| Estado | Cor | Hex | Uso |
|---|---|---|---|
| PENDING | Âmbar | `#F59E0B` | Aguardando processamento |
| PROCESSING | Azul | `#3B82F6` | Em processamento |
| SENT | Violeta | `#8B5CF6` | Enviado ao Avalara, aguardando resposta |
| confirmed | Verde | `#10B981` | Integração confirmada pelo Avalara |
| rejected | Vermelho | `#EF4444` | Rejeitado pelo Avalara |
| FAILED | Vermelho | `#EF4444` | Falha técnica no processamento |

As cores de status **nunca** são usadas para outras finalidades decorativas. Verde significa "confirmado" e somente isso.

**Indicadores de ambiente — distinção crítica:**

- **Sandbox:** verde (`#10B981`) — seguro, para testes
- **Produção:** vermelho (`#EF4444`) — consequências reais, requer atenção

O badge de ambiente é sempre visível no topbar durante a operação. A seleção do ambiente de produção exibe um diálogo de confirmação — nunca silencioso.

## Typography

Inter em todas as superfícies. A escolha é por legibilidade em densidades de dados altas (tabelas de logs, listas de arquivos) e por disponibilidade universal via Google Fonts.

JetBrains Mono exclusivamente para dados fiscais — chaves de acesso (44 dígitos), hashes SHA-256, IDs Avalara. Monospace garante alinhamento e facilita escaneamento visual de strings longas.

Subheadings em `subheading` (12px uppercase com tracking) marcam seções da sidebar e grupos de formulário — criam hierarquia sem aumentar peso visual.

## Layout & Spacing

Layout fixo de duas colunas: sidebar de `240px` + área de conteúdo fluida. Largura máxima do conteúdo: `1200px`, centralizado.

Padding interno de painéis: `24px`. Cards: `16px`. A escala de espaçamento segue o sistema de 4px do Tailwind — nunca valores arbitrários fora da escala.

Desktop exclusivo (≥ 1024px). Não há comportamento responsivo definido para breakpoints menores.

## Elevation & Depth

Três níveis de elevação via background color:
- `background` (`#0F172A`) — base da página, área de conteúdo principal
- `background-raised` (`#1E293B`) — sidebar, cards, modais, dropdowns
- `background-sunken` (`#0B1120`) — inputs, upload zone, áreas de código

Sombras não são usadas — a elevação é comunicada exclusivamente via contraste de background. Bordas de `1px solid {colors.border}` delimitam superfícies.

## Shapes

Cantos arredondados moderados:
- `sm` (4px): inputs, badges, chips pequenos
- `md` (6px): botões, itens de nav, dropdowns
- `lg` (8px): cards, painéis, tabelas
- `xl` (12px): upload zone, modais
- `full` (9999px): status badges, environment badges, avatares

Formulários e dados usam cantos menores (`sm`/`md`). Contêineres maiores usam `lg`/`xl`. A distinção comunica escala.

## Components

**Button primary:** Azul (`{colors.primary}`), texto branco, `rounded.md`. Ação principal por tela — upload, salvar, confirmar. Nunca dois botões primary lado a lado.

**Button danger:** Vermelho (`{colors.status-failed}`), texto branco. Para ações destrutivas — deletar tenant, remover credencial. Sempre acompanhado de diálogo de confirmação.

**Status badge:** Pill colorido com background sutil + texto da cor do status. Sempre a mesma cor para o mesmo estado — o operador aprende o sistema em minutos.

**Env badge:** Pill uppercase com borda colorida. `PRODUÇÃO` em vermelho, `SANDBOX` em verde. Tamanho ligeiramente maior que status badge — é informação de contexto crítico, não metadata.

**Upload zone:** Área de drag-and-drop com borda tracejada. Hover muda a borda para `{colors.primary}` e o fundo para `{colors.primary-subtle}`. Drag-over ativo usa o mesmo estado de hover — sem animações de scale ou bounce.

**Data table:** Header em background-raised, fonte muted uppercase. Hover por linha em background-raised. Colunas de chave fiscal em `font-mono`. Sem zebra striping — contraste de hover é suficiente.

## Do's and Don'ts

| Do | Don't |
|---|---|
| Usar `{colors.status-*}` exclusivamente para status de integração | Usar verde para sucesso genérico (pode confundir com "confirmed") |
| Mostrar o env badge em todas as telas operacionais | Ocultar o ambiente ativo em qualquer momento da sessão |
| Confirmar explicitamente toda ação em produção | Executar ações de produção silenciosamente sem confirmação |
| Usar `font-mono` para chaves de acesso e hashes fiscais | Exibir strings de 44 dígitos em fonte proporcional |
| Manter sidebar sempre visível no desktop | Colapsar sidebar em telas desktop ≥ 1024px |
| Um botão primary por tela | Dois ou mais botões primary competindo |
| Mensagens de erro em português claro e orientado à ação | Expor mensagens de erro técnico ou stack traces ao usuário |
