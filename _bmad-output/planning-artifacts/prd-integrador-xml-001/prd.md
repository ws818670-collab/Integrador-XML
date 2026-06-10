---
title: "PRD — Integrador XML | Avalara Tax Compliance"
status: final
created: 2026-06-08
updated: 2026-06-08
---

# PRD — Integrador XML

## 1. Visão Geral do Produto

O **Integrador XML** é um sistema SaaS multi-tenant que atua como middleware entre empresas que possuem documentos fiscais eletrônicos (XMLs de NFe e CTe) e a plataforma **Avalara Tax Compliance**. O produto remove a necessidade de integração técnica direta por parte do cliente: basta disponibilizar os XMLs via upload na interface web para que o sistema faça a conversão, integração e acompanhamento de status automaticamente.

### Problema que resolve

Empresas que utilizam o Avalara Tax Compliance frequentemente não possuem equipe técnica ou conhecimento para implementar a integração direta com a API. O Integrador XML elimina essa barreira, oferecendo uma interface operacional simples com toda a complexidade de integração abstraída.

### Proposta de valor

- Zero integração técnica por parte do cliente — apenas upload de XML
- Suporte a múltiplos ambientes (sandbox e produção) com credenciais isoladas por cliente
- Segregação completa de dados entre clientes (multi-tenant)
- Rastreabilidade total: logs, auditoria e histórico de status por documento

---

## 2. Objetivos e Métricas de Sucesso

### Objetivo principal
Permitir que empresas sem capacidade técnica de integração utilizem o Avalara Tax Compliance através de uma interface simples de upload de XMLs fiscais.

### Métricas de sucesso
| Métrica | Descrição |
|---|---|
| Taxa de sucesso de integração | % de XMLs processados e integrados com sucesso no Tax Compliance |
| Tempo de processamento | Tempo médio entre upload do XML e confirmação de status pelo Avalara |
| Tenants ativos | Número de clientes com integrações realizadas no período |
| Reprocessamentos | Volume de documentos que precisaram de retry (indicador de qualidade) |

> `[ASSUMPTION]` Metas numéricas (ex: taxa de sucesso > 98%, tempo < 60s) não foram definidas. Recomenda-se estabelecer antes do lançamento comercial.

---

## 3. Usuários

### Perfis de usuário

**Operador do Cliente**
Funcionário da empresa cliente responsável por fazer o upload dos XMLs fiscais e acompanhar o status das integrações. Não tem conhecimento técnico sobre APIs ou integração. Acessa apenas os dados do(s) seu(s) cliente(s) vinculados.

**Administrador da Plataforma (time interno)**
Membro da equipe interna responsável por criar e configurar tenants, vincular usuários a clientes, configurar credenciais Avalara e gerenciar regras de mapeamento. Tem acesso irrestrito a todos os tenants.

> `[ASSUMPTION]` Não há previsão de autoatendimento (self-service) para criação de tenants. Todo onboarding é feito pelo time interno.

---

## 4. Jornadas de Usuário

### JU-1 — Processamento de XML (Operador do Cliente)

> **Protagonista:** João, analista fiscal de uma empresa de médio porte que usa Avalara mas não tem time de TI disponível para integração.

1. João acessa o Integrador XML e faz login com suas credenciais
2. Seleciona o cliente/tenant que deseja operar (se tiver acesso a mais de um)
3. Seleciona o ambiente (sandbox ou produção) — confirmação obrigatória ao selecionar produção
4. Faz upload do(s) arquivo(s) XML de NFe ou CTe
5. O sistema valida o XML (formato, tamanho máx. 10MB, estrutura)
6. O sistema converte o XML para JSON conforme o mapeamento configurado para o modelo (55 ou 57)
7. O sistema integra com a API do Avalara Tax Compliance
8. João acompanha o status em tempo real no painel de logs
9. Em caso de falha, João pode acionar o reprocessamento manual do documento

### JU-2 — Onboarding de Novo Cliente (Administrador)

1. Admin cria o tenant do novo cliente no sistema
2. Admin configura as credenciais Avalara (client_id e client_secret) de sandbox e/ou produção
3. Admin cria os usuários do cliente e os vincula ao tenant
4. Admin configura eventuais tax code overrides específicos do cliente (se necessário)
5. Admin valida o fluxo em sandbox antes de liberar produção

---

## 5. Requisitos Funcionais

### RF-01 — Autenticação e Controle de Acesso

| ID | Requisito |
|---|---|
| RF-01.1 | O sistema deve autenticar usuários via Firebase Authentication |
| RF-01.2 | Usuários com role `admin` têm acesso irrestrito a todos os tenants |
| RF-01.3 | Usuários não-admin acessam apenas os tenants vinculados ao seu perfil (`allowedClientIds`, `clientIds`) |
| RF-01.4 | Acesso pode ser concedido via vinculação direta ou por grupos de acesso |
| RF-01.5 | Toda operação em um tenant deve verificar permissão antes de executar |

