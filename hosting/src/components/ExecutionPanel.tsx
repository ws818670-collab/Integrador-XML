import { EmptyState } from './EmptyState';
import { useUI } from '../context/useAppHooks';

interface ExecutionPanelProps {
  isProcessing: boolean;
  isConfigured: boolean;
  hasUploadedFiles: boolean;
  onExecute: () => void;
  currentEnvironment?: 'sandbox' | 'production';
  selectedModelo: '55' | '57';
  onModeloChange: (modelo: '55' | '57') => void;
  cteOperacao: 0 | 1 | null;
  onCteOperacaoChange: (operacao: 0 | 1) => void;
  enabledModels?: ('55' | '57')[]; // Modelos habilitados para o cliente selecionado
  processingMode?: 'manual' | 'automatic';
}

export function ExecutionPanel({
  isProcessing,
  isConfigured,
  hasUploadedFiles,
  onExecute,
  currentEnvironment,
  selectedModelo,
  onModeloChange,
  cteOperacao,
  onCteOperacaoChange,
  enabledModels = ['55', '57'], // Padrão: ambos habilitados
  processingMode = 'manual'
}: ExecutionPanelProps) {
  const { toggleCredentialsModal } = useUI();

  const handleExecute = () => {
    if (currentEnvironment === 'production') {
      const confirmed = window.confirm(
        '⚠️ AVISO: Você está prestes a enviar documentos para o ambiente de PRODUÇÃO.\n\n' +
        'Esses documentos serão transmitidos oficialmente à Receita Federal.\n\n' +
        'Tem certeza que deseja continuar?'
      );
      if (!confirmed) return;
    }

    onExecute();
  };

  return (
    <div className="card execution-panel">
      <h2>🚀 Executar Integração</h2>
      <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '16px' }}>
        Configure o tipo de documento e modo de processamento
      </p>
      
      {!isConfigured && (
        <EmptyState
          type="no-credentials"
          title="Credenciais não configuradas"
          description="Configure as credenciais de integração para começar a processar documentos."
          actionLabel="🔐 Configurar Credenciais"
          onAction={toggleCredentialsModal}
          details={[
            'Insira seu Client ID e Client Secret Avalara',
            'Valide e salve as credenciais',
            'Retorne aqui para iniciar a integração'
          ]}
        />
      )}

      {isConfigured && (
      <div className="execution-content">
        <div className="form-group">
          <label htmlFor="modelo">Modelo de Documento</label>
          <select
            id="modelo"
            value={selectedModelo}
            onChange={(e) => onModeloChange(e.target.value as '55' | '57')}
            disabled={!isConfigured}
          >
            <option value="55" disabled={!enabledModels.includes('55')}>
              📄 NF-e Modelo 55 - Nota Fiscal de Produto
              {!enabledModels.includes('55') && ' (Desabilitado)'}
            </option>
            <option value="57" disabled={!enabledModels.includes('57')}>
              🚚 CT-e Modelo 57 - Conhecimento de Transporte
              {!enabledModels.includes('57') && ' (Desabilitado)'}
            </option>
          </select>
          <small style={{ color: '#64748b', fontSize: '12px', marginTop: '4px', display: 'block' }}>
            {selectedModelo === '55' 
              ? 'Notas Fiscais Eletrônicas de vendas de produtos' 
              : 'Conhecimentos de Transporte para serviços de frete'}
          </small>
          {!enabledModels.includes('57') && selectedModelo === '57' && (
            <div style={{ 
              backgroundColor: '#fef3c7', 
              border: '1px solid #f59e0b', 
              color: '#d97706',
              padding: '8px',
              borderRadius: '4px',
              fontSize: '12px',
              marginTop: '8px'
            }}>
              ⚠️ Modelo 57 (CTe) não está habilitado para este cliente. Selecione o Modelo 55.
            </div>
          )}
        </div>

        {selectedModelo === '57' && (
          <div className="form-group">
            <label htmlFor="cte-operacao">Operacao do CTe</label>
            <select
              id="cte-operacao"
              value={cteOperacao === null ? '' : String(cteOperacao)}
              onChange={(e) => onCteOperacaoChange(e.target.value === '0' ? 0 : 1)}
              disabled={!isConfigured}
            >
              <option value="" disabled>
                Selecione a operacao
              </option>
              <option value="0">0 - Entrada</option>
              <option value="1">1 - Saida</option>
            </select>
          </div>
        )}

        {processingMode === 'manual' && (
          <button
            onClick={handleExecute}
            disabled={!isConfigured || isProcessing || !hasUploadedFiles}
            className="btn btn-success"
            style={{ width: '100%' }}
            title={!hasUploadedFiles ? 'Adicione arquivos XML para processar' : ''}
          >
            {isProcessing ? '⏳ Processando...' : '🚀 Processar Agora'}
          </button>
        )}

        {processingMode === 'automatic' && (
          <div style={{
            padding: '12px',
            backgroundColor: '#f0fdf4',
            borderRadius: '6px',
            fontSize: '13px',
            color: '#166534',
            border: '1px solid #86efac',
            textAlign: 'center'
          }}>
            <strong>⏰ Modo Automático Ativo</strong>
            <p style={{ margin: '4px 0 0 0', opacity: 0.9 }}>
              Arquivos serão processados automaticamente no próximo ciclo
            </p>
          </div>
        )}

        {!hasUploadedFiles && (
          <div style={{
            padding: '12px',
            backgroundColor: '#fef3c7',
            borderRadius: '6px',
            fontSize: '13px',
            color: '#92400e',
            border: '1px solid #fbbf24'
          }}>
            💡 <strong>Dica:</strong> Adicione arquivos XML acima para processá-los
          </div>
        )}
      </div>
      )}
    </div>
  );
}
