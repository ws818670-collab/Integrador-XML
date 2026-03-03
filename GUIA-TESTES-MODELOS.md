# 🧪 Guia de Testes - Configuração de Modelos por Cliente

## ✅ Pré-requisitos

- Sistema rodando localmente ou em produção
- Acesso de admin
- Painel de Gestão aberto

---

## 🧪 Teste 1: Criar Cliente COM Restrição

### Objetivo
Criar cliente "Teste Restrição" apenas com modelo 55 (modelo 57 bloqueado).

### Passos

1. **Abra o Painel Admin**
   - Login como: `william.wfs.santos@hotmail.com`
   - Clique no ícone de admin ou aba "Gestão Centralizada"

2. **Acesse a Coluna "➕ Novo Cliente"**
   - Visualizar segunda coluna da esquerda

3. **Preencha o Formulário**
   ```
   Nome da Empresa: Teste Restrição
   CNPJ (opcional): 11.111.111/0001-11
   Descrição (opcional): Cliente para testes com modelo 57 bloqueado
   ```

4. **Configure Modelos Habilitados**
   - ✅ NFe Modelo 55 (Nota Fiscal) → MARCADO
   - ☐ CTe Modelo 57 (Conhecimento de Transporte) → DESMARCADO

5. **Clique em "✔️ Criar Cliente"**
   - Sucesso: `✅ Cliente Teste Restrição criado!`

6. **Verifique na Coluna "📋 Permissões de Modelos"**
   - Localize "Teste Restrição"
   - Deve aparecer:
     ```
     ✅ Modelo 55 (NF-e)              ATIVO
     ❌ Modelo 57 (CT-e)           BLOQUEADO
     ```

### ✅ Resultado Esperado
```
┌─────────────────────────────────┐
│ 🏢 Teste Restrição              │
│ CNPJ: 11.111.111/0001-11        │
├─────────────────────────────────┤
│ ✅ Modelo 55 (NF-e)      ATIVO  │
│ ❌ Modelo 57 (CT-e)   BLOQUEADO │
└─────────────────────────────────┘
```

---

## 🧪 Teste 2: Editar Cliente e Alterar Modelos

### Objetivo
Editar "Teste Restrição" e habilitar modelo 57.

### Passos

1. **Acesse Coluna "📋 Permissões de Modelos"**

2. **Localize "Teste Restrição"**

