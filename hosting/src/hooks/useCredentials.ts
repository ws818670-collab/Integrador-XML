import { useState, useEffect, useRef, useCallback } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { validateAvalaraCredentials } from '../services/authService';
import { firestore } from '../firebase-config';
import type { Environment } from '../context/AppContext';

export function useCredentials(selectedClientId: string | null) {
  const [credentials, setCredentials] = useState<{ clientId: string; environment: Environment; hasSecret?: boolean } | null>(null);
  const [environment, setEnvironment] = useState<Environment>('sandbox');
  const [credentialsValidated, setCredentialsValidated] = useState(false);
  const [credentialsSavedAt, setCredentialsSavedAt] = useState<Date | null>(null);
  const [isValidatingCredentials, setIsValidatingCredentials] = useState(false);

  const credentialsLoadIdRef = useRef(0);

  const reloadSavedCredentials = useCallback(async (clientId: string, env: Environment) => {
    const loadId = ++credentialsLoadIdRef.current;

    try {
      const credentialsRef = doc(firestore, 'tenants', clientId, 'credentials', env);
      const docSnap = await getDoc(credentialsRef);

      if (loadId !== credentialsLoadIdRef.current) return;

      if (docSnap.exists()) {
        const saved = docSnap.data();
        const validatedByEnv = (saved.validatedByEnv || {}) as Record<string, boolean>;
        const envValidated = validatedByEnv[env];

        setCredentials({
          clientId: saved.clientId,
          environment: env,
          hasSecret: saved.hasSecret || false,
        });
        setEnvironment(env);
        setCredentialsValidated(envValidated ?? (saved.validated || false));
        setCredentialsSavedAt(saved.savedAt?.toDate ? saved.savedAt.toDate() : new Date(saved.savedAt));
      } else {
        setCredentials({
          clientId: '',
          environment: env,
          hasSecret: false,
        });
        setEnvironment(env);
        setCredentialsValidated(false);
        setCredentialsSavedAt(null);
      }
    } catch (error) {
      console.warn('Não foi possível carregar credenciais salvas:', error);
    }
  }, []);

  useEffect(() => {
    if (!selectedClientId) {
      setCredentials(null);
      setCredentialsValidated(false);
      setCredentialsSavedAt(null);
      return;
    }

    reloadSavedCredentials(selectedClientId, environment);
  }, [selectedClientId, environment, reloadSavedCredentials]);

  const handleValidateCredentials = async (creds: { clientId: string; clientSecret: string; environment: Environment }) => {
    if (!selectedClientId) {
      throw new Error('Selecione um cliente antes de validar credenciais');
    }

    setIsValidatingCredentials(true);
    setCredentialsValidated(false);

    try {
      const resp = await validateAvalaraCredentials({
        clientId: creds.clientId,
        clientSecret: creds.clientSecret,
        environment: creds.environment,
        tenantId: selectedClientId,
      });

      if (!resp?.success) {
        throw new Error(resp?.message || 'Falha ao validar credenciais');
      }

      setCredentials({
        clientId: creds.clientId,
        environment: creds.environment,
        hasSecret: true,
      });
      setCredentialsValidated(true);
      setEnvironment(creds.environment);
      setCredentialsSavedAt(new Date());

      await reloadSavedCredentials(selectedClientId, creds.environment);
    } finally {
      setIsValidatingCredentials(false);
    }
  };

  return {
    credentials,
    environment,
    setEnvironment,
    credentialsValidated,
    credentialsSavedAt,
    isValidatingCredentials,
    credentialsConfigured: Boolean(credentials?.clientId && credentials?.hasSecret),
    credentialsReady: Boolean(credentials?.clientId && credentials?.hasSecret && credentialsValidated),
    handleValidateCredentials,
    reloadSavedCredentials,
  };
}