### RF-02 — Gestão de Tenants (Clientes)

| ID | Requisito |
|---|---|
| RF-02.1 | Tenants são criados e gerenciados exclusivamente pelo time interno (admin) |
| RF-02.2 | Cada tenant possui identificador único e dados isolados dos demais |
| RF-02.3 | O sistema deve suportar múltiplos tenants ativos simultaneamente sem interferência de dados |

### RF-03 — Gestão de Usuários

| ID | Requisito |
|---|---|
| RF-03.1 | Admins podem criar usuários e vinculá-los a um ou mais tenants |
| RF-03.2 | Admins podem organizar usuários em grupos, concedendo acesso a múltiplos tenants via grupo |
| RF-03.3 | A vinculação e desvinculação de usuários a tenants é operação exclusiva de admin |

### RF-04 — Configuração de Credenciais Avalara

| ID | Requisito |
|---|---|
| RF-04.1 | Cada tenant possui credenciais Avalara independentes para sandbox e produção (client_id e client_secret) |
| RF-04.2 | As credenciais são armazenadas de forma segura via Secret Manager |
| RF-04.3 | Admins podem cadastrar, atualizar e excluir credenciais de um tenant |
| RF-04.4 | O sistema gerencia automaticamente o ciclo de vida do token OAuth 2.0 (obtenção e refresh) |
| RF-04.5 | Credenciais de sandbox e produção são completamente isoladas; uma não interfere na outra |

### RF-05 — Upload e Validação de XML

| ID | Requisito |
|---|---|
| RF-05.1 | O sistema aceita upload de arquivos XML de NFe (modelo 55) e CTe (modelo 57) |
| RF-05.2 | Validação rápida deve rejeitar arquivos acima de 10MB antes de qualquer processamento |
| RF-05.3 | O sistema deve validar se o XML possui estrutura válida para o modelo informado |
| RF-05.4 | XMLs inválidos devem ser rejeitados com mensagem de erro clara antes de criar registro de log |
| RF-05.5 | O usuário deve selecionar explicitamente o ambiente (sandbox/produção) antes do upload |
| RF-05.6 | A seleção do ambiente de produção deve exigir confirmação explícita do usuário |

### RF-06 — Conversão XML → JSON (Mapeamento)

| ID | Requisito |
|---|---|
| RF-06.1 | O sistema converte o XML fiscal para o formato JSON aceito pela API do Avalara Tax Compliance |
| RF-06.2 | A conversão é realizada por um pipeline de plugins de mapeamento configurável por modelo |
| RF-06.3 | Plugins de mapeamento podem ser ativados, desativados e ordenados por admins |
| RF-06.4 | O sistema suporta tax code overrides por tenant: mapeamentos de códigos fiscais customizados por cliente |
| RF-06.5 | Tax code overrides podem ser carregados em lote via planilha Excel |
| RF-06.6 | A versão do conjunto de regras de mapeamento utilizada em cada integração é registrada |

### RF-07 — Versionamento de Regras Fiscais

| ID | Requisito |
|---|---|
| RF-07.1 | O sistema mantém múltiplas versões de regras fiscais por modelo (55 e 57) |
| RF-07.2 | Apenas uma versão pode estar ativa por modelo em cada tenant |
| RF-07.3 | Versões podem ser ativadas, desativadas e marcadas como deprecadas |
| RF-07.4 | O sistema registra qual versão de regra foi aplicada em cada integração |
| RF-07.5 | É possível realizar rollback para uma versão anterior com registro do motivo |
| RF-07.6 | O histórico completo de aplicações de regras é preservado |

### RF-08 — Integração com Avalara Tax Compliance

| ID | Requisito |
|---|---|
| RF-08.1 | O sistema envia o JSON convertido para o endpoint correto conforme o ambiente (sandbox/produção) |
| RF-08.2 | O sistema consulta o status do documento enviado via polling assíncrono |
| RF-08.3 | O resultado da integração (sucesso ou falha com código de erro) é armazenado no log |
| RF-08.4 | O sistema implementa idempotência: um mesmo XML (mesmo hash + tenant + modelo) não é reprocessado automaticamente, retornando o resultado anterior |
| RF-08.5 | Em caso de falha, o usuário pode acionar reprocessamento manual |
| RF-08.6 | O sistema gerencia uma fila de tarefas para execução do polling de forma assíncrona |

### RF-09 — Logs e Auditoria

