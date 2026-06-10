import React, { createContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { onAuthStateChangedListener, getUserProfile, getClientsByIds, getClientsByGroups, listAllClients, logoutUser } from '../services/authService';
import type { UserProfile, Client } from '../types/auth';
import type { IntegrationLog } from '../services/xmlService';
import { fetchIntegrationLogs } from '../services/xmlService';
import type { UserPreferences } from '../types/preferences';
import { auth, firestore } from '../firebase-config';
import { doc, getDoc } from 'firebase/firestore';
import { DEFAULT_PREFERENCES, getUserPreferences, saveUserPreferences, mergePreferences } from '../services/preferencesService';
import { useTheme } from '../hooks/useTheme';
import { useDensity } from '../hooks/useDensity';

/**
 * GlobalAppState: Estado centralizado da aplicação
 * Elimina prop drilling entre componentes
 */
export interface GlobalAppState {
  // Auth State
  auth: {
    isAuthenticated: boolean;
    isLoading: boolean;
    userEmail: string | null;
    userProfile: UserProfile | null;
    sessionExpired: boolean;
  };

  // Clients State
  clients: {
    list: Client[];
    selectedId: string | null;
  };

  // Credentials State
  credentials: {
    clientId: string | null;
    environment: 'sandbox' | 'production';
    validated: boolean;
    savedAt: Date | null;
    hasSecret: boolean;
  };

  // Files State
  files: {
    uploaded: Array<{
      id: string;
      name: string;
      size: number;
      modelo?: '55' | '57';
      filePath?: string;
      uploadedAt: Date;
      file: File;
      // Progress tracking por arquivo
      status: 'pending' | 'uploading' | 'parsing' | 'validating' | 'success' | 'failed' | 'replaced';
      uploadProgress: number; // 0-100
      parseProgress: number; // 0-100
      validationProgress: number; // 0-100
      error: string | null;
      lastUpdated: Date;
    }>;
    selectedModelo: '55' | '57';
    cteOperacao: 0 | 1 | null;
  };

  // Processing State
  processing: {
    isProcessing: boolean;
    mode: 'manual' | 'automatic';
    automaticInterval: number;
    currentProgressStage: 'upload' | 'conversion' | 'submission' | 'confirmation' | null;
    uploadProgress: number;
    conversionProgress: number;
    submissionProgress: number;
    confirmationProgress: number;
    error: string | null;
    resultMessage: string | null;
    resultType: 'success' | 'error' | null;
    logs: string[];
    batchResults: Array<{
      fileName: string;
      modelo: '55' | '57';
      status: 'pending' | 'processing' | 'success' | 'failed';
      correlationId?: string;
      message?: string;
      technicalLogs?: string[];
    }>;
  };

  // Logs State
  logs: {
    integrationLogs: IntegrationLog[];
    selectedLogId: string | null;
    productionConfirmOpen: boolean;
    productionConfirmData: {
      clientLabel: string;
      environmentLabel: string;
      totalFiles: number;
      modelosResumo: string;
      cteOperacao: 'Entrada' | 'Saida' | 'N/A';
      previewText: string;
    } | null;
  };

  // UI State
  ui: {
    environmentSelectorOpen: boolean;
    profileModalOpen: boolean;
    credentialsModalOpen: boolean;
    currentView: 'main' | 'logs' | 'admin';
    executionDetailsDrawerId: string | null;
    toast: { message: string; type: 'info' | 'success' | 'warning' | 'error' } | null;
  };

  // Preferences State
  preferences: UserPreferences;
  preferencesLoading: boolean;
}

/**
 * AppContextType: Contexto + ações
 */
export interface AppContextType {
  state: GlobalAppState;
  actions: {
    // Auth actions
    setAuthState: (auth: GlobalAppState['auth']) => void;
    logout: () => void;

    // Client actions
    setClients: (clients: Client[]) => void;
    selectClient: (clientId: string | null) => void;

    // Credentials actions
    setCredentials: (creds: Partial<GlobalAppState['credentials']>) => void;
    clearCredentials: () => void;

    // Files actions
    addFiles: (files: GlobalAppState['files']['uploaded']) => void;
    removeFile: (fileId: string) => void;
    clearFiles: () => void;
    setSelectedModelo: (modelo: '55' | '57') => void;
    setCteOperacao: (op: 0 | 1 | null) => void;
    updateFileProgress: (fileId: string, progress: { uploadProgress?: number; parseProgress?: number; validationProgress?: number; status?: GlobalAppState['files']['uploaded'][0]['status']; error?: string | null }) => void;
    replaceFile: (fileId: string, newFile: GlobalAppState['files']['uploaded'][0]) => void;
    revalidateFile: (fileId: string) => void;

    // Processing actions
    startProcessing: () => void;
    stopProcessing: () => void;
    setProcessingMode: (mode: 'manual' | 'automatic') => void;
    setAutomaticInterval: (interval: number) => void;
    setProgressStage: (stage: GlobalAppState['processing']['currentProgressStage']) => void;
    setProgress: (type: 'upload' | 'conversion' | 'submission' | 'confirmation', value: number) => void;
    setProcessingError: (error: string | null) => void;
    addProcessLog: (log: string) => void;
    clearProcessLogs: () => void;
    setBatchResults: (results: GlobalAppState['processing']['batchResults']) => void;
    setProcessingResult: (message: string | null, type: 'success' | 'error' | null) => void;

    // Logs actions
    setIntegrationLogs: (logs: IntegrationLog[]) => void;
    selectLog: (logId: string | null) => void;
    openProductionConfirm: (data: GlobalAppState['logs']['productionConfirmData']) => void;
    closeProductionConfirm: () => void;
    refreshLogs: () => Promise<void>;

    // UI actions
    toggleEnvironmentSelector: () => void;
    toggleProfileModal: () => void;
    toggleCredentialsModal: () => void;
    setCurrentView: (view: 'main' | 'logs' | 'admin') => void;
    openExecutionDetails: (logId: string) => void;
    closeExecutionDetails: () => void;
    showToast: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
    clearToast: () => void;

    // Preferences actions
    setPreferences: (preferences: UserPreferences) => void;
    setTheme: (theme: UserPreferences['theme']) => void;
    setDensity: (density: UserPreferences['density']) => void;
    setLogsDefaults: (logsDefaults: UserPreferences['logsDefaults']) => void;
  };
}

// Criar contexto
export const AppContext = createContext<AppContextType | undefined>(undefined);

/**
 * AppProvider: Provider que envolve a aplicação
 */
export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GlobalAppState>({
    auth: {
      isAuthenticated: false,
      isLoading: true,
      userEmail: null,
      userProfile: null,
      sessionExpired: false,
    },
    clients: {
      list: [],
      selectedId: null,
    },
    credentials: {
      clientId: null,
      environment: 'sandbox',
      validated: false,
      savedAt: null,
      hasSecret: false,
    },
    files: {
      uploaded: [],
      selectedModelo: '55',
      cteOperacao: null,
    },
    processing: {
      isProcessing: false,
      mode: 'manual',
      automaticInterval: 60,
      currentProgressStage: null,
      uploadProgress: 0,
      conversionProgress: 0,
      submissionProgress: 0,
      confirmationProgress: 0,
      error: null,
      resultMessage: null,
      resultType: null,
      logs: [],
      batchResults: [],
    },
    logs: {
      integrationLogs: [],
      selectedLogId: null,
      productionConfirmOpen: false,
      productionConfirmData: null,
    },
    ui: {
      environmentSelectorOpen: false,
      profileModalOpen: false,
      credentialsModalOpen: false,
      currentView: 'main',
      executionDetailsDrawerId: null,
      toast: null,
    },
    preferences: DEFAULT_PREFERENCES,
    preferencesLoading: true,
  });

  // Ref para detectar sessão expirada (listener de auth não tem acesso ao estado atual)
  const isAuthenticatedRef = useRef(false);
  useEffect(() => {
    isAuthenticatedRef.current = state.auth.isAuthenticated;
  }, [state.auth.isAuthenticated]);

  // Aplicar tema ao documento
  useTheme(state.preferences.theme);

  // Aplicar densidade ao documento
  useDensity(state.preferences.density);

  // Load saved environment from localStorage on mount
  useEffect(() => {
    const savedEnv = localStorage.getItem('selectedEnvironment') as 'sandbox' | 'production' | null;
    if (savedEnv && (savedEnv === 'sandbox' || savedEnv === 'production')) {
      setState((prev) => ({
        ...prev,
        credentials: {
          ...prev.credentials,
          environment: savedEnv,
        },
      }));
    }
  }, []); // Only run once on mount

  // Load saved credentials from Firestore whenever environment or selectedClientId changes
  useEffect(() => {
    const loadCredentialsFromFirestore = async () => {
      try {
        // Use the selectedClientId - if no client selected, don't load anything
        if (!state.clients.selectedId) {
          console.log('[AppProvider] Nenhum cliente selecionado');
          setState((prev) => ({
            ...prev,
            credentials: {
              clientId: null,
              environment: prev.credentials.environment,
              validated: false,
              hasSecret: false,
              savedAt: null,
            },
          }));
          return;
        }

        const currentEnv = state.credentials.environment;
        const tenantId = state.clients.selectedId;
        
        console.log(`[AppProvider] 🔍 Procurando credenciais salvas para: ${tenantId} (${currentEnv})`);
        
        // Load from: /tenants/{tenantId}/credentials/{environment}
        const credentialsRef = doc(
          firestore,
          'tenants',
          tenantId,
          'credentials',
          currentEnv
        );
        const credentialsSnap = await getDoc(credentialsRef);

        if (credentialsSnap.exists()) {
          const data = credentialsSnap.data();
          const newCredentials = {
            clientId: data.clientId || null,
            environment: data.environment || currentEnv,
            validated: data.hasSecret ? true : false, // Se tem secret, foi validado
            hasSecret: data.hasSecret || false,
            savedAt: data.updatedAt ? new Date(data.updatedAt.toDate?.() || data.updatedAt) : null,
          };
          
          console.log(`[AppProvider] ✅ Credenciais carregadas para ${tenantId}:`, {
            clientId: newCredentials.clientId,
            validated: newCredentials.validated,
            savedAt: newCredentials.savedAt,
          });
          
          setState((prev) => ({
            ...prev,
            credentials: newCredentials,
          }));

        } else {
          // No credentials found for this client/environment - clear state
          console.log(`[AppProvider] ⚠️  Nenhuma credencial salva encontrada para ${tenantId} (${currentEnv})`);
          setState((prev) => ({
            ...prev,
            credentials: {
              clientId: null,
              environment: currentEnv,
              validated: false,
              hasSecret: false,
              savedAt: null,
            },
          }));
        }
      } catch (err) {
        console.log(`[AppProvider] ⚠️  Erro ao carregar credenciais para ${state.clients.selectedId}/${state.credentials.environment}:`, err);
      }
    };
    loadCredentialsFromFirestore();
  }, [state.clients.selectedId, state.credentials.environment]); // Re-run when client or environment changes

  // Setup auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChangedListener(async (user) => {
      if (!user) {
        const wasAuthenticated = isAuthenticatedRef.current;
        setState((prev) => ({
          ...prev,
          auth: {
            isAuthenticated: false,
            isLoading: false,
            userEmail: null,
            userProfile: null,
            // Sinaliza sessão expirada apenas se o usuário estava autenticado (não logout voluntário)
            sessionExpired: wasAuthenticated,
          },
        }));
        return;
      }

      // User logged in - load profile from Firestore
      try {
        const profile = await getUserProfile(user.uid);
        setState((prev) => ({
          ...prev,
          auth: {
            isAuthenticated: true,
            isLoading: false,
            userEmail: user.email || null,
            userProfile: profile,
            sessionExpired: false,
          },
        }));
      } catch (error) {
        console.error('Erro ao carregar perfil do usuário:', error);
        // Set authenticated but without profile (fallback)
        setState((prev) => ({
          ...prev,
          auth: {
            isAuthenticated: true,
            isLoading: false,
            userEmail: user.email || null,
            userProfile: null,
            sessionExpired: false,
          },
        }));
      }
    });

    return () => unsubscribe();
  }, []);

  // Load user preferences when authenticated
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setState((prev) => ({
        ...prev,
        preferences: DEFAULT_PREFERENCES,
        preferencesLoading: false,
      }));
      return;
    }

    getUserPreferences(uid)
      .then((prefs) => {
        setState((prev) => ({
          ...prev,
          preferences: prefs,
          preferencesLoading: false,
        }));
      })
      .catch((error) => {
        console.error('Erro ao carregar preferências do usuário:', error);
        setState((prev) => ({
          ...prev,
          preferences: DEFAULT_PREFERENCES,
          preferencesLoading: false,
        }));
      });
  }, [state.auth.isAuthenticated]);

  // Load user's clients when authenticated
  useEffect(() => {
    if (!state.auth.isAuthenticated || !state.auth.userProfile) {
      console.log('[AppProvider] Clients: usuário não autenticado');
      setState((prev) => ({
        ...prev,
        clients: { list: [], selectedId: null },
      }));
      return;
    }

    const loadClients = async () => {
      try {
        const userProfile = state.auth.userProfile;
        if (!userProfile) {
          console.log('[AppProvider] Clients: perfil não carregado');
          setState((prev) => ({
            ...prev,
            clients: { list: [], selectedId: null },
          }));
          return;
        }

        console.log('[AppProvider] Clients: iniciando carregamento para role:', userProfile.role);

        let clients: Client[] = [];

        if (userProfile.role === 'admin') {
          // Admin: acesso irrestrito a todos os tenants
          console.log('[AppProvider] Clients: admin — carregando todos os tenants');
          clients = await listAllClients();
        } else {
          // Não-admin: usar allowedClientIds como fonte de verdade
          const allowedIds = userProfile.allowedClientIds;

          if (allowedIds && allowedIds.length > 0) {
            // allowedClientIds já computado no Firestore
            console.log('[AppProvider] Clients: usando allowedClientIds computado:', allowedIds.length, 'tenants');
            clients = await getClientsByIds(allowedIds);
          } else if (userProfile.groupIds && userProfile.groupIds.length > 0) {
            // Tem grupos mas allowedClientIds não computado: expandir grupos agora
            console.log('[AppProvider] Clients: expandindo acesso via grupos:', userProfile.groupIds.length, 'grupos');
            const groupClients = await getClientsByGroups(userProfile.groupIds);
            const directClients = userProfile.clientIds?.length
              ? await getClientsByIds(userProfile.clientIds)
              : [];
            const seen = new Set<string>();
            clients = [...directClients, ...groupClients].filter(c => {
              if (seen.has(c.id)) return false;
              seen.add(c.id);
              return true;
            });
          } else if (userProfile.clientIds && userProfile.clientIds.length > 0) {
            // Apenas clientIds diretos, sem grupos
            console.log('[AppProvider] Clients: user com', userProfile.clientIds.length, 'clientes diretos');
            clients = await getClientsByIds(userProfile.clientIds);
          } else {
            // Sem acesso configurado
            console.log('[AppProvider] Clients: sem tenants configurados para este usuário');
            clients = [];
          }
        }

        console.log('[AppProvider] Clients: carregados', clients.length, 'clientes:', clients.map(c => ({ id: c.id, name: c.name })));

        setState((prev) => ({
          ...prev,
          clients: {
            list: clients,
            // AC1: auto-selecionar o primeiro tenant após login
            selectedId: clients.length > 0 ? clients[0].id : null,
          },
        }));
      } catch (error) {
        console.error('[AppProvider] Erro ao carregar clientes:', error);
        setState((prev) => ({
          ...prev,
          clients: { list: [], selectedId: null },
        }));
      }
    };

    loadClients();
  }, [state.auth.isAuthenticated, state.auth.userProfile]);

  // Load integration logs when authenticated
  useEffect(() => {
    if (!state.auth.isAuthenticated || !state.auth.userProfile) {
      console.log('[AppProvider] Logs: usuário não autenticado');
      setState((prev) => ({
        ...prev,
        logs: { integrationLogs: [], selectedLogId: null, productionConfirmOpen: false, productionConfirmData: null },
      }));
      return;
    }

    const loadLogs = async () => {
      try {
        const userProfile = state.auth.userProfile;
        if (!userProfile) {
          console.log('[AppProvider] Logs: perfil não carregado');
          return;
        }

        console.log('[AppProvider] Logs: iniciando carregamento', {
          userRole: userProfile.role,
          userClientIds: userProfile.clientIds,
          availableClients: state.clients.list.map(c => ({ id: c.id, name: c.name })),
        });

        let allLogs: any[] = [];

        // Carregar logs somente do cliente atualmente selecionado no navbar.
        const selectedTenantId = state.clients.selectedId;
        let tenantIds: string[] = [];
        if (selectedTenantId) {
          tenantIds = [selectedTenantId];
          console.log('[AppProvider] Logs: filtro ativo pelo cliente selecionado:', selectedTenantId);
        } else {
          console.log('[AppProvider] Logs: nenhum cliente selecionado para filtrar');
        }

        if (tenantIds.length === 0) {
          console.log('[AppProvider] Logs: nenhum cliente disponível');
          setState((prev) => ({
            ...prev,
            logs: { integrationLogs: [], selectedLogId: null, productionConfirmOpen: false, productionConfirmData: null },
          }));
          return;
        }

        // Carregar logs de cada cliente
        for (const clientId of tenantIds) {
          try {
            console.log(`[AppProvider] Logs: carregando para cliente ${clientId}`);
            let logs = await fetchIntegrationLogs(
              clientId,
              { environment: state.credentials.environment },
              true
            );
            if (logs.length === 0) {
              console.log(`[AppProvider] Logs: nenhum log encontrado em ${state.credentials.environment} para ${clientId}; tentando sem filtro de ambiente`);
              logs = await fetchIntegrationLogs(clientId, { limit: 5000 }, true);
            }
            console.log(`[AppProvider] Logs: recebidos ${logs.length} logs do cliente ${clientId}`);
            allLogs = allLogs.concat(logs);
          } catch (error) {
            console.warn(`[AppProvider] Erro ao carregar logs do cliente ${clientId}:`, error);
          }
        }

        console.log('[AppProvider] Logs: total recebido:', allLogs.length);

        // Ordenar por data decrescente (mais recentes primeiro)
        allLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        setState((prev) => ({
          ...prev,
          logs: {
            integrationLogs: allLogs,
            selectedLogId: null,
            productionConfirmOpen: false,
            productionConfirmData: null,
          },
        }));
      } catch (error) {
        console.error('[AppProvider] Erro ao carregar logs de integração:', error);
        setState((prev) => ({
          ...prev,
          logs: { integrationLogs: [], selectedLogId: null, productionConfirmOpen: false, productionConfirmData: null },
        }));
      }
    };

    loadLogs();
  }, [state.auth.isAuthenticated, state.auth.userProfile, state.clients.list, state.clients.selectedId, state.credentials.environment]);

  // Actions
  const actions: AppContextType['actions'] = {
    // Auth
    setAuthState: useCallback(
      (auth) => setState((prev) => ({ ...prev, auth })),
      []
    ),
    logout: useCallback(() => {
      isAuthenticatedRef.current = false;
      logoutUser().catch(() => {});
      setState((prev) => ({
        ...prev,
        auth: {
          isAuthenticated: false,
          isLoading: false,
          userEmail: null,
          userProfile: null,
          sessionExpired: false,
        },
      }));
    }, []),

    // Clients
    setClients: useCallback(
      (clients) => setState((prev) => ({ ...prev, clients: { ...prev.clients, list: clients } })),
      []
    ),
    selectClient: useCallback(
      (clientId) => {
        if (clientId !== null) {
          const isAllowed = state.clients.list.some(c => c.id === clientId);
          if (!isAllowed) {
            console.warn('[AppProvider] Tentativa de acesso a tenant não autorizado:', clientId);
            setState((prev) => ({
              ...prev,
              ui: { ...prev.ui, toast: { message: 'Você não tem acesso a este tenant.', type: 'error' } },
            }));
            return;
          }
        }
        console.log('[AppProvider] Selecionando cliente:', clientId);
        setState((prev) => ({
          ...prev,
          clients: { ...prev.clients, selectedId: clientId },
          // Limpar credenciais ao mudar de cliente (cada cliente tem suas próprias credenciais)
          credentials: {
            clientId: null,
            environment: 'sandbox',
            validated: false,
            savedAt: null,
            hasSecret: false,
          },
          // Limpar arquivos ao mudar de cliente para evitar confusão
          files: {
            ...prev.files,
            uploaded: [],
          },
        }));
      },
      [state.clients.list]
    ),

    // Credentials
    setCredentials: useCallback(
      (creds) => setState((prev) => ({ ...prev, credentials: { ...prev.credentials, ...creds } })),
      []
    ),
    clearCredentials: useCallback(() => {
      setState((prev) => ({
        ...prev,
        credentials: {
          clientId: null,
          environment: 'sandbox',
          validated: false,
          savedAt: null,
          hasSecret: false,
        },
      }));
    }, []),

    // Files
    addFiles: useCallback(
      (newFiles) => setState((prev) => ({ ...prev, files: { ...prev.files, uploaded: [...prev.files.uploaded, ...newFiles] } })),
      []
    ),
    removeFile: useCallback(
      (fileId) => setState((prev) => ({ ...prev, files: { ...prev.files, uploaded: prev.files.uploaded.filter((f) => f.id !== fileId) } })),
      []
    ),
    clearFiles: useCallback(() => {
      setState((prev) => ({ ...prev, files: { ...prev.files, uploaded: [] } }));
    }, []),
    setSelectedModelo: useCallback(
      (modelo) => setState((prev) => ({ ...prev, files: { ...prev.files, selectedModelo: modelo } })),
      []
    ),
    setCteOperacao: useCallback(
      (op) => setState((prev) => ({ ...prev, files: { ...prev.files, cteOperacao: op } })),
      []
    ),
    updateFileProgress: useCallback(
      (fileId, progress) => {
        setState((prev) => ({
          ...prev,
          files: {
            ...prev.files,
            uploaded: prev.files.uploaded.map((f) =>
              f.id === fileId
                ? {
                    ...f,
                    uploadProgress: progress.uploadProgress ?? f.uploadProgress,
                    parseProgress: progress.parseProgress ?? f.parseProgress,
                    validationProgress: progress.validationProgress ?? f.validationProgress,
                    status: progress.status ?? f.status,
                    error: progress.error !== undefined ? progress.error : f.error,
                    lastUpdated: new Date(),
                  }
                : f
            ),
          },
        }));
      },
      []
    ),
    replaceFile: useCallback(
      (fileId, newFile) => {
        setState((prev) => ({
          ...prev,
          files: {
            ...prev.files,
            uploaded: prev.files.uploaded.map((f) => (f.id === fileId ? newFile : f)),
          },
        }));
      },
      []
    ),
    revalidateFile: useCallback(
      (fileId) => {
        setState((prev) => ({
          ...prev,
          files: {
            ...prev.files,
            uploaded: prev.files.uploaded.map((f) =>
              f.id === fileId
                ? {
                    ...f,
                    status: 'validating' as const,
                    validationProgress: 0,
                    error: null,
                    lastUpdated: new Date(),
                  }
                : f
            ),
          },
        }));
      },
      []
    ),
    startProcessing: useCallback(() => {
      setState((prev) => ({ ...prev, processing: { ...prev.processing, isProcessing: true } }));
    }, []),
    stopProcessing: useCallback(() => {
      setState((prev) => ({ ...prev, processing: { ...prev.processing, isProcessing: false } }));
    }, []),
    setProcessingMode: useCallback(
      (mode) => setState((prev) => ({ ...prev, processing: { ...prev.processing, mode } })),
      []
    ),
    setAutomaticInterval: useCallback(
      (interval) => setState((prev) => ({ ...prev, processing: { ...prev.processing, automaticInterval: interval } })),
      []
    ),
    setProgressStage: useCallback(
      (stage) => setState((prev) => ({ ...prev, processing: { ...prev.processing, currentProgressStage: stage } })),
      []
    ),
    setProgress: useCallback(
      (type, value) => {
        setState((prev) => ({
          ...prev,
          processing: {
            ...prev.processing,
            [`${type}Progress`]: value,
          } as any,
        }));
      },
      []
    ),
    setProcessingError: useCallback(
      (error) => setState((prev) => ({ ...prev, processing: { ...prev.processing, error } })),
      []
    ),
    addProcessLog: useCallback(
      (log) => setState((prev) => ({ ...prev, processing: { ...prev.processing, logs: [...prev.processing.logs, log] } })),
      []
    ),
    clearProcessLogs: useCallback(() => {
      setState((prev) => ({ ...prev, processing: { ...prev.processing, logs: [] } }));
    }, []),
    setBatchResults: useCallback(
      (results) => setState((prev) => ({ ...prev, processing: { ...prev.processing, batchResults: results } })),
      []
    ),
    setProcessingResult: useCallback(
      (resultMessage, resultType) => setState((prev) => ({ ...prev, processing: { ...prev.processing, resultMessage, resultType } })),
      []
    ),

    // Logs
    setIntegrationLogs: useCallback(
      (logs) => setState((prev) => ({ ...prev, logs: { ...prev.logs, integrationLogs: logs } })),
      []
    ),
    selectLog: useCallback(
      (logId) => setState((prev) => ({ ...prev, logs: { ...prev.logs, selectedLogId: logId } })),
      []
    ),
    openProductionConfirm: useCallback(
      (data) => setState((prev) => ({ ...prev, logs: { ...prev.logs, productionConfirmOpen: true, productionConfirmData: data } })),
      []
    ),
    closeProductionConfirm: useCallback(() => {
      setState((prev) => ({ ...prev, logs: { ...prev.logs, productionConfirmOpen: false, productionConfirmData: null } }));
    }, []),
    refreshLogs: useCallback(async () => {
      try {
        const userProfile = state.auth.userProfile;
        if (!userProfile) {
          console.log('[AppProvider] RefreshLogs: perfil não carregado');
          return;
        }

        console.log('[AppProvider] RefreshLogs: iniciando atualização manual');

        let allLogs: any[] = [];
        const selectedTenantId = state.clients.selectedId;
        let tenantIds: string[] = [];

        if (selectedTenantId) {
          tenantIds = [selectedTenantId];
          console.log('[AppProvider] RefreshLogs: atualizando apenas cliente selecionado:', selectedTenantId);
        } else {
          console.log('[AppProvider] RefreshLogs: nenhum cliente selecionado para atualizar');
        }

        if (tenantIds.length === 0) {
          console.log('[AppProvider] RefreshLogs: nenhum cliente disponível');
          setState((prev) => ({
            ...prev,
            logs: { integrationLogs: [], selectedLogId: null, productionConfirmOpen: false, productionConfirmData: null },
          }));
          return;
        }

        for (const clientId of tenantIds) {
          try {
            console.log(`[AppProvider] RefreshLogs: carregando para cliente ${clientId}`);
            // Forçar atualização: ignore cache e busque dados frescos
            let logs = await fetchIntegrationLogs(
              clientId,
              { environment: state.credentials.environment },
              true
            );
            if (logs.length === 0) {
              console.log(`[AppProvider] RefreshLogs: nenhum log encontrado em ${state.credentials.environment} para ${clientId}; tentando sem filtro de ambiente`);
              logs = await fetchIntegrationLogs(clientId, { limit: 5000 }, true);
            }
            console.log(`[AppProvider] RefreshLogs: recebidos ${logs.length} logs do cliente ${clientId}`);
            allLogs = allLogs.concat(logs);
          } catch (error) {
            console.warn(`[AppProvider] RefreshLogs: erro ao carregar logs do cliente ${clientId}:`, error);
          }
        }

        console.log('[AppProvider] RefreshLogs: total recebido:', allLogs.length);

        allLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        setState((prev) => ({
          ...prev,
          logs: {
            integrationLogs: allLogs,
            selectedLogId: null,
            productionConfirmOpen: false,
            productionConfirmData: null,
          },
        }));
      } catch (error) {
        console.error('[AppProvider] RefreshLogs: erro ao atualizar logs:', error);
      }
    }, [state.auth.userProfile, state.clients.list, state.clients.selectedId, state.credentials.environment]),

    // UI
    toggleEnvironmentSelector: useCallback(() => {
      setState((prev) => ({ ...prev, ui: { ...prev.ui, environmentSelectorOpen: !prev.ui.environmentSelectorOpen } }));
    }, []),
    toggleProfileModal: useCallback(() => {
      setState((prev) => ({ ...prev, ui: { ...prev.ui, profileModalOpen: !prev.ui.profileModalOpen } }));
    }, []),
    toggleCredentialsModal: useCallback(() => {
      setState((prev) => ({ ...prev, ui: { ...prev.ui, credentialsModalOpen: !prev.ui.credentialsModalOpen } }));
    }, []),
    setCurrentView: useCallback(
      (view) => setState((prev) => ({ ...prev, ui: { ...prev.ui, currentView: view } })),
      []
    ),
    openExecutionDetails: useCallback(
      (logId) => setState((prev) => ({ ...prev, ui: { ...prev.ui, executionDetailsDrawerId: logId } })),
      []
    ),
    closeExecutionDetails: useCallback(() => {
      setState((prev) => ({ ...prev, ui: { ...prev.ui, executionDetailsDrawerId: null } }));
    }, []),
    showToast: useCallback(
      (message, type = 'info') =>
        setState((prev) => ({ ...prev, ui: { ...prev.ui, toast: { message, type } } })),
      []
    ),
    clearToast: useCallback(() => {
      setState((prev) => ({ ...prev, ui: { ...prev.ui, toast: null } }));
    }, []),

    // Preferences
    setPreferences: useCallback(
      (preferences) => {
        const uid = auth.currentUser?.uid;
        if (!uid) {
          console.warn('Tentativa de salvar preferências sem usuário autenticado');
          return;
        }

        setState((prev) => ({ ...prev, preferences }));
        saveUserPreferences(uid, preferences).catch((error) => {
          console.error('Erro ao salvar preferências:', error);
        });
      },
      []
    ),
    setTheme: useCallback(
      (theme) => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;

        setState((prev) => ({
          ...prev,
          preferences: { ...prev.preferences, theme },
        }));
        saveUserPreferences(uid, { theme } as UserPreferences).catch((error) => {
          console.error('Erro ao salvar tema:', error);
        });
      },
      []
    ),
    setDensity: useCallback(
      (density) => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;

        setState((prev) => ({
          ...prev,
          preferences: { ...prev.preferences, density },
        }));
        saveUserPreferences(uid, { density } as UserPreferences).catch((error) => {
          console.error('Erro ao salvar densidade:', error);
        });
      },
      []
    ),
    setLogsDefaults: useCallback(
      (logsDefaults) => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;

        setState((prev) => ({
          ...prev,
          preferences: { ...prev.preferences, logsDefaults },
        }));
        saveUserPreferences(uid, { logsDefaults } as UserPreferences).catch((error) => {
          console.error('Erro ao salvar configurações de logs:', error);
        });
      },
      []
    ),
  };

  const value: AppContextType = {
    state,
    actions,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
