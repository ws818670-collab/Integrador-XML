import { useClients, useCredentials, useFiles } from '../context';

/**
 * ReadinessChecklist: Assistente de validação pré-processamento
 * Valida: cliente, credenciais, XMLs, modelo antes de permitir processamento
 * Exibido na MainPage - evita erros, torna fluxo à prova de falhas
 */
export function ReadinessChecklist() {
  const { selectedClientId, clients } = useClients();
  const { validated: credentialsValid, clientId: credentialsClientId } = useCredentials();
  const { uploaded: files, selectedModelo, cteOperacao } = useFiles();

  // Obter modelos habilitados do cliente selecionado
  const selectedClient = clients.find(c => c.id === selectedClientId);
  const enabledModels = selectedClient?.enabledModels || ['55', '57'];

  // Validações
  const hasClientSelected = !!selectedClientId;
  const hasValidCredentials = credentialsValid && credentialsClientId !== null;
  const hasFilesUploaded = files.length > 0;
  const hasValidModelo = selectedModelo && 
    ((selectedModelo === '55' && enabledModels.includes('55')) || 
     (selectedModelo === '57' && enabledModels.includes('57') && cteOperacao !== null));
  const allChecksPassed = hasClientSelected && hasValidCredentials && hasFilesUploaded && hasValidModelo;

  // Item do checklist
  const CheckItem = ({ 
    label, 
    passed, 
    details 
  }: { 
    label: string; 
    passed: boolean; 
    details?: string;
  }) => (
    <div style={{
      padding: 'var(--density-list-item-padding)',
      borderRadius: '6px',
      backgroundColor: passed ? '#f0fdf4' : '#fef2f2',
      border: `1px solid ${passed ? '#d1fae5' : '#fecaca'}`,
      marginBottom: 'var(--density-list-item-gap)',
      transition: 'all 0.2s',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--density-list-item-gap)',
        marginBottom: details ? '6px' : 0,
      }}>
        <span style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '20px',
          height: '20px',
          borderRadius: '50%',
          backgroundColor: passed ? '#10b981' : '#ef4444',
          color: 'white',
          fontSize: '12px',
          fontWeight: 'bold',
        }}>
          {passed ? '✓' : '✕'}
        </span>
        <span style={{
          fontSize: '14px',
          fontWeight: '500',
          color: passed ? '#047857' : '#991b1b',
        }}>
          {label}
        </span>
      </div>
      {details && (
        <div style={{
          marginLeft: '30px',
          fontSize: '12px',
          color: passed ? '#059669' : '#dc2626',
        }}>
          {details}
        </div>
      )}
    </div>
  );

  return (
    <div style={{
      backgroundColor: 'white',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      padding: 'var(--density-card-padding)',
      marginBottom: 'var(--density-section-margin)',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--density-card-gap)',
        marginBottom: 'var(--density-card-gap)',
      }}>
        <span style={{
          fontSize: '20px',
        }}>
          📋
        </span>
        <h2 style={{
          margin: 0,
          fontSize: '16px',
          fontWeight: '600',
          color: '#0f172a',
        }}>
          Pré-check de Prontidão
        </h2>
        {allChecksPassed && (
          <span style={{
            marginLeft: 'auto',
            padding: '4px 10px',
            backgroundColor: '#d1fae5',
            color: '#065f46',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: '500',
          }}>
            ✓ Tudo pronto!
          </span>
        )}
      </div>

      {/* Description */}
      <p style={{
        margin: '0 0 16px 0',
        fontSize: '13px',
        color: '#64748b',
        lineHeight: '1.5',
      }}>
        Complete as validações abaixo para garantir um processamento sem erros. Todos os itens devem estar marcados.
      </p>

      {/* Checklist Items */}
      <CheckItem
        label="Cliente Selecionado"
        passed={hasClientSelected}
        details={hasClientSelected ? '✓ Cliente configurado' : '⊗ Selecione um cliente na dropdown acima'}
      />

      <CheckItem
        label="Credenciais Validadas"
        passed={hasValidCredentials}
        details={hasValidCredentials 
          ? '✓ Credenciais Avalara configuradas e testadas' 
          : '⊗ Configure e valide as credenciais Avalara'}
      />

      <CheckItem
        label="XMLs Carregados"
        passed={hasFilesUploaded}
        details={hasFilesUploaded 
          ? `✓ ${files.length} arquivo(s) pronto(s)` 
          : '⊗ Faça upload de pelo menos um arquivo XML'}
      />

      <CheckItem
        label="Modelo/Operação Selecionado"
        passed={hasValidModelo}
        details={hasValidModelo 
          ? `✓ NF-e Modelo ${selectedModelo}${selectedModelo === '57' ? ` - CTe ${cteOperacao === 0 ? 'Entrada' : 'Saída'}` : ''}` 
          : selectedModelo && !enabledModels.includes(selectedModelo)
            ? `⊗ Modelo ${selectedModelo} está desabilitado para este cliente (habilitado: ${enabledModels.join(', ')})`
            : '⊗ Selecione modelo e (se CTe) a operação'}
      />

      {/* Summary Section */}
      <div style={{
        marginTop: '20px',
        padding: '12px',
        backgroundColor: allChecksPassed ? '#f0fdf4' : '#fef2f2',
        borderRadius: '6px',
        border: `1px solid ${allChecksPassed ? '#d1fae5' : '#fecaca'}`,
      }}>
        <p style={{
          margin: 0,
          fontSize: '13px',
          fontWeight: '500',
          color: allChecksPassed ? '#047857' : '#991b1b',
        }}>
          {allChecksPassed 
            ? '✓ Todos os itens validados. Você pode processar agora!' 
            : `⊗ ${[!hasClientSelected, !hasValidCredentials, !hasFilesUploaded, !hasValidModelo].filter(Boolean).length} item(ns) pendente(s)`}
        </p>
      </div>

      {/* Warning if not all pass */}
      {!allChecksPassed && (
        <div style={{
          marginTop: '12px',
          padding: '10px',
          backgroundColor: '#fffbeb',
          border: '1px solid #fde68a',
          borderRadius: '6px',
          fontSize: '12px',
          color: '#92400e',
        }}>
          💡 <strong>Dica:</strong> O botão "Processar Agora" será habilitado quando todos os itens forem validados.
        </div>
      )}
    </div>
  );
}