| ID | Requisito |
|---|---|
| RF-09.1 | Cada integração gera um registro de log com: status, timestamps, modelo, ambiente, usuário, versão de regra aplicada |
| RF-09.2 | Logs são exibidos em painel com filtros por status, data, modelo e cliente |
| RF-09.3 | O sistema mantém um log de auditoria de ações administrativas (criação de usuários, alteração de credenciais, etc.) |
| RF-09.4 | Logs são segregados por tenant: um cliente não vê logs de outro |
| RF-09.5 | Admins têm acesso centralizado a logs de todos os tenants |

### RF-10 — Ciclo de Vida e Retenção de Dados

| ID | Requisito |
|---|---|
| RF-10.1 | O sistema aplica política de retenção configurável aos dados de integração |
| RF-10.2 | Dados expirados são removidos automaticamente conforme a política do tenant |
| RF-10.3 | Admins podem acionar limpeza manual de dados expirados |

---

## 6. Requisitos Não Funcionais

| ID | Requisito |
|---|---|
| RNF-01 | **Isolamento de dados:** nenhum dado de um tenant pode ser acessado por outro tenant sem permissão explícita |
| RNF-02 | **Segurança de credenciais:** client_id e client_secret do Avalara nunca são expostos em logs ou respostas de API; armazenados no Secret Manager |
| RNF-03 | **Idempotência:** o sistema não deve integrar o mesmo documento duas vezes com o mesmo resultado esperado |
| RNF-04 | **Auditabilidade:** todas as ações de admin e todas as integrações devem ser rastreáveis com usuário, timestamp e contexto |
| RNF-05 | **Escalabilidade:** a arquitetura Firebase + Cloud Functions deve suportar múltiplos tenants e processamentos paralelos sem degradação |
| RNF-06 | **Disponibilidade:** `[ASSUMPTION]` SLA não definido. Recomenda-se definir antes do lançamento comercial (ex: 99,5% uptime) |
| RNF-07 | **Tamanho máximo de XML:** 10MB por arquivo |
| RNF-08 | **Ambiente de homologação:** cada tenant opera de forma independente em sandbox antes de ir para produção |

---

## 7. Fora do Escopo (v1)

- Suporte a outros modelos fiscais além de NFe (55) e CTe (57): NFC-e (65), MDF-e (58), BP-e (63), etc.
- Autoatendimento (self-service) para criação de tenants e onboarding de clientes
- Integração com outros sistemas além do Avalara Tax Compliance
- Geração automática de XMLs fiscais (o sistema apenas integra XMLs já gerados)
- Portal do cliente com relatórios avançados ou dashboards gerenciais
- Modelo de cobrança e billing automatizado

---

## 8. Melhorias Identificadas no Sistema Atual

> Esta seção documenta pontos de melhoria identificados na análise do código, fora do escopo declarado mas recomendados antes da comercialização.

| # | Área | Observação |
|---|---|---|
| M-01 | Onboarding | O processo de criação de tenants é 100% manual (time interno). Para escalar comercialmente, será necessário algum nível de autoatendimento ou fluxo estruturado de onboarding. |
| M-02 | Modelo de cobrança | Não há mecanismo de billing definido. Antes de comercializar, é necessário definir o modelo (por volume de XMLs, por tenant/mês, etc.) e implementar a rastreabilidade necessária para faturamento. |
| M-03 | SLA e monitoramento | Não foram definidos SLAs de disponibilidade ou tempo de processamento. Recomenda-se instrumentação de métricas e alertas antes do lançamento. |
| M-04 | Documentação do cliente | Não existe documentação de uso voltada ao usuário final (operador do cliente). Necessário antes da comercialização. |
| M-05 | Comunicação de erros | `[ASSUMPTION]` Não foi identificado mecanismo de notificação proativa de falhas (email, webhook). Clientes em produção precisarão monitorar ativamente o painel. |

---

## 9. Questões em Aberto

| # | Questão | Impacto | Responsável |
|---|---|---|---|
| QA-01 | Qual o modelo de cobrança? (volume de XMLs, por tenant/mês, licença?) | Alto — afeta arquitetura de rastreabilidade e billing | William |
| QA-02 | Qual o SLA de disponibilidade e tempo de processamento esperado? | Médio — afeta monitoramento e alertas | William |
| QA-03 | Haverá autoatendimento para onboarding de clientes? Se sim, em qual versão? | Alto — afeta escalabilidade do produto | William |
| QA-04 | Há necessidade de notificação proativa de falhas (email/webhook) para os clientes? | Médio — afeta experiência do operador | William |
| QA-05 | Há requisitos de compliance ou LGPD específicos para os dados fiscais processados? | Alto — pode impactar política de retenção e localização de dados | William |
