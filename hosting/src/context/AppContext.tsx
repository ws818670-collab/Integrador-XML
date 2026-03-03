import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { UserProfile, Client } from '../types/auth';
import type { IntegrationLog } from '../services/xmlService';

export type Environment = 'sandbox' | 'production';
export type View = 'main' | 'logs' | 'admin';

export interface AppContextType {
  // Auth
  authState: {
    isAuthenticated: boolean;
    userEmail: string | null;
    userProfile: UserProfile | null;
  };
  isAuthLoading: boolean;

  // Clients & Multi-Tenant
  clients: Client[];
  selectedClientId: string | null;
  setSelectedClientId: (id: string | null) => void;

  // Credentials
  credentials: { clientId: string; environment: Environment; hasSecret?: boolean } | null;
  environment: Environment;
  setEnvironment: (env: Environment) => void;
  credentialsConfigured: boolean;
  credentialsValidated: boolean;
  credentialsSavedAt: Date | null;
  isValidatingCredentials: boolean;
  handleValidateCredentials: (creds: { clientId: string; clientSecret: string; environment: Environment }) => Promise<void>;

  // Files & Processing
  uploadedFiles: any[];
  setUploadedFiles: (files: any[]) => void;
  selectedModelo: '55' | '57';
  setSelectedModelo: (modelo: '55' | '57') => void;
  cteOperacao: 0 | 1 | null;
  setCteOperacao: (op: 0 | 1 | null) => void;

  // Processing Mode
  processingMode: 'manual' | 'automatic';
  setProcessingMode: (mode: 'manual' | 'automatic') => void;
  automaticInterval: number;
  setAutomaticInterval: (interval: number) => void;

  // Progress
  isProcessing: boolean;
  currentProgressStage: 'upload' | 'conversion' | 'submission' | 'confirmation' | null;
  uploadProgress: number;
  conversionProgress: number;
  submissionProgress: number;
  confirmationProgress: number;
  processingError: string | null;

  // Logs
  logs: IntegrationLog[];

  // Navigation
  currentView: View;
  setCurrentView: (view: View) => void;

  // Handlers
  handleExecuteManual: () => void;
  handleFilesSelected: (files: File[]) => Promise<void>;
  handleRemoveFile: (fileId: string) => void;
  handleLogout: () => Promise<void>;
  handleModeloChange: (modelo: '55' | '57') => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppContextProvider() {
  throw new Error('AppContextProvider não deve ser usado diretamente. Use AppShell.');
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext deve ser usado dentro de AppContextProvider');
  }
  return context;
}

export { AppContext };
