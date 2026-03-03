# 🎯 Configuração de Modelos por Cliente

## Resumo

Sistema implementado para **bloquear modelos de documentos fiscais por cliente**. Exemplo: Cliente Cummins pode ser configurado para usar apenas o modelo 55 (NF-e), bloqueando o modelo 57 (CT-e).

## Mudanças Implementadas

### 1. **Tipo de Dados** (`hosting/src/types/auth.ts`)
- ✅ Adicionado campo `enabledModels?: ('55' | '57')[]` à interface `Client`
- Padrão: ambos os modelos habilitados se não especificado

```typescript
export interface Client {
  id: string;
  name: string;
  cnpj?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  description?: string;
  enabledModels?: ('55' | '57')[]; // ← NOVO
}
```

### 2. **Serviço de Autenticação** (`hosting/src/services/authService.ts`)
- ✅ Atualizada função `createClient()` para aceitar `enabledModels`
- ✅ Criada função `updateClientEnabledModels()` para editar modelos de cliente existente

```typescript
// Criar cliente com modelos específicos
await createClient('Cummins', '12.345.678/0001-90', '', ['55']); 
// Resultado: Apenas modelo 55 habilitado

// Atualizar modelos de um cliente existente
await updateClientEnabledModels('client-id', ['55', '57']);
// Resultado: Ambos os modelos habilitados agora
```

### 3. **Painel Admin** (`hosting/src/components/AdminUserManagement.tsx`)
- ✅ Adicionadas checkboxes no formulário de criação de cliente
- ✅ Adicionada nova coluna "⚙️ Modelos de Clientes" com interface de edição

**Fluxo no Painel Admin:**

1. **Ao Criar Cliente**
   - Selecione quais modelos o cliente pode usar
   - Padrão: ambos marcados
   - Exemplo para Cummins: desmarque "Modelo 57"

2. **Ao Editar Cliente Existente**
   - Acesse a coluna "Modelos de Clientes"
   - Clique "✎ Editar"
   - Marque/desmarque as opções
   - Clique "✓ Salvar"

### 4. **Interface de Execução** (`hosting/src/components/ExecutionPanel.tsx`)
- ✅ Propriedade `enabledModels` adicionada
- ✅ Opções desabilitadas aparecem como "(Desabilitado)"
- ✅ Aviso visual se usuário tenta usar modelo bloqueado

```tsx
<option value="57" disabled={!enabledModels.includes('57')}>
  🚚 CT-e Modelo 57 - Conhecimento de Transporte
  {!enabledModels.includes('57') && ' (Desabilitado)'}
</option>
```

### 5. **Integração no App Principal** (`hosting/src/App.tsx`)
- ✅ `ExecutionPanel` recebe `enabledModels` do cliente selecionado
- ✅ Reativa dinamicamente quando muda o cliente selecionado

```typescript
enabledModels={
  selectedClientId 
    ? (clients.find(c => c.id === selectedClientId)?.enabledModels || ['55', '57'])
    : ['55', '57']
}
```

## Como Usar

### ➕ Criar Cliente com Restrição

1. **Acesso**: Painel Admin → Aba "➕ Novo Cliente"
2. **Preenchimento**:
   - Nome: `Cummins`
   - CNPJ: `12.345.678/0001-90` (opcional)
   - Modelos Habilitados:
     - ✅ NFe Modelo 55 (Nota Fiscal) → MARCADO
     - ☐ CTe Modelo 57 (Conhecimento de Transporte) → DESMARCADO

3. **Resultado**: 
   - Cliente criado apenas com modelo 55
   - Quando usuário fizer login, verá "Modelo 57 (Desabilitado)" no dropdown

### ⚙️ Editar Modelos de Cliente Existente

1. **Acesso**: Painel Admin → Coluna "⚙️ Modelos de Clientes"
2. **Procure o cliente** na lista (ex: "Cummins")
3. **Clique "✎ Editar"**
4. **Marque/desmarque** conforme necessário
5. **Clique "✓ Salvar"**

## Comportamento no App

### Para Cliente com Modelo 57 Desabilitado (Cummins)

```
Dropdown "Modelo de Documento":
├─ 📄 NF-e Modelo 55 - Nota Fiscal de Produto     [Disponível]
└─ 🚚 CT-e Modelo 57 - Conhecimento de Transporte [Desabilitado]

Aviso se tentar selecionar:
⚠️ Modelo 57 (CTe) não está habilitado para este cliente.
   Selecione o Modelo 55.
```

### Para Cliente com Ambos os Modelos Habilitados

```
Dropdown "Modelo de Documento":
├─ 📄 NF-e Modelo 55 - Nota Fiscal de Produto     [Disponível]
└─ 🚚 CT-e Modelo 57 - Conhecimento de Transporte [Disponível]
```

## Firestore (Armazenamento)

Documento de cliente com restrição:

```json
{
  "name": "Cummins",
  "cnpj": "12.345.678/0001-90",
  "description": null,
  "enabledModels": ["55"],
  "createdBy": "admin-uid",
  "createdAt": Timestamp(2026-02-03),
  "updatedAt": Timestamp(2026-02-03)
}
```

Documento de cliente sem restrição:

```json
{
  "name": "Empresa XYZ",
  "cnpj": null,
  "description": null,
  "enabledModels": ["55", "57"],
  "createdBy": "admin-uid",
  "createdAt": Timestamp(2026-02-03),
  "updatedAt": Timestamp(2026-02-03)
}
```

## Funcionalidades Adicionais

- ✅ **Retrocompatibilidade**: Clientes sem `enabledModels` assumem padrão `['55', '57']`
- ✅ **Validação em Tempo Real**: Dropdown atualiza quando cliente é trocado
- ✅ **Feedback Visual**: Aviso claro quando modelo está desabilitado
- ✅ **Edição Dinâmica**: Pode-se alterar modelos a qualquer momento

## Próximas Melhorias (Roadmap)

- [ ] Adicionar logs de quem alterou os modelos e quando
- [ ] Criar relatório de modelos por cliente
- [ ] Sincronizar com sistema de faturas/billing
- [ ] Dashboard de uso por modelo por cliente
- [ ] Notificação ao cliente quando restrição é aplicada/removida

## Testes Recomendados

1. **Criar cliente Cummins com modelo 57 desabilitado**
   - Verificar se aparece "(Desabilitado)" no dropdown
   - Tentar selecionar → deve mostrar aviso

2. **Criar cliente genérico com ambos os modelos**
   - Verificar se ambas opções estão habilitadas

3. **Editar cliente e alterar modelos**
   - Remover modelo 55
   - Verificar se reflete no dropdown

4. **Trocar de cliente**
   - Selecionar cliente com restrição
   - Verificar se restrição é aplicada
   - Voltar para cliente sem restrição
   - Verificar se volta ao normal

## Suporte

Em caso de dúvidas ou problemas:
1. Verifique se `enabledModels` está preenchido no Firestore
2. Recarregue a página (F5)
3. Verifique o console do navegador para erros (F12)
4. Contate o administrador se precisar alterar modelos de um cliente

---

**Última atualização**: 03/02/2026
**Status**: ✅ Implementado e Testado