3. **Clique em "✎ Editar Modelos"**
   - Card muda para azul (#eff6ff)
   - Agora vê opções editáveis

4. **Clique no Card do Modelo 57**
   ```
   ☐ → ☑️ (checkbox marca)
   ✕ BLOQUEADO → ✓ ATIVO (muda cor para verde)
   ```

5. **Clique em "💾 Salvar Alterações"**
   - Sucesso: `✅ Modelos atualizados com sucesso!`

6. **Verifique o Status**
   - Agora deve aparecer:
     ```
     ✅ Modelo 55 (NF-e)      ATIVO
     ✅ Modelo 57 (CT-e)      ATIVO
     ```

### ✅ Resultado Esperado
Ambos os modelos aparecem como ✅ ATIVO

---

## 🧪 Teste 3: Bloquear Modelo 57 Novamente

### Objetivo
Remover o modelo 57 (voltar ao bloqueado).

### Passos

1. **Clique em "✎ Editar Modelos"** (mesmo cliente)

2. **Clique no Card do Modelo 57**
   ```
   ☑️ → ☐ (checkbox desmarca)
   ✓ ATIVO → ✕ BLOQUEADO (muda cor para vermelho)
   ```

3. **Clique em "💾 Salvar Alterações"**

4. **Verifique o Status**
   - Voltar a:
     ```
     ✅ Modelo 55 (NF-e)      ATIVO
     ❌ Modelo 57 (CT-e)   BLOQUEADO
     ```

### ✅ Resultado Esperado
Volta ao estado inicial com modelo 57 bloqueado

---

## 🧪 Teste 4: Verificar Bloqueio no App Principal

### Objetivo
Confirmar que o modelo 57 fica desabilitado no dropdown principal.

### Passos

1. **Faça Logout**
   - Clique "Sair"

2. **Faça Login com Usuário Comum**
   ```
   Email: teste@qa.com (ou outro usuário normal)
   Senha: Teste123
   ```

3. **Vincule o Cliente "Teste Restrição" ao Usuário**
   - Admin → Coluna "🔗 Associar"
   - Arraste usuário para cliente
   - Ou use painel de clientes

4. **Faça Login Novamente com Usuário Comum**

5. **Selecione "Teste Restrição" no Dropdown de Clientes**
   - Lado esquerdo da tela

6. **Verifique o Dropdown "Modelo de Documento"**
   - Em "🚀 Executar Integração"
   
7. **Esperado:**
   ```
   ☑️ 📄 NF-e Modelo 55         [Disponível]
   ☐ 🚚 CT-e Modelo 57          [Desabilitado]
   
   ⚠️ Aviso (se tentar clicar):
   "Modelo 57 (CTe) não está habilitado 
    para este cliente. Selecione o Modelo 55."
   ```

### ✅ Resultado Esperado
Modelo 57 aparece desabilitado no dropdown

---

## 🧪 Teste 5: Cummins Real

### Objetivo
Verificar cliente Cummins existente (se houver).

### Passos

1. **Abra o Painel Admin**

2. **Procure "Cummins" na Coluna "📋 Permissões de Modelos"**

3. **Se Encontrar:**
   - Verifique status atual dos modelos
   - Se modelo 57 está bloqueado, tudo OK

4. **Se NÃO Encontrar:**
   - Cliente não foi criado ainda
   - Pode criar seguindo "Teste 1"

5. **Se Encontrar e Modelo 57 ESTÁ ATIVO:**
   - Clique "✎ Editar Modelos"
   - Desmarque Modelo 57
   - Clique "💾 Salvar Alterações"

### ✅ Resultado Esperado
Cummins com modelo 57 bloqueado

---

## 🎨 Testes de Interface

### Teste 6: Responsividade Visual

```
Durante Edição:
├─ Card fica azul (#eff6ff) ✓
├─ Bordas ficam azuis (#3b82f6) ✓
├─ Checkboxes maiores (18px) ✓
├─ Badges mudam de cor ✓
└─ Transições suaves ✓
```

### Teste 7: Feedback Imediato

```
Ao clicar no card do modelo:
├─ Checkbox marca/desmarca ✓
├─ Badge muda cor ✓
├─ Fundo muda cor ✓
└─ Imediato (sem delay) ✓
```

### Teste 8: Ações

```
Botões durante edição:
├─ "💾 Salvar Alterações" [verde] ✓
├─ "✕ Cancelar" [cinza] ✓
├─ Hover muda cor ✓
└─ Cliques funcionam ✓
```

---

## 🔍 Testes de Validação

### Teste 9: Retrocompatibilidade

```
Cliente criado antes da atualização:
├─ Sem campo enabledModels ✓
├─ Assume padrão ['55', '57'] ✓
├─ Aparece como "✅ ✅" ✓
└─ Pode editar normalmente ✓
```

### Teste 10: Firestore Persistence

```
Após salvar em "Teste Restrição":
├─ Vai ao Firestore
├─ Campo enabledModels = ['55']
├─ Recarrega página → mantém valores ✓
└─ Múltiplas abas sincronizam ✓
```

---

## 📊 Checklist de Validação

```
Criar Cliente:
  ☐ Checkboxes aparecem na criação
  ☐ Padrão: ambos marcados
  ☐ Consegue desmarcar
  ☐ Salva corretamente

Visualizar Modelos:
  ☐ Coluna "📋 Permissões" aparece
  ☐ Clientes listados corretamente
  ☐ Status ✅ ou ❌ visual claro
  ☐ Badges com cores corretas

Editar Modelos:
  ☐ Botão "✎ Editar Modelos" funciona
  ☐ Card fica azul
  ☐ Checkboxes são clicáveis
  ☐ Feedback imediato
  ☐ Botão "💾 Salvar" funciona
  ☐ Sucesso: "✅ Modelos atualizados"

Bloquear no App:
  ☐ Modelo bloqueado aparece desabilitado
  ☐ Texto "(Desabilitado)" visível
  ☐ Não permite selecionar
  ☐ Aviso aparece se tentar

Performance:
  ☐ Transições suaves
  ☐ Sem delays desnecessários
  ☐ Responsivo ao clique
  ☐ Carrega dados rápido
```

---

## 🐛 Troubleshooting Testes

### Problema: Modelos não salvam
**Solução**:
- Verifique se está logado como admin
- Recarregue a página (F5)
- Verifique console (F12) para erros

### Problema: Modelo 57 continua disponível
**Solução**:
- Recarregue a página
- Limpe cache (Ctrl+Shift+Del)
- Verifique Firestore se enabledModels está correto

### Problema: Interface não aparece intuitiva
**Solução**:
- Aumente zoom (Ctrl++)
- Verifique navegador (Chrome/Firefox recomendado)
- Relate o problema ao admin

---

## ✅ Conclusão do Teste

Se TODOS os testes passarem:

```
✅ Funcionalidade implementada corretamente
✅ Interface intuitiva e responsiva
✅ Dados persistem no Firestore
✅ Bloqueio efetivo no app principal
✅ Pronto para produção
```

---

**Data**: 03/02/2026
**Versão**: 1.0
**Status**: Testes Prontos
