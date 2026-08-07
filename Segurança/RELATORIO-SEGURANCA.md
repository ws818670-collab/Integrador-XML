# Relatório de Segurança — Integrador-XML

**Data:** 2026-08-07 (auditoria) — **atualizado em 2026-08-07 com as correções aplicadas**
**Escopo:** Repositório completo — Cloud Functions (`functions/src`), Frontend SPA (`hosting/src`), Firestore Rules, Storage Rules, `firebase.json`, dependências (npm audit), segredos e histórico Git.
**Método:** Auditoria adversarial (leitura de código + regras) simulando 6 posições de atacante: anônimo, usuário autenticado de baixo privilégio, usuário legítimo de um tenant tentando cruzar para outro, ex-usuário com token antigo, portador de link, e cliente malicioso que ignora a UI e fala direto com a API/Firestore/Storage.

> **Status:** Todos os achados Críticos, Altos e Médios foram corrigidos no código/regras (ver marcação `✅ CORRIGIDO` em cada seção) e validados com `tsc --noEmit` + build de produção (`functions` e `hosting`) sem erros. **Pendência operacional:** apenas o `firebase deploy` em si e, depois dele, remover um eventual job manual antigo do Cloud Scheduler (achado Alto #3) — ver "Pendências pós-correção" no final do documento.

## Resposta direta

**Dá para invadir.** O achado mais grave (#1) permite que **qualquer usuário autenticado, de qualquer tenant**, leia arquivos arbitrários do sistema de arquivos do container das Cloud Functions — sem nenhuma verificação de propriedade de tenant, só de login. Além disso, o histórico de integrações fiscais (`integration_logs`/`integration_responses`) pode ser **forjado ou adulterado pelo próprio usuário dono do tenant**, o que é particularmente sério num sistema cujo propósito é provar conformidade fiscal junto à Avalara/Receita. Há também um endpoint administrativo **completamente aberto na internet, sem autenticação** (#4).

O que **não** foi encontrado: escalonamento clássico de privilégio (gravar `role: admin` em si mesmo), vazamento de segredos no histórico do Git, XSS explorável, SQL/NoSQL injection, ou vazamento do `clientSecret` da Avalara ao frontend. Esses controles resistiram ao teste — ver seção "O que está bem feito".

## Aviso sobre cobertura de logs

- Qualquer ataque feito **diretamente contra o Firestore/Storage via SDK cliente** (bypassando a UI) só aparece nos logs de auditoria da aplicação (`audit_logs` / `tenants/{id}/auditLogs`) se passar por uma Cloud Function que chama `AuditLogger`. Escritas diretas do cliente em `/groups`, `/clients`, `/users` (quando as rules permitem) **não geram nenhum registro de auditoria de aplicação** — só ficariam visíveis nos logs de infraestrutura do próprio Firestore (Cloud Audit Logs do GCP, se habilitados), não no `audit_logs` do produto.
- O achado #6 (grupos/vínculos) tenta logar auditoria a partir do frontend, mas a própria regra do Firestore bloqueia essa escrita — a falha é silenciosa (`catch` vazio). Ou seja, criar/editar/excluir grupos e vincular clientes a usuários **não deixa nenhum rastro auditável hoje**.
- Chamadas ao endpoint público `cleanupExpiredData` (#4) feitas por um atacante externo aparecem nos logs do Cloud Functions (Stackdriver) mas não em nenhum dashboard de segurança do produto — não há alerta configurado.

---

## Achados

### [CRÍTICO] Leitura arbitrária de arquivos no servidor + zero verificação de tenant em `validateExternalData`/`getDataQualityReport`/`checkDataConsistency`

**✅ CORRIGIDO** — as três funções agora chamam `requireTenantAccess` (e exigem admin quando `dataType === 'custom'`); um novo helper `resolveSafeFilePath()` ignora qualquer `filePath` do cliente para os tipos conhecidos (`elera-cte`/`cadastros`, sempre os arquivos fixos do bundle) e, para `custom`, aceita só o *basename* resolvido dentro de um diretório fixo — nunca mais um caminho absoluto ou com `..`. `checkDataConsistency` também parou de aceitar `filePath` por item. Ver `functions/src/callables/externalDataQualityCallable.ts`.

- **Onde:** [functions/src/callables/externalDataQualityCallable.ts](functions/src/callables/externalDataQualityCallable.ts) (as 3 funções exportadas) + [functions/src/services/externalDataQualityValidator.ts:83-100](functions/src/services/externalDataQualityValidator.ts#L83-L100)
- **Causa raiz:** As três Cloud Functions só verificam `if (!request.auth)` — nenhuma delas chama `requireTenantAccess` ou qualquer checagem de papel/tenant. Quando `dataType === 'custom'`, o parâmetro `filePath` vem **inteiramente do cliente** e é passado sem qualquer sanitização para `ExternalDataQualityValidator.validateExcelFile()`, que executa `fs.existsSync(filePath)` e `XLSX.readFile(filePath)` diretamente no sistema de arquivos do container.
- **Exploração:**
  1. Criar/usar qualquer conta de usuário comum (não-admin) de **qualquer** tenant do sistema.
  2. Chamar a callable `validateExternalData` (via SDK do Firebase ou `curl` no endpoint HTTPS da função) com `{ tenantId: "qualquer-coisa", dataType: "custom", filePath: "/etc/passwd", rules: [{field:"x", required:false}] }`.
  3. A função tenta ler e fazer parse do arquivo apontado por `filePath` — sem checar se esse tenant existe, se o usuário tem acesso a ele, ou se o caminho é permitido. Qualquer arquivo legível pelo processo Node do Cloud Functions pode ser sondado (existência) ou lido (se for parseável como planilha/CSV pelo `xlsx`), incluindo código-fonte da própria função, variáveis montadas em disco, ou qualquer outro arquivo do container.
  4. O mesmo vale para `getDataQualityReport` e `checkDataConsistency` — nenhuma das três tem `requireTenantAccess`.
- **Correção:**
  - Adicionar `await requireTenantAccess(tenantId, request.auth)` no início das três funções, igual a todas as outras callables do projeto.
  - Eliminar o `filePath` controlado pelo cliente: para `dataType === 'custom'`, ou remover a opção, ou restringir a um allowlist de caminhos fixos dentro do bundle da função (nunca aceitar path do cliente). Os caminhos `elera-cte`/`cadastros` já usam `path.join(__dirname, ...)` fixo — seguir o mesmo padrão para todos os casos.

### [ALTO] `integration_logs` e `integration_responses` são forjáveis/adulteráveis pelo próprio usuário do tenant

**✅ CORRIGIDO** — `firestore.rules` agora nega `create`/`update` do cliente nas duas coleções (`allow create, update: if false;`); confirmado por grep em `hosting/src` que nenhum caminho do frontend fazia essa escrita (só leitura via `getDocs`/`onSnapshot`), então nada quebra — toda escrita real já passava pelo Admin SDK (`uploadXML`, `processXMLDirect`, `reprocessXML`, `processPollingTask`). `delete` continua admin-only; `read` mantém a regra de dono/admin (removida também a condição `!exists(...)` que era logicamente morta).

- **Onde:** [firestore.rules:113-139](firestore.rules#L113-L139) — blocos `match /integration_logs/{logId}` e `match /integration_responses/{responseId}`.
- **Causa raiz:** `allow create: if isTenantMember(tenantId);` permite que **qualquer membro do tenant** (não só admin, não só o backend via Admin SDK) crie um documento novo em `integration_logs`/`integration_responses` com qualquer conteúdo, sem nenhuma validação de schema. Do mesmo modo, `allow update: if isTenantMember(tenantId) && (isAdmin() || resource.data.userId == request.auth.uid);` deixa o **dono do próprio log editar qualquer campo dele depois de criado** — incluindo `status`, `error`, `integrationId`, `processLogs`. O comentário no código ("Cloud Functions criam logs") não corresponde à regra real, que não exige que a escrita venha do Admin SDK.
- **Exploração:**
  1. Autenticado como usuário comum de um tenant, abrir o console do navegador (SDK cliente do Firebase já inicializado na página).
  2. `addDoc(collection(firestore, 'tenants/MEU_TENANT/integration_logs'), { status: 'success', integrationId: 'FAKE-123', fileName: 'nota-fake.xml', modelo: '55', userId: meuUid, createdAt: ... })` — cria um registro de "integração bem-sucedida" que **nunca passou pelo Avalara**, sem nenhuma validação.
  3. Alternativamente, sobre um log real que falhou (`status: 'rejected'`), executar `updateDoc(logRef, { status: 'success', error: null })` para apagar a evidência de rejeição/erro.
  4. Como este é um sistema de conformidade fiscal (envio de NFe/CTe à Avalara/Receita), isso permite fabricar evidência de que um documento foi processado/confirmado quando não foi, ou esconder falhas de um auditor/gestor que só olha o painel de logs.
- **Correção:** Restringir `create`/`update` de `integration_logs` e `integration_responses` a escrita apenas via Admin SDK (Cloud Functions), tornando a regra `allow create, update: if false;` no client-side (o app já faz 100% dessas escritas através de `uploadXML`/`processXMLDirect`/`reprocessXML`/`processPollingTask`, todas via Admin SDK, que ignora as rules). Se algum fluxo do frontend ainda depender de escrita direta, migrar para uma callable dedicada com validação de schema.

### [ALTO] Endpoint administrativo `cleanupExpiredData` público, sem nenhuma autenticação

**✅ CORRIGIDO (definitivo — sem segredo a gerenciar)** — a correção inicial adicionava um segredo compartilhado (`CLEANUP_TRIGGER_SECRET`) validado num endpoint `onRequest`. Substituída por uma solução melhor: a função foi migrada de `functions.https.onRequest` para **`onSchedule`** (`firebase-functions/v2/scheduler`), o gatilho agendado nativo do Cloud Functions v2. Com isso **não existe mais nenhuma URL HTTP pública** — o Firebase cria e gerencia o job do Cloud Scheduler automaticamente no deploy, e a invocação acontece por um mecanismo interno do GCP com IAM, não por HTTP aberto. Não há segredo para gerar, guardar ou rotacionar. A limpeza manual sob demanda continua disponível via callable `manageRetention` (`{ action: 'cleanup' }`, admin-only), que já chama a mesma lógica. **Única pendência operacional:** remover o job manual antigo no console do Cloud Scheduler (se existir) após o deploy, para não rodar a limpeza duas vezes.

- **Onde:** [functions/src/callables/cleanupExpiredData.ts](functions/src/callables/cleanupExpiredData.ts) — `functions.https.onRequest(...)`, sem checagem de token, header ou segredo.
- **Causa raiz:** A função foi desenhada para ser chamada pelo Cloud Scheduler com OIDC, mas o **código não verifica** nenhum token/assinatura — qualquer requisição HTTP `GET`/`POST` para `https://us-central1-integrador-xml.cloudfunctions.net/cleanupExpiredData` executa `lifecycleManager.executeRetentionCleanup()` completo, iterando **todos os tenants**.
- **Exploração:**
  1. `curl https://us-central1-integrador-xml.cloudfunctions.net/cleanupExpiredData` — sem token, sem login, de qualquer lugar da internet.
  2. A função varre todas as subcoleções (`integration_logs`, `auditLogs`, `integration_states`, `queued_tasks`, `credentials`) de todos os tenants procurando itens expirados e os apaga em lote.
  3. Chamado repetidamente em loop, gera custo de leitura/escrita no Firestore proporcional ao tamanho de todos os tenants a cada chamada (abuso de custo/disponibilidade), e pode competir com a execução legítima agendada às 02:00 UTC.
  4. O dano direto é limitado a dados já expirados pela política de retenção (não é uma leitura/escrita de dados válidos), mas o endpoint é 100% público e destrutivo — não deveria ser.
- **Correção:** Validar o header OIDC do Cloud Scheduler (`Authorization: Bearer <token>` assinado pela service account do Scheduler, verificável com `google-auth-library`) no início da função, rejeitando qualquer chamada sem esse token válido. Alternativa mais simples: migrar para `onSchedule` (Cloud Functions v2 scheduled trigger nativo), que não expõe nenhum endpoint HTTP público.

### [ALTO] Coleção `clients` legível por qualquer usuário autenticado, cross-tenant

**✅ CORRIGIDO** — a regra de leitura passou de `if isAuthenticated()` para `if isTenantMember(clientId)`, igual ao padrão já usado em `/tenants`. Escrita continua admin-only.

- **Onde:** [firestore.rules:86-89](firestore.rules#L86-L89) — `match /clients/{clientId} { allow read: if isAuthenticated(); ... }`.
- **Causa raiz:** A regra libera leitura (incluindo `list`, ou seja, varrer a coleção inteira) a **qualquer usuário autenticado do sistema**, não apenas aos membros do tenant correspondente. O comentário no código ("necessário para UI: dropdown de clientes") não se sustenta porque o app hoje usa a coleção `/tenants` (que tem isolamento correto via `isTenantMember`) para popular esse dropdown — `/clients` parece ser um remanescente da estrutura anterior à migração multi-tenant (ver `scripts/migrate-global-to-tenant.js`), mas a regra frouxa continua ativa e a função `createClient`/`updateClientEnabledModels` do frontend ainda escreve nela.
- **Exploração:**
  1. Login com qualquer conta de usuário comum de qualquer tenant.
  2. No console do navegador: `import { getDocs, collection } from 'firebase/firestore'; getDocs(collection(firestore, 'clients'))`.
  3. Retorna todos os documentos de `/clients` — nome, CNPJ(s), descrição de **todos os clientes cadastrados no sistema**, independentemente de o usuário ter acesso a eles.
- **Correção:** Trocar para `allow read: if isTenantMember(clientId);` (mesmo padrão de `/tenants`), ou — já que a coleção parece obsoleta — bloquear como as outras coleções legadas (`allow read, write: if false;`) e finalizar a migração para `/tenants`.

### [MÉDIO] Storage Rules não validam tamanho nem tipo de arquivo no upload

**✅ CORRIGIDO** — adicionado helper `isValidIntegrationUpload()` em `storage.rules` (tamanho `< 15MB` e `contentType` restrito a `application|text` `xml`/`json`) aplicado ao `allow write` dos dois paths tenant-scoped. Não afeta o fluxo real de upload (`uploadXML`/`storageService`, via Admin SDK, já usa `application/xml`/`application/json`).

- **Onde:** [storage.rules:29-40](storage.rules#L29-L40) — blocos `/{tenantId}/nfe-55/{fileName=**}` e `/{tenantId}/nfe-57/{fileName=**}`.
- **Causa raiz:** `allow write: if isTenantMember(tenantId);` não verifica `request.resource.size` nem `request.resource.contentType`. Qualquer membro do tenant pode subir qualquer arquivo, de qualquer tamanho, para o path do próprio tenant.
- **Exploração:**
  1. Autenticado como usuário de um tenant, usar o SDK do Storage para fazer upload de um arquivo de várias centenas de MB (ou um binário arbitrário, não-XML) em `{meuTenant}/nfe-55/qualquer-nome`.
  2. Isso não é bloqueado pelas Storage Rules (a validação de "é XML válido de até 10MB" só acontece depois, dentro da Cloud Function `uploadXML`/`processXMLDirect` — que não é o único caminho de escrita no bucket, já que o cliente pode escrever direto via SDK do Storage sem nunca chamar essas funções).
  3. Impacto: abuso de armazenamento/custo, ou hospedagem de conteúdo arbitrário sob o domínio do bucket do projeto.
- **Correção:** Adicionar ao `allow write` da Storage Rule: `&& request.resource.size < 10 * 1024 * 1024 && request.resource.contentType.matches('(application|text)/xml.*')`.

### [MÉDIO] Revogação de sessão/claims ineficaz — admin excluído continua com acesso total por até 1 hora

**✅ CORRIGIDO** — criado `requireAdmin(auth)` em `functions/src/services/tenantAccess.ts`, que além de checar a claim do token, reconsulta `admin.auth().getUser(uid)` e confirma que o `customClaims.role`/`admin` atual (não o do token já emitido) ainda é admin e que a conta não está desabilitada — fecha a janela mesmo sem esperar o token expirar. Substituído em **todas** as callables que antes confiavam só em `request.auth.token.role === 'admin'`: `deleteUser`, `deleteTenant`, `setRetentionPolicy`, `triggerManualCleanup`, `uploadTenantTaxCodeMappingsExcel`, `manageRetention`, `checkLogsIntegrity`, `migrateOldLogs`, `validateMappingPlugins`. Além disso, `deleteUser` agora chama `admin.auth().revokeRefreshTokens(uid)` antes de excluir, como camada extra de defesa.

- **Onde:** [functions/src/callables/deleteUser.ts](functions/src/callables/deleteUser.ts), e todas as callables que checam `request.auth.token.role === 'admin'` diretamente (`deleteTenant.ts`, `setRetentionPolicy.ts`, `triggerManualCleanup.ts`, `uploadTenantTaxCodeMappingsExcel.ts`, `logsQueryCallable.ts` — `checkLogsIntegrity`/`migrateOldLogs`, `mappingPluginsCallable.ts` — `validateMappingPlugins`). Nenhum lugar do código chama `admin.auth().revokeRefreshTokens(uid)`.
- **Causa raiz:** `admin.auth().deleteUser(uid)` remove a conta do Firebase Auth, mas **não invalida tokens JWT já emitidos e ainda não expirados** — a verificação padrão de `request.auth` feita pelo runtime das Cloud Functions (`onCall`) é puramente criptográfica/stateless (equivalente a `verifyIdToken` sem `checkRevoked: true`). Um ID Token do Firebase dura até 1 hora.
- **Exploração:**
  1. Um admin é excluído por outro admin via `deleteUser` (ex.: desligamento de funcionário).
  2. Se o admin excluído tiver renovado seu ID Token pouco antes (comum em sessões ativas — o SDK do Firebase renova automaticamente a cada ~55min), o token continua criptograficamente válido por até 1 hora.
  3. Durante essa janela, ele ainda consegue chamar `deleteTenant`, `setRetentionPolicy`, `uploadTenantTaxCodeMappingsExcel` etc., porque essas funções só olham `request.auth.token.role`, sem reconsultar o Firestore/Auth para confirmar que a conta ainda existe.
  4. (Funções que usam `requireTenantAccess` para o caminho não-admin são mais resilientes, pois releem o documento `/users/{uid}` do Firestore a cada chamada — mas o próprio `requireTenantAccess` também retorna cedo se `auth.token.role === 'admin'`, sem checar Firestore.)
- **Correção:** Em `deleteUser.ts`, chamar `admin.auth().revokeRefreshTokens(uid)` antes/depois de `deleteUser` (redundante mas documenta a intenção) — e, mais importante, trocar a fonte de verdade do papel de admin de "custom claim confiada cegamente" para uma checagem que reconsulte revogação, ou aceitar a janela de até 1h como risco residual documentado e formalmente aceito.

### [MÉDIO] Dependências com CVEs conhecidas (alto/crítico) sem correção completa disponível

**◐ PARCIALMENTE CORRIGIDO** — rodado `npm audit fix` (sem `--force`) em `functions` e `hosting`: eliminou o **crítico** `websocket-driver` e reduziu o total de 25→17 (functions) e 17→11 (hosting) vulnerabilidades, sem breaking change (build e typecheck validados depois). **Não** foi feito upgrade forçado do `firebase-admin`/`firebase` (breaking change, exige janela de manutenção dedicada com testes de regressão, conforme orientação padrão) nem substituição do `xlsx` (sem correção disponível no registry). Mitigação parcial adicional: o achado Crítico #1 — principal via de exploração do `xlsx` com conteúdo controlado por atacante — já está fechado, então o `xlsx` só processa hoje arquivos fixos do bundle ou planilhas enviadas por admin (`uploadTenantTaxCodeMappingsExcel`), reduzindo bastante a superfície real. Recomenda-se agendar o upgrade major do `firebase-admin` e avaliar substituir `xlsx` numa janela dedicada.

- **Onde:** `functions/package.json` e `hosting/package.json`.
- **Causa raiz:** `npm audit` (rodado nesta auditoria) aponta:
  - **`xlsx@0.18.5`** (usado em `functions` e `hosting`, inclusive no fluxo de `uploadTenantTaxCodeMappingsExcel` e no achado Crítico #1) — Prototype Pollution ([GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6)) e ReDoS ([GHSA-5pgg-2g8v-p4x9](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9)), severidade **alta**, sem correção disponível no registry do npm para essa major.
  - **`websocket-driver`** (transitivo) — severidade **crítica**, corrigível via `npm audit fix`.
  - Cadeia `firebase-admin` → `@google-cloud/firestore` → `google-gax` → `uuid`/`retry-request`/`teeny-request` — múltiplas vulnerabilidades moderadas/altas, corrigíveis com upgrade major (`firebase-admin@14.x`, breaking change a testar).
  - No frontend, `firebase@10.14.1` traz `@firebase/auth`/`@firebase/firestore`/`@firebase/storage` dependentes de versões vulneráveis de `undici`.
- **Exploração:** Não testada em runtime nesta auditoria (fora do escopo de rodar o pacote vulnerável contra payload malicioso), mas o `xlsx` com Prototype Pollution é diretamente alcançável por um atacante através do achado Crítico #1 (arquivo controlado pelo atacante é passado a `XLSX.readFile`) e por `uploadTenantTaxCodeMappingsExcel` (admin-only, menor exposição).
- **Correção:** Rodar `npm audit fix` (sem `--force`) em ambos os pacotes para eliminar o que resolve sem breaking change; planejar upgrade dedicado de `firebase-admin`/`firebase` numa janela de manutenção com testes de regressão; para `xlsx`, avaliar migrar para o pacote publicado diretamente pela SheetJS (`https://cdn.sheetjs.com`) que recebe patches de segurança mais rápido que a última publicação no npm, ou substituir por uma alternativa mantida (`exceljs`).

### [MÉDIO] Nenhum rate limiting em endpoints sensíveis/custosos

**✅ CORRIGIDO** — criado `functions/src/services/rateLimiter.ts` (contador por janela fixa no Firestore, transacional, por `uid`+ação) e aplicado nas callables mais custosas/sensíveis: `uploadXML` e `processXMLDirect`/`processXMLManual` (60/5min), `reprocessXML`/`reprocessIntegration` (30/5min), `checkIntegrationStatusManual` (30/5min — chama a API real da Avalara), `avalaraAuth`/`avalaraAuthTest` (10/5min). Login continua sem camada própria (seguindo o SDK do Firebase Auth, que já tem proteção nativa contra força bruta); App Check não foi habilitado nesta correção (requer rollout gradual monitorado antes de aplicar enforcement — ver "Pendências pós-correção").

- **Onde:** Login é feito via `signInWithEmailAndPassword` do SDK do Firebase Auth direto do cliente ([hosting/src/services/authService.ts:194](hosting/src/services/authService.ts#L194)) — não passa por nenhum backend próprio. `uploadXML`, `processXMLDirect`, `reprocessXML`, `checkIntegrationStatusManual` (que chama a API real da Avalara) não têm nenhuma limitação de taxa por usuário/tenant.
- **Causa raiz:** Não existe nenhuma menção a `rateLimit`/quota em todo o código de `functions/src`. O Firebase Auth tem proteção nativa básica contra força bruta de senha (bloqueio progressivo), mas isso é do provedor, não do app — não há App Check configurado (nenhuma referência a `AppCheck`/`enforceAppCheck` no projeto) para impedir chamadas automatizadas às callables a partir de fora do app real.
- **Exploração:** Um usuário autenticado (ou um script com credenciais roubadas/válidas) pode chamar `uploadXML`/`processXMLDirect`/`checkIntegrationStatusManual` em loop, gerando custo real na API paga da Avalara e no Firestore/Storage, sem qualquer barreira de taxa.
- **Correção:** Introduzir contagem de chamadas por `tenantId`+`uid` com janela deslizante (Firestore counter ou Redis/Memorystore) nas callables mais custosas, e avaliar habilitar Firebase App Check nas funções sensíveis (`enforceAppCheck: true`) seguindo o rollout gradual descrito no runbook padrão (monitorar antes de aplicar enforcement).

### [MÉDIO] Ações de gestão de grupos/vínculos não geram nenhum registro de auditoria

**✅ CORRIGIDO** — criada a callable `logAdminEvent` (`functions/src/callables/logAdminEvent.ts`, admin-only via `requireAdmin`, allowlist fixa de ações) que grava a auditoria via Admin SDK. `logGroupAudit` no frontend (`authService.ts`) agora chama essa callable em vez de escrever direto (e bloqueado) em `/audit_logs`.

- **Onde:** [hosting/src/services/authService.ts:616-630](hosting/src/services/authService.ts#L616-L630) (`logGroupAudit`) chamado por `createGroup`, `updateGroup`, `deleteGroup`, `addUserToGroup`, `removeUserFromGroup`, `addClientToGroup`, `removeClientFromGroup` — todas essas escrevem direto no Firestore a partir do **frontend** (não por Cloud Function).
- **Causa raiz:** `logGroupAudit` tenta `addDoc(collection(firestore, 'audit_logs'), ...)`, mas a regra em [firestore.rules:161-164](firestore.rules#L161-L164) bloqueia **todo** acesso a `/audit_logs/{document=**}` (`allow read, write: if false;`), incluindo `create`. O `try/catch` ao redor da chamada engole o erro silenciosamente ("Não falhar a operação se a auditoria falhar").
- **Exploração:** Não é uma falha explorável para ganho de privilégio (as escritas em `/groups` e `/users` continuam corretamente restritas a admin pelas rules), mas é uma lacuna real de rastreabilidade: hoje, **nenhuma** criação/edição/exclusão de grupo, nem vínculo/desvínculo de cliente-usuário via grupos, fica registrada em qualquer log de auditoria do produto — mesmo sendo ações que definem quem acessa os dados de qual tenant.
- **Correção:** Mover a gestão de grupos para Cloud Functions callables (padrão já usado para `linkUserToClients`), que gravam auditoria via Admin SDK (que ignora as rules), em vez de escrita direta do cliente com uma tentativa de log fadada a falhar.

### [BAIXO] Chave de service account em disco no diretório do projeto

**⚠️ NÃO CORRIGIDO (ação manual do usuário, fora do escopo de código)** — mover/rotacionar essa chave é uma decisão operacional do ambiente local (pode afetar scripts que dependem do caminho atual) e não foi alterada nesta rodada. Ver "Pendências pós-correção".

- **Onde:** `account service key.json` (raiz do projeto).
- **Causa raiz:** É uma credencial real de service account do GCP (`type: service_account`, `project_id: integrador-xml`) presente em disco. Está corretamente listada no `.gitignore` e **confirmado que nunca foi commitada** (`git log --all --full-history` vazio para o arquivo, e busca por `BEGIN PRIVATE KEY` em todo o histórico não encontrou nada).
- **Exploração:** Nenhuma via Git. O risco é local: qualquer processo/pessoa com acesso à máquina de desenvolvimento (malware, backup não criptografado, compartilhamento de tela, outro usuário do mesmo SO) tem acesso direto às credenciais de admin do projeto GCP.
- **Correção:** Mover a chave para fora do diretório do projeto (ex.: `~/.config/gcloud/` ou variável de ambiente apontando para outro caminho), preferir Application Default Credentials (`gcloud auth application-default login`) para desenvolvimento local, e considerar rotacionar a chave por higiene (não por evidência de vazamento).

---

## O que está bem feito

- **Nenhum segredo (`.env`, `account service key.json`, tokens) foi commitado no histórico do Git** — confirmado com `git log --all --full-history` e busca por `BEGIN PRIVATE KEY` em todos os commits.
- **`clientSecret` da Avalara nunca é exposto ao frontend.** É armazenado exclusivamente no Google Secret Manager; o Firestore só guarda metadata (`hasSecret: true/false`), e o padrão é seguido consistentemente em `saveCredentialsSecurely`, `avalaraAuth`, `avalaraAuthTest`.
- **Escalonamento clássico de privilégio está fechado.** `/users/{uid}` só é gravável por `isAdmin()` nas Firestore Rules (create/update/delete), e todas as Cloud Functions que definem `role` (`createUserSecurely`) ou vínculos de tenant (`linkUserToClients`) fazem checagem de admin no servidor antes de escrever. Não existe caminho onde um usuário comum consiga gravar `role: admin` em si mesmo.
- **Isolamento multi-tenant de `/tenants` é reforçado corretamente pelas rules** (não só pelo código do frontend): `list` sem filtro é rejeitado para não-admins porque a regra exige `isTenantMember(tenantId)` por documento; leituras individuais (`getDoc`) só funcionam para tenants aos quais o usuário pertence.
- **XSS mitigado corretamente.** O único uso de `dangerouslySetInnerHTML` no projeto (`LogsPanel.tsx`, visualização de JSON com syntax highlight) escapa `&`, `<`, `>` antes de injetar HTML — confirmado que não é explorável mesmo com payload malicioso no conteúdo do JSON.
- **Headers de segurança bem configurados** no Hosting: HSTS com `preload`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` e uma CSP restritiva (sem `unsafe-inline`/`unsafe-eval` em `script-src`) aplicados a `**` — incluindo a rota raiz `/`.
- **Coleções legadas globais corretamente bloqueadas** (`/credentials`, `/integration_logs`, `/mapping_versions`, `/audit_logs` no nível raiz) com `allow read, write: if false;` explícito, evitando confusão com as versões corretas sob `/tenants/{tenantId}/...`.
- **Sem SQL/NoSQL injection nem uso de `eval`/`new Function`** em todo o código revisado.

---

## Prioridade de correção (status)

1. ✅ **Crítico #1** — corrigido: tenant exigido + `filePath` livre eliminado em `validateExternalData`/`getDataQualityReport`/`checkDataConsistency`.
2. ✅ **`cleanupExpiredData` pública** — migrada para `onSchedule` (gatilho nativo v2); não existe mais URL pública nem segredo a gerenciar.
3. ✅ **`integration_logs`/`integration_responses` forjáveis** — `create`/`update` bloqueados nas rules para o cliente.
4. ✅ **`/clients` cross-tenant** — regra de leitura corrigida para `isTenantMember`.
5. ✅ **Storage sem limite de tamanho/tipo**, ✅ **revogação de admin (`requireAdmin`)**, ◐ **dependências com CVE** (parcial — `websocket-driver` corrigido, `firebase-admin`/`xlsx` pendentes de janela dedicada), ✅ **rate limiting**, ✅ **auditoria de grupos** — todos tratados.
6. ⚠️ **Baixo — chave de service account em disco** — não alterado (ação manual do usuário).

## Pendências pós-correção (ação humana necessária)

Estas ações **não** foram executadas automaticamente por exigirem decisão/acesso fora do repositório de código:

1. **`cleanupExpiredData` agora é `onSchedule`** — no próximo deploy, o Firebase cria automaticamente o job do Cloud Scheduler correspondente. Se existir um job manual antigo apontando para a URL HTTP antiga (`.../cleanupExpiredData`), **remova-o no console do Cloud Scheduler** depois do deploy, para não rodar a limpeza duas vezes por dia.
2. **Deploy das mudanças** — `firestore.rules`, `storage.rules` e as Cloud Functions alteradas precisam ser publicadas (`firebase deploy --only firestore:rules,storage,functions`) para os fixes terem efeito em produção. Até lá, o código local está corrigido mas o ambiente publicado continua com as vulnerabilidades originais.
3. **Revisão de acesso a `validateExternalData`/`getDataQualityReport`/`checkDataConsistency` com `dataType: 'custom'`** — agora exige admin; se algum fluxo legítimo (fora do frontend, ex. script interno) dependia de um usuário comum enviar `filePath` arbitrário, esse fluxo vai passar a falhar com `permission-denied` — confirmar que não há esse uso antes do deploy (a auditoria não encontrou nenhuma chamada a partir de `hosting/src`).
4. **`account service key.json`** — mover para fora do diretório do projeto e preferir Application Default Credentials no ambiente de desenvolvimento local; rotacionar por higiene.
5. **Dependências pendentes** — planejar upgrade major do `firebase-admin`/`firebase` (breaking change) e avaliar substituir `xlsx` numa janela de manutenção com testes de regressão.
6. **Revalidar no nível da API/banco** — depois do deploy, reexecutar os caminhos de exploração descritos em cada achado (chamada direta à callable via `curl`/SDK, ou ao Firestore/Storage via SDK cliente autenticado como usuário comum) para confirmar `[OK]` onde antes era `[VULNERÁVEL]` — não validar apenas pela interface.
