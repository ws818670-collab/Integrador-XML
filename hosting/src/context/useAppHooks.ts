import { useContext } from 'react';
import { AppContext, type AppContextType } from './AppProvider';

/**
 * useApp: Hook para acessar o contexto global
 * Lança erro se usado fora do AppProvider
 */
export function useApp(): AppContextType {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
}

/**
 * useAuth: Hook para acessar estado de autenticação
 */
export function useAuth() {
  const { state, actions } = useApp();
  return {
    isAuthenticated: state.auth.isAuthenticated,
    isLoading: state.auth.isLoading,
    userEmail: state.auth.userEmail,
    userProfile: state.auth.userProfile,
    sessionExpired: state.auth.sessionExpired,
    logout: actions.logout,
    setAuthState: actions.setAuthState,
  };
}

/**
 * useClients: Hook para acessar clientes
 */
export function useClients() {
  const { state, actions } = useApp();
  return {
    clients: state.clients.list,
    selectedClientId: state.clients.selectedId,
    selectClient: actions.selectClient,
    setClients: actions.setClients,
  };
}

/**
 * useCredentials: Hook para acessar credenciais
 */
export function useCredentials() {
  const { state, actions } = useApp();
  return {
    clientId: state.credentials.clientId,
    environment: state.credentials.environment,
    validated: state.credentials.validated,
    savedAt: state.credentials.savedAt,
    hasSecret: state.credentials.hasSecret,
    setCredentials: actions.setCredentials,
    clearCredentials: actions.clearCredentials,
  };
}

/**
 * useFiles: Hook para acessar files upload
 */
export function useFiles() {
  const { state, actions } = useApp();
  return {
    uploaded: state.files.uploaded,
    selectedModelo: state.files.selectedModelo,
    cteOperacao: state.files.cteOperacao,
    addFiles: actions.addFiles,
    removeFile: actions.removeFile,
    clearFiles: actions.clearFiles,
    setSelectedModelo: actions.setSelectedModelo,
    setCteOperacao: actions.setCteOperacao,
    updateFileProgress: actions.updateFileProgress,
    replaceFile: actions.replaceFile,
    revalidateFile: actions.revalidateFile,
  };
}

/**
 * useProcessing: Hook para acessar estado de processamento
 */
export function useProcessing() {
  const { state, actions } = useApp();
  return {
    isProcessing: state.processing.isProcessing,
    mode: state.processing.mode,
    automaticInterval: state.processing.automaticInterval,
    currentProgressStage: state.processing.currentProgressStage,
    uploadProgress: state.processing.uploadProgress,
    conversionProgress: state.processing.conversionProgress,
    submissionProgress: state.processing.submissionProgress,
    confirmationProgress: state.processing.confirmationProgress,
    error: state.processing.error,
    resultMessage: state.processing.resultMessage,
    resultType: state.processing.resultType,
    logs: state.processing.logs,
    batchResults: state.processing.batchResults,
    startProcessing: actions.startProcessing,
    stopProcessing: actions.stopProcessing,
    setProcessingMode: actions.setProcessingMode,
    setAutomaticInterval: actions.setAutomaticInterval,
    setProgressStage: actions.setProgressStage,
    setProgress: actions.setProgress,
    setProcessingError: actions.setProcessingError,
    addProcessLog: actions.addProcessLog,
    clearProcessLogs: actions.clearProcessLogs,
    setBatchResults: actions.setBatchResults,
    setProcessingResult: actions.setProcessingResult,
  };
}

/**
 * useLogs: Hook para acessar logs
 */
export function useLogs() {
  const { state, actions } = useApp();
  return {
    integrationLogs: state.logs.integrationLogs,
    selectedLogId: state.logs.selectedLogId,
    productionConfirmOpen: state.logs.productionConfirmOpen,
    productionConfirmData: state.logs.productionConfirmData,
    isLogsLoading: state.logs.isLogsLoading,
    logsError: state.logs.logsError,
    setIntegrationLogs: actions.setIntegrationLogs,
    selectLog: actions.selectLog,
    openProductionConfirm: actions.openProductionConfirm,
    closeProductionConfirm: actions.closeProductionConfirm,
    refreshLogs: actions.refreshLogs,
  };
}

/**
 * useUI: Hook para acessar estado de UI
 */
export function useUI() {
  const { state, actions } = useApp();
  return {
    environmentSelectorOpen: state.ui.environmentSelectorOpen,
    profileModalOpen: state.ui.profileModalOpen,
    credentialsModalOpen: state.ui.credentialsModalOpen,
    currentView: state.ui.currentView,
    executionDetailsDrawerId: state.ui.executionDetailsDrawerId,
    toast: state.ui.toast,
    toggleEnvironmentSelector: actions.toggleEnvironmentSelector,
    toggleProfileModal: actions.toggleProfileModal,
    toggleCredentialsModal: actions.toggleCredentialsModal,
    setCurrentView: actions.setCurrentView,
    openExecutionDetails: actions.openExecutionDetails,
    closeExecutionDetails: actions.closeExecutionDetails,
    showToast: actions.showToast,
    clearToast: actions.clearToast,
  };
}

/**
 * useExecutionDetails: Hook para controlar drawer de detalhes de execução
 */
export function useExecutionDetails() {
  const { state, actions } = useApp();
  return {
    executionDetailsDrawerId: state.ui.executionDetailsDrawerId,
    openExecutionDetails: actions.openExecutionDetails,
    closeExecutionDetails: actions.closeExecutionDetails,
    integrationLogs: state.logs.integrationLogs,
  };
}

/**
 * usePreferences: Hook para acessar e modificar preferências do usuário
 */
export function usePreferences() {
  const { state, actions } = useApp();
  return {
    preferences: state.preferences,
    preferencesLoading: state.preferencesLoading,
    setPreferences: actions.setPreferences,
    setTheme: actions.setTheme,
    setDensity: actions.setDensity,
    setLogsDefaults: actions.setLogsDefaults,
  };
}
