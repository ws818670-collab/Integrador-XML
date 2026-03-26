import React, { useState, useEffect, useMemo } from 'react';
import { useAuth, useCredentials, useClients } from '../context';
import { httpsCallable } from 'firebase/functions';
import { functions, firestore } from '../firebase-config';
import { CredentialsForm } from '../components/CredentialsForm';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { collection, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';
import { createNewTenant } from '../services/authService';
import { linkUserToClients } from '../services/userManagementService';

/**
 * SettingsPage: Página com Configurações + Admin
 * Deep link: /settings
 * Inclui: Credenciais Avalara, Create Tenant, Usuários, Clientes e Vincular Usuários
 */
export function SettingsPage() {
  const { userProfile } = useAuth();
  const {
    setCredentials,
    clientId: contextClientId,
    environment: contextEnvironment,
    hasSecret: contextHasSecret,
    savedAt: contextSavedAt,
  } = useCredentials();
  const { selectedClientId } = useClients();
  const [isValidating, setIsValidating] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | undefined>();
  const [initialCredentials, setInitialCredentials] = useState<{
    clientId: string;
    environment: 'sandbox' | 'production';
    hasSecret?: boolean;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDeletingCredentials, setIsDeletingCredentials] = useState(false);

  // Tab ativa
  const [activeTab, setActiveTab] = useState<'credentials' | 'new-client' | 'users' | 'link-users'>('credentials');
  const [formData, setFormData] = useState({
    name: '',
    cnpj: '',
    description: '',
    enabledModels: ['55', '57'], // NFe 55 e CTe 57 habilitados por padrão
  });
  const [isCreatingTenant, setIsCreatingTenant] = useState(false);
  const [tenantMessage, setTenantMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Usuários e Clientes
  const [users, setUsers] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [isLoadingClients, setIsLoadingClients] = useState(true);

  // State para vincular usuários
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [isLinkingUser, setIsLinkingUser] = useState(false);
  const [linkMessage, setLinkMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // State para credenciais (alterado de isValidated para isSavedSuccessfully)
  const [isSavedSuccessfully, setIsSavedSuccessfully] = useState(false);

  // State para gerenciar tenants/clientes
  const [tenants, setTenants] = useState<any[]>([]);
  const [isLoadingTenants, setIsLoadingTenants] = useState(true);
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [editingModels, setEditingModels] = useState<string[]>([]);
  const [editingTaxCodes, setEditingTaxCodes] = useState({
    sandbox: { codigoEmpresa: '', codigoContribuinte: '' },
    production: { codigoEmpresa: '', codigoContribuinte: '' },
  });
  const [isImportingTaxCodes, setIsImportingTaxCodes] = useState(false);
  const [taxCodesImportMessage, setTaxCodesImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Combinar clients e tenants para exibir na lista de vinculação
  const allClientsAndTenants = useMemo(() => {
    const itemsById = new Map<string, any>();

    // Clients legados têm prioridade em caso de ID duplicado
    clients.forEach((client) => {
      itemsById.set(client.id, {
        ...client,
        source: 'client' as const,
      });
    });

    // Tenants novos (somente se ainda não existir o mesmo ID)
    tenants.forEach((tenant) => {
      if (!itemsById.has(tenant.id)) {
        itemsById.set(tenant.id, {
          id: tenant.id,
          name: tenant.name,
          email: tenant.cnpj || '',
          tenantId: tenant.id,
          source: 'tenant' as const,
        });
      }
    });

    return Array.from(itemsById.values());
  }, [clients, tenants]);

  // Sincronizar estado visual de credenciais com o cliente selecionado no contexto global.
  useEffect(() => {
    if (!selectedClientId) {
      setInitialCredentials(null);
      setIsSavedSuccessfully(false);
      setIsSaved(false);
      setSavedAt(undefined);
      return;
    }

    if (contextClientId && contextHasSecret) {
      setInitialCredentials({
        clientId: contextClientId,
        environment: contextEnvironment,
        hasSecret: contextHasSecret,
      });
      setIsSavedSuccessfully(true);
      setSavedAt(contextSavedAt || undefined);
      return;
    }

    setInitialCredentials(null);
    setIsSavedSuccessfully(false);
    setIsSaved(false);
    setSavedAt(undefined);
  }, [selectedClientId, contextClientId, contextEnvironment, contextHasSecret, contextSavedAt]);

  // Carregar usuários do Firestore
  useEffect(() => {
    const loadUsers = async () => {
      try {
        const usersRef = collection(firestore, 'users');
        const snapshot = await getDocs(usersRef);
        const usersList = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        }));
        setUsers(usersList);
      } catch (error) {
        console.error('Erro ao carregar usuários:', error);
        setUsers([]);
      } finally {
        setIsLoadingUsers(false);
      }
    };
    loadUsers();
  }, []);

  // Carregar clientes do Firestore
  useEffect(() => {
    const loadClients = async () => {
      try {
        const clientsRef = collection(firestore, 'clients');
        const snapshot = await getDocs(clientsRef);
        const clientsList = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        }));
        setClients(clientsList);
      } catch (error) {
        console.error('Erro ao carregar clientes:', error);
        setClients([]);
      } finally {
        setIsLoadingClients(false);
      }
    };
    loadClients();
  }, []);

  // Carregar tenants do Firestore
  useEffect(() => {
    const loadTenants = async () => {
      try {
        const tenantsRef = collection(firestore, 'tenants');
        const snapshot = await getDocs(tenantsRef);
        const tenantsList = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        }));
        setTenants(tenantsList);
      } catch (error) {
        console.error('Erro ao carregar tenants:', error);
        setTenants([]);
      } finally {
        setIsLoadingTenants(false);
      }
    };
    loadTenants();
  }, []);

  // Quando um usuário é selecionado, carregar seus clientIds
  useEffect(() => {
    if (selectedUserId && users.length > 0) {
      const user = users.find(u => u.id === selectedUserId);
      if (user && user.clientIds) {
        setSelectedClientIds(user.clientIds);
      } else {
        setSelectedClientIds([]);
      }
    }
  }, [selectedUserId, users]);

  const handleValidate = async (credentials: {
    clientId: string;
    clientSecret: string;
    environment: 'sandbox' | 'production';
  }) => {
    setIsValidating(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    // Debug: Verificar o valor de selectedClientId
    console.log('[SettingsPage] handleValidate - selectedClientId:', selectedClientId);

    // Validar se um cliente está selecionado
    if (!selectedClientId) {
      setErrorMessage('❌ Selecione um cliente na barra superior antes de salvar credenciais');
      setIsValidating(false);
      return;
    }

    try {
      const avalaraAuth = httpsCallable(functions, 'avalaraAuth');

      const payload = {
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
        environment: credentials.environment,
        tenantId: selectedClientId,
      };

      // Debug: Verificar payload antes de enviar
      console.log('[SettingsPage] Enviando payload:', {
        ...payload,
        clientSecret: '***HIDDEN***',
      });

      const response = await avalaraAuth(payload);

      if ((response.data as any).success) {
        // Manter isSavedSuccessfully como true permanentemente
        // (resetar apenas quando o usuário alterar as credenciais)
        setIsSavedSuccessfully(true);
        setIsSaved(true);
        setSavedAt(new Date());

        // 🔑 IMPORTANTE: Atualizar o contexto global para que MainPage saiba que credenciais estão configuradas
        setCredentials({
          clientId: credentials.clientId,
          environment: credentials.environment,
          validated: true,
          hasSecret: true,
          savedAt: new Date(),
        });

        setInitialCredentials({
          clientId: credentials.clientId,
          environment: credentials.environment,
          hasSecret: true,
        });

        setSuccessMessage(`✅ Credenciais ${credentials.environment} validadas e salvas com sucesso.`);

        // Apenas resetar o isSaved (a mensagem "Salvo no banco de dados") após 5s
        setTimeout(() => {
          setIsSaved(false);
        }, 5000);
      } else {
        setIsSavedSuccessfully(false);
        setErrorMessage((response.data as any).message || 'Erro ao validar credenciais');
      }
    } catch (error: any) {
      setIsSavedSuccessfully(false);
      setErrorMessage(error.message || 'Erro ao validar credenciais na Avalara');
      console.error('Erro:', error);
    } finally {
      setIsValidating(false);
    }
  };

  const handleDeleteCredentials = async (payload: {
    clientId: string;
    environment: 'sandbox' | 'production';
  }) => {
    if (!selectedClientId) {
      setErrorMessage('❌ Selecione um cliente na barra superior antes de excluir credenciais');
      return;
    }

    setIsDeletingCredentials(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const deleteCredentialsSecurely = httpsCallable(functions, 'deleteCredentialsSecurely');
      const response = await deleteCredentialsSecurely({
        tenantId: selectedClientId,
        environment: payload.environment,
      });

      if ((response.data as any)?.success) {
        setIsSavedSuccessfully(false);
        setIsSaved(false);
        setSavedAt(undefined);
        setInitialCredentials(null);
        setCredentials({
          clientId: null,
          environment: payload.environment,
          validated: false,
          hasSecret: false,
          savedAt: null,
        });

        setSuccessMessage(`✅ Credenciais ${payload.environment} excluidas com sucesso para o cliente selecionado.`);
      } else {
        setErrorMessage((response.data as any)?.message || 'Erro ao excluir credenciais');
      }
    } catch (error: any) {
      setErrorMessage(error.message || 'Erro ao excluir credenciais');
      console.error('Erro ao excluir credenciais:', error);
    } finally {
      setIsDeletingCredentials(false);
    }
  };

  // Handle criar tenant
  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingTenant(true);
    setTenantMessage(null);

    try {
      const result = await createNewTenant({
        name: formData.name,
        cnpj: formData.cnpj || undefined,
        description: formData.description || undefined,
        enabledModels: formData.enabledModels,
      });

      setTenantMessage({
        type: 'success',
        text: `✅ ${result.message}`,
      });

      setFormData({
        name: '',
        cnpj: '',
        description: '',
        enabledModels: ['55', '57'],
      });

      await refreshTenants();

      setTimeout(() => {
        setTenantMessage(null);
      }, 3000);
    } catch (error) {
      const errorText = error instanceof Error ? error.message : 'Erro desconhecido';
      setTenantMessage({
        type: 'error',
        text: `❌ ${errorText}`,
      });
    } finally {
      setIsCreatingTenant(false);
    }
  };

  // Handle vincular usuário aos clientes
  const handleLinkUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedUserId) {
      setLinkMessage({
        type: 'error',
        text: '❌ Selecione um usuário',
      });
      return;
    }

    setIsLinkingUser(true);
    setLinkMessage(null);

    try {
      const result = await linkUserToClients(selectedUserId, selectedClientIds);

      setLinkMessage({
        type: 'success',
        text: result.message,
      });

      // Recarregar usuários para refletir as mudanças
      const usersRef = collection(firestore, 'users');
      const snapshot = await getDocs(usersRef);
      const usersList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));
      setUsers(usersList);

      setTimeout(() => {
        setLinkMessage(null);
      }, 5000);
    } catch (error: any) {
      const errorText = error.message || 'Erro desconhecido';
      setLinkMessage({
        type: 'error',
        text: `❌ ${errorText}`,
      });
    } finally {
      setIsLinkingUser(false);
    }
  };

  const refreshTenants = async () => {
    const tenantsRef = collection(firestore, 'tenants');
    const snapshot = await getDocs(tenantsRef);
    const tenantsList = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));
    setTenants(tenantsList);
  };

  const toBase64 = (arrayBuffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...chunk);
    }

    return btoa(binary);
  };

  const handleTaxCodesExcelUpload = async (file: File | null) => {
    if (!file) return;

    setTaxCodesImportMessage(null);
    setIsImportingTaxCodes(true);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const fileContentBase64 = toBase64(arrayBuffer);

      const callable = httpsCallable(functions, 'uploadTenantTaxCodeMappingsExcel');
      const response = await callable({
        fileName: file.name,
        fileContentBase64,
      });

      const data = response.data as {
        success: boolean;
        imported: number;
        skipped: number;
      };

      setTaxCodesImportMessage({
        type: 'success',
        text: `✅ Importação concluída: ${data.imported} cliente(s) atualizados, ${data.skipped} linha(s) ignoradas.`,
      });

      await refreshTenants();
    } catch (error: any) {
      setTaxCodesImportMessage({
        type: 'error',
        text: `❌ Erro ao importar planilha: ${error?.message || 'erro desconhecido'}`,
      });
    } finally {
      setIsImportingTaxCodes(false);
    }
  };

  return (
    <div style={{ 
      padding: '32px 24px', 
      maxWidth: '1200px', 
      margin: '0 auto',
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #f5f7fa 0%, #f0f4f8 100%)',
    }}>
      {/* HEADER COM GRADIENTE */}
      <div style={{
        marginBottom: '32px',
        background: 'linear-gradient(135deg, #4169e1 0%, #3557c1 100%)',
        borderRadius: '16px',
        padding: '40px 32px',
        color: 'white',
        boxShadow: '0 8px 32px rgba(65, 105, 225, 0.3)',
      }}>
        <h1 style={{ 
          marginBottom: '8px', 
          fontSize: '32px', 
          fontWeight: '800',
          letterSpacing: '-0.5px',
        }}>
          ⚙️ Configurações
        </h1>
        <p style={{ 
          marginBottom: '0',
          fontSize: '15px', 
          color: 'rgba(255, 255, 255, 0.85)',
          opacity: 0.95,
        }}>
          Gerencie suas credenciais, clientes, usuários e integrações
        </p>
      </div>

      {/* TABS/ABAS - PILLS DESIGN */}
      <div style={{
        display: 'flex',
        gap: '12px',
        marginBottom: '32px',
        overflowX: 'auto',
        paddingBottom: '8px',
        scrollBehavior: 'smooth',
      }}>
        <button
          onClick={() => setActiveTab('credentials')}
          style={{
            padding: '11px 24px',
            background: activeTab === 'credentials' 
              ? 'linear-gradient(135deg, #4169e1 0%, #3557c1 100%)' 
              : '#f3f4f6',
            color: activeTab === 'credentials' ? 'white' : '#374151',
            border: activeTab === 'credentials' ? '1px solid rgba(255, 255, 255, 0.3)' : '1px solid #e5e7eb',
            borderRadius: '24px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: activeTab === 'credentials' ? '600' : '500',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            whiteSpace: 'nowrap',
            boxShadow: activeTab === 'credentials' ? '0 4px 16px rgba(65, 105, 225, 0.3)' : '0 1px 3px rgba(0, 0, 0, 0.08)',
          }}
          onMouseOver={(e) => {
            if (activeTab !== 'credentials') {
              e.currentTarget.style.background = '#e5e7eb';
              e.currentTarget.style.transform = 'translateY(-2px)';
            }
          }}
          onMouseOut={(e) => {
            if (activeTab !== 'credentials') {
              e.currentTarget.style.background = '#f3f4f6';
              e.currentTarget.style.transform = 'translateY(0)';
            }
          }}
        >
          🔑 Credenciais
        </button>

        {userProfile?.role === 'admin' && (
          <>
            <button
              onClick={() => setActiveTab('new-client')}
              style={{
                padding: '11px 24px',
                background: activeTab === 'new-client' 
                  ? 'linear-gradient(135deg, #4169e1 0%, #3557c1 100%)' 
                  : '#f3f4f6',
                color: activeTab === 'new-client' ? 'white' : '#374151',
                border: activeTab === 'new-client' ? '1px solid rgba(255, 255, 255, 0.3)' : '1px solid #e5e7eb',
                borderRadius: '24px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: activeTab === 'new-client' ? '600' : '500',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                whiteSpace: 'nowrap',
                boxShadow: activeTab === 'new-client' ? '0 4px 16px rgba(65, 105, 225, 0.3)' : '0 1px 3px rgba(0, 0, 0, 0.08)',
              }}
              onMouseOver={(e) => {
                if (activeTab !== 'new-client') {
                  e.currentTarget.style.background = '#e5e7eb';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }
              }}
              onMouseOut={(e) => {
                if (activeTab !== 'new-client') {
                  e.currentTarget.style.background = '#f3f4f6';
                  e.currentTarget.style.transform = 'translateY(0)';
                }
              }}
            >
              🏢 Novo Cliente
            </button>

            <button
              onClick={() => setActiveTab('users')}
              style={{
                padding: '11px 24px',
                background: activeTab === 'users' 
                  ? 'linear-gradient(135deg, #4169e1 0%, #3557c1 100%)' 
                  : '#f3f4f6',
                color: activeTab === 'users' ? 'white' : '#374151',
                border: activeTab === 'users' ? '1px solid rgba(255, 255, 255, 0.3)' : '1px solid #e5e7eb',
                borderRadius: '24px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: activeTab === 'users' ? '600' : '500',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                whiteSpace: 'nowrap',
                boxShadow: activeTab === 'users' ? '0 4px 16px rgba(65, 105, 225, 0.3)' : '0 1px 3px rgba(0, 0, 0, 0.08)',
              }}
              onMouseOver={(e) => {
                if (activeTab !== 'users') {
                  e.currentTarget.style.background = '#e5e7eb';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }
              }}
              onMouseOut={(e) => {
                if (activeTab !== 'users') {
                  e.currentTarget.style.background = '#f3f4f6';
                  e.currentTarget.style.transform = 'translateY(0)';
                }
              }}
            >
              👥 Usuários ({users.length})
            </button>

            <button
              onClick={() => setActiveTab('link-users')}
              style={{
                padding: '11px 24px',
                background: activeTab === 'link-users' 
                  ? 'linear-gradient(135deg, #4169e1 0%, #3557c1 100%)' 
                  : '#f3f4f6',
                color: activeTab === 'link-users' ? 'white' : '#374151',
                border: activeTab === 'link-users' ? '1px solid rgba(255, 255, 255, 0.3)' : '1px solid #e5e7eb',
                borderRadius: '24px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: activeTab === 'link-users' ? '600' : '500',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                whiteSpace: 'nowrap',
                boxShadow: activeTab === 'link-users' ? '0 4px 16px rgba(65, 105, 225, 0.3)' : '0 1px 3px rgba(0, 0, 0, 0.08)',
              }}
              onMouseOver={(e) => {
                if (activeTab !== 'link-users') {
                  e.currentTarget.style.background = '#e5e7eb';
                  e.currentTarget.style.transform = 'translateY(-2px)';
                }
              }}
              onMouseOut={(e) => {
                if (activeTab !== 'link-users') {
                  e.currentTarget.style.background = '#f3f4f6';
                  e.currentTarget.style.transform = 'translateY(0)';
                }
              }}
            >
              🔗 Vincular Usuários
            </button>
          </>
        )}
      </div>

      {/* CONTEÚDO DAS ABAS */}
      <div style={{
        backgroundColor: 'white',
        border: '1px solid rgba(59, 130, 246, 0.1)',
        borderRadius: '20px',
        padding: '32px',
        boxShadow: '0 16px 48px rgba(0, 0, 0, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.6)',
        backdropFilter: 'blur(10px)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Background gradient decorativo */}
        <div style={{
          position: 'absolute',
          top: '-40%',
          right: '-40%',
          width: '600px',
          height: '600px',
          background: 'radial-gradient(circle, rgba(102, 126, 234, 0.08) 0%, transparent 70%)',
          borderRadius: '50%',
          pointerEvents: 'none',
        }} />
        
        <div style={{
          position: 'relative',
          zIndex: 1,
        }}>
        {/* TAB 1: CREDENCIAIS */}
        {activeTab === 'credentials' && (
          <div>
            <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
              🔑 Credenciais Avalara
            </h2>

            {errorMessage && (
              <div
                style={{
                  marginBottom: '16px',
                  padding: '12px 16px',
                  backgroundColor: '#fee2e2',
                  border: '1px solid #fca5a5',
                  borderRadius: '8px',
                  color: '#991b1b',
                  fontSize: '13px',
                }}
              >
                ❌ {errorMessage}
              </div>
            )}

            {successMessage && (
              <div
                style={{
                  marginBottom: '16px',
                  padding: '12px 16px',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #86efac',
                  borderRadius: '8px',
                  color: '#166534',
                  fontSize: '13px',
                }}
              >
                {successMessage}
              </div>
            )}

            <CredentialsForm
              onValidate={handleValidate}
              onDeleteCredentials={handleDeleteCredentials}
              onEnvironmentChange={(nextEnv) => {
                setCredentials({ environment: nextEnv });
                localStorage.setItem('selectedEnvironment', nextEnv);
              }}
              initialCredentials={initialCredentials}
              isSavedSuccessfully={isSavedSuccessfully}
              currentEnv={contextEnvironment}
              isSaved={isSaved}
              savedAt={savedAt}
              isValidating={isValidating}
              isDeleting={isDeletingCredentials}
            />

            <div
              style={{
                marginTop: '24px',
                padding: '16px',
                backgroundColor: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '8px',
                fontSize: '13px',
                color: '#1e40af',
                lineHeight: '1.6',
              }}
            >
              <strong>💡 Dica:</strong> Suas credenciais são criptografadas e armazenadas com segurança no Firebase.
              Nunca compartilhe seu Client Secret com ninguém.
            </div>
          </div>
        )}

        {/* TAB 2: CRIAR NOVO CLIENTE */}
        {activeTab === 'new-client' && userProfile?.role === 'admin' && (
          <div>
            <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
              🏢 Novo Cliente
            </h2>

            {tenantMessage && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '6px',
                  marginBottom: '20px',
                  background: tenantMessage.type === 'success' ? '#c8e6c9' : '#ffcdd2',
                  color: tenantMessage.type === 'success' ? '#2e7d32' : '#c62828',
                  border: `1px solid ${tenantMessage.type === 'success' ? '#81c784' : '#ef5350'}`,
                }}
              >
                {tenantMessage.text}
              </div>
            )}

            <form onSubmit={handleCreateTenant} style={{ maxWidth: '600px' }}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
                  Nome da Empresa (obrigatório)*
                </label>
                <input
                  type="text"
                  placeholder="Ex: Acme Inc."
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
                  CNPJ (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: 12.345.678/0001-90"
                  value={formData.cnpj}
                  onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '4px', fontWeight: 500 }}>
                  Descrição (opcional)
                </label>
                <textarea
                  placeholder="Descrição adicional..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                    minHeight: '80px',
                    fontFamily: 'system-ui',
                    resize: 'vertical',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '12px', fontWeight: 600, color: '#1f2937' }}>
                  📋 Modelos Habilitados (obrigatório)*
                </label>
                <div style={{ display: 'flex', gap: '20px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.enabledModels.includes('55')}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormData({
                            ...formData,
                            enabledModels: [...formData.enabledModels, '55'].sort(),
                          });
                        } else {
                          setFormData({
                            ...formData,
                            enabledModels: formData.enabledModels.filter(m => m !== '55'),
                          });
                        }
                      }}
                      style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '14px', color: '#374151' }}>
                      <strong>NFe 55</strong> (Nota Fiscal de Produto)
                    </span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formData.enabledModels.includes('57')}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setFormData({
                            ...formData,
                            enabledModels: [...formData.enabledModels, '57'].sort(),
                          });
                        } else {
                          setFormData({
                            ...formData,
                            enabledModels: formData.enabledModels.filter(m => m !== '57'),
                          });
                        }
                      }}
                      style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '14px', color: '#374151' }}>
                      <strong>CTe 57</strong> (Conhecimento de Transporte)
                    </span>
                  </label>
                </div>
                <small style={{ color: '#6b7280', display: 'block', marginTop: '8px' }}>
                  Selecione pelo menos um modelo para o cliente utilizar
                </small>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="submit"
                  disabled={isCreatingTenant || !formData.name || formData.enabledModels.length === 0}
                  style={{
                    padding: '10px 20px',
                    background: isCreatingTenant || formData.enabledModels.length === 0 ? '#ccc' : '#4CAF50',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: isCreatingTenant || formData.enabledModels.length === 0 ? 'not-allowed' : 'pointer',
                    opacity: isCreatingTenant || formData.enabledModels.length === 0 ? 0.6 : 1,
                  }}
                >
                  {isCreatingTenant ? '⏳ Criando...' : '✅ Criar Cliente'}
                </button>
              </div>
            </form>

            <div style={{ marginTop: '20px', padding: '16px', border: '1px solid #e5e7eb', borderRadius: '10px', backgroundColor: '#fafafa' }}>
              <div style={{ marginBottom: '8px', fontWeight: 600, color: '#1f2937' }}>
                📥 Importar parametrização via Excel (SBX e PRD)
              </div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '10px' }}>
                Colunas esperadas: tenantId (ou nome/cnpj), codigoEmpresaSBX, codigoContribuinteSBX, codigoEmpresaPRD, codigoContribuintePRD.
              </div>
              <div style={{ marginBottom: '10px' }}>
                <a
                  href="/templates/modelo-parametrizacao-tax-compliance.xlsx"
                  download
                  style={{
                    display: 'inline-block',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #bfdbfe',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    fontSize: '12px',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  ⬇️ Baixar modelo pronto (.xlsx)
                </a>
              </div>
              <input
                type="file"
                accept=".xlsx,.xls"
                disabled={isImportingTaxCodes}
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  handleTaxCodesExcelUpload(file);
                  e.currentTarget.value = '';
                }}
              />
              {taxCodesImportMessage && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    backgroundColor: taxCodesImportMessage.type === 'success' ? '#ecfdf5' : '#fef2f2',
                    color: taxCodesImportMessage.type === 'success' ? '#065f46' : '#991b1b',
                    border: `1px solid ${taxCodesImportMessage.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                  }}
                >
                  {taxCodesImportMessage.text}
                </div>
              )}
            </div>

            {/* LISTAGEM DE CLIENTES CADASTRADOS */}
            <div style={{ marginTop: '40px', paddingTop: '32px', borderTop: '2px solid #e5e7eb' }}>
              <h3 style={{ marginBottom: '20px', fontSize: '16px', fontWeight: '600', color: '#1f2937' }}>
                📋 Clientes Cadastrados
              </h3>

              {isLoadingTenants ? (
                <SkeletonLoader type="list" count={3} />
              ) : tenants.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
                        <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Nome</th>
                        <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>ID</th>
                        <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Modelos</th>
                        <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Codigos Tax Compliance</th>
                        <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tenants.map((tenant) => (
                        <tr key={tenant.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: '500', color: '#1f2937' }}>{tenant.name}</div>
                            {tenant.cnpj && <div style={{ fontSize: '12px', color: '#6b7280' }}>{tenant.cnpj}</div>}
                          </td>
                          <td style={{ padding: '12px', fontFamily: 'monospace', fontSize: '12px', color: '#6b7280' }}>
                            {tenant.id}
                          </td>
                          <td style={{ padding: '12px' }}>
                            {editingTenantId === tenant.id ? (
                              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={editingModels.includes('55')}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setEditingModels([...editingModels, '55'].sort());
                                      } else {
                                        setEditingModels(editingModels.filter(m => m !== '55'));
                                      }
                                    }}
                                    style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                  />
                                  <span style={{ fontSize: '12px' }}>NFe 55</span>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={editingModels.includes('57')}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setEditingModels([...editingModels, '57'].sort());
                                      } else {
                                        setEditingModels(editingModels.filter(m => m !== '57'));
                                      }
                                    }}
                                    style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                  />
                                  <span style={{ fontSize: '12px' }}>CTe 57</span>
                                </label>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                {tenant.enabledModels && tenant.enabledModels.includes('55') && (
                                  <span style={{ display: 'inline-block', padding: '4px 8px', backgroundColor: '#dbeafe', color: '#0c4a6e', borderRadius: '4px', fontSize: '12px', fontWeight: '500' }}>
                                    NFe 55
                                  </span>
                                )}
                                {tenant.enabledModels && tenant.enabledModels.includes('57') && (
                                  <span style={{ display: 'inline-block', padding: '4px 8px', backgroundColor: '#d1fae5', color: '#065f46', borderRadius: '4px', fontSize: '12px', fontWeight: '500' }}>
                                    CTe 57
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px', minWidth: '280px' }}>
                            {editingTenantId === tenant.id ? (
                              <div style={{ display: 'grid', gap: '8px' }}>
                                <div>
                                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>SBX</div>
                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                    <input
                                      type="text"
                                      placeholder="Codigo Empresa"
                                      value={editingTaxCodes.sandbox.codigoEmpresa}
                                      onChange={(e) =>
                                        setEditingTaxCodes((prev) => ({
                                          ...prev,
                                          sandbox: { ...prev.sandbox, codigoEmpresa: e.target.value },
                                        }))
                                      }
                                      style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                    />
                                    <input
                                      type="text"
                                      placeholder="Codigo Contribuinte"
                                      value={editingTaxCodes.sandbox.codigoContribuinte}
                                      onChange={(e) =>
                                        setEditingTaxCodes((prev) => ({
                                          ...prev,
                                          sandbox: { ...prev.sandbox, codigoContribuinte: e.target.value },
                                        }))
                                      }
                                      style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                    />
                                  </div>
                                </div>
                                <div>
                                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>PRD</div>
                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                    <input
                                      type="text"
                                      placeholder="Codigo Empresa"
                                      value={editingTaxCodes.production.codigoEmpresa}
                                      onChange={(e) =>
                                        setEditingTaxCodes((prev) => ({
                                          ...prev,
                                          production: { ...prev.production, codigoEmpresa: e.target.value },
                                        }))
                                      }
                                      style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                    />
                                    <input
                                      type="text"
                                      placeholder="Codigo Contribuinte"
                                      value={editingTaxCodes.production.codigoContribuinte}
                                      onChange={(e) =>
                                        setEditingTaxCodes((prev) => ({
                                          ...prev,
                                          production: { ...prev.production, codigoContribuinte: e.target.value },
                                        }))
                                      }
                                      style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                    />
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div style={{ display: 'grid', gap: '6px', fontSize: '12px' }}>
                                <div>
                                  <strong>SBX:</strong>{' '}
                                  {tenant.taxComplianceCodes?.sandbox?.codigoEmpresa || '-'} / {tenant.taxComplianceCodes?.sandbox?.codigoContribuinte || '-'}
                                </div>
                                <div>
                                  <strong>PRD:</strong>{' '}
                                  {tenant.taxComplianceCodes?.production?.codigoEmpresa || '-'} / {tenant.taxComplianceCodes?.production?.codigoContribuinte || '-'}
                                </div>
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              {editingTenantId === tenant.id ? (
                                <>
                                  <button
                                    onClick={async () => {
                                      try {
                                        const tenantRef = doc(firestore, 'tenants', tenant.id);
                                        await updateDoc(tenantRef, {
                                          enabledModels: editingModels,
                                          taxComplianceCodes: {
                                            sandbox: {
                                              codigoEmpresa: editingTaxCodes.sandbox.codigoEmpresa || null,
                                              codigoContribuinte: editingTaxCodes.sandbox.codigoContribuinte || null,
                                              source: 'manual',
                                            },
                                            production: {
                                              codigoEmpresa: editingTaxCodes.production.codigoEmpresa || null,
                                              codigoContribuinte: editingTaxCodes.production.codigoContribuinte || null,
                                              source: 'manual',
                                            },
                                            updatedAt: new Date(),
                                            updatedBy: userProfile?.uid || 'unknown',
                                            updatedFrom: 'manual',
                                          },
                                        });
                                        setTenants(
                                          tenants.map((t) =>
                                            t.id === tenant.id
                                              ? {
                                                  ...t,
                                                  enabledModels: editingModels,
                                                  taxComplianceCodes: {
                                                    sandbox: { ...editingTaxCodes.sandbox },
                                                    production: { ...editingTaxCodes.production },
                                                  },
                                                }
                                              : t
                                          )
                                        );
                                        setEditingTenantId(null);
                                        setEditingModels([]);
                                        setEditingTaxCodes({
                                          sandbox: { codigoEmpresa: '', codigoContribuinte: '' },
                                          production: { codigoEmpresa: '', codigoContribuinte: '' },
                                        });
                                      } catch (error) {
                                        console.error('Erro ao atualizar tenant:', error);
                                      }
                                    }}
                                    style={{
                                      padding: '6px 12px',
                                      background: '#10b981',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                    }}
                                  >
                                    ✅ Salvar
                                  </button>
                                  <button
                                    onClick={() => {
                                      setEditingTenantId(null);
                                      setEditingModels([]);
                                      setEditingTaxCodes({
                                        sandbox: { codigoEmpresa: '', codigoContribuinte: '' },
                                        production: { codigoEmpresa: '', codigoContribuinte: '' },
                                      });
                                    }}
                                    style={{
                                      padding: '6px 12px',
                                      background: '#ef4444',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                    }}
                                  >
                                    ❌ Cancelar
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => {
                                    setEditingTenantId(tenant.id);
                                    setEditingModels(tenant.enabledModels || []);
                                    setEditingTaxCodes({
                                      sandbox: {
                                        codigoEmpresa: tenant.taxComplianceCodes?.sandbox?.codigoEmpresa || '',
                                        codigoContribuinte: tenant.taxComplianceCodes?.sandbox?.codigoContribuinte || '',
                                      },
                                      production: {
                                        codigoEmpresa: tenant.taxComplianceCodes?.production?.codigoEmpresa || '',
                                        codigoContribuinte: tenant.taxComplianceCodes?.production?.codigoContribuinte || '',
                                      },
                                    });
                                  }}
                                  style={{
                                    padding: '6px 12px',
                                    background: '#4169E1',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontSize: '12px',
                                  }}
                                >
                                  ✏️ Editar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                  Nenhum cliente cadastrado ainda. Crie um novo cliente acima!
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: USUÁRIOS */}
        {activeTab === 'users' && userProfile?.role === 'admin' && (
          <div>
            <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
              👥 Usuários
            </h2>
            {isLoadingUsers ? (
              <SkeletonLoader type="list" count={3} />
            ) : users.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Nome</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Email</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Role</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Tenants</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                        <td style={{ padding: '12px' }}>{user.name || '—'}</td>
                        <td style={{ padding: '12px' }}>{user.email || '—'}</td>
                        <td style={{ padding: '12px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '4px 8px',
                              borderRadius: '4px',
                              background: user.role === 'admin' ? '#fee2e2' : '#dbeafe',
                              color: user.role === 'admin' ? '#991b1b' : '#0c4a6e',
                              fontSize: '12px',
                              fontWeight: '600',
                            }}
                          >
                            {user.role || 'user'}
                          </span>
                        </td>
                        <td style={{ padding: '12px' }}>{user.tenants?.length || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                Nenhum usuário cadastrado
              </div>
            )}
          </div>
        )}

        {/* TAB 4: VINCULAR USUÁRIOS */}
        {activeTab === 'link-users' && userProfile?.role === 'admin' && (
          <div>
            <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
              🔗 Vincular Usuários aos Clientes/Tenants
            </h2>

            {linkMessage && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '6px',
                  marginBottom: '20px',
                  background: linkMessage.type === 'success' ? '#c8e6c9' : '#ffcdd2',
                  color: linkMessage.type === 'success' ? '#2e7d32' : '#c62828',
                  border: `1px solid ${linkMessage.type === 'success' ? '#81c784' : '#ef5350'}`,
                }}
              >
                {linkMessage.text}
              </div>
            )}

            <form onSubmit={handleLinkUser} style={{ maxWidth: '800px' }}>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600, fontSize: '14px' }}>
                  👥 Selecione um Usuário
                </label>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px',
                    border: '1px solid #ccc',
                    borderRadius: '4px',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                    fontFamily: 'system-ui',
                    backgroundColor: '#f9fafb',
                    cursor: 'pointer',
                  }}
                >
                  <option value="">— Escolha um usuário —</option>
                  {isLoadingUsers ? (
                    <option disabled>Carregando...</option>
                  ) : (
                    users.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name || user.email} ({user.role})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {selectedUserId && (
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', marginBottom: '12px', fontWeight: 600, fontSize: '14px' }}>
                    🏢 Selecione os Tenants/Clientes
                  </label>

                  {isLoadingClients || isLoadingTenants ? (
                    <SkeletonLoader type="list" count={3} />
                  ) : allClientsAndTenants.length > 0 ? (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
                        gap: '12px',
                      }}
                    >
                      {allClientsAndTenants.map((client) => (
                        <label
                          key={`${client.source}-${client.id}`}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            padding: '12px',
                            border: '1px solid #ddd',
                            borderRadius: '6px',
                            backgroundColor: selectedClientIds.includes(client.id) ? '#eff6ff' : 'white',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                          }}
                          onMouseOver={(e) => {
                            e.currentTarget.style.backgroundColor = '#f0f9ff';
                            e.currentTarget.style.borderColor = '#4169E1';
                          }}
                          onMouseOut={(e) => {
                            e.currentTarget.style.backgroundColor = selectedClientIds.includes(client.id)
                              ? '#eff6ff'
                              : 'white';
                            e.currentTarget.style.borderColor = '#ddd';
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={selectedClientIds.includes(client.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedClientIds([...selectedClientIds, client.id]);
                              } else {
                                setSelectedClientIds(
                                  selectedClientIds.filter((id) => id !== client.id)
                                );
                              }
                            }}
                            style={{
                              marginRight: '12px',
                              marginTop: '2px',
                              cursor: 'pointer',
                              width: '18px',
                              height: '18px',
                            }}
                          />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 500, fontSize: '13px', color: '#1f2937' }}>
                              {client.name}
                            </div>
                            <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
                              {client.email}
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                              Tenant: {client.tenantId}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                      Nenhum cliente/tenant cadastrado
                    </div>
                  )}
                </div>
              )}

              {selectedUserId && (
                <div
                  style={{
                    display: 'flex',
                    gap: '12px',
                    padding: '16px',
                    backgroundColor: '#f3f4f6',
                    borderRadius: '6px',
                    marginTop: '20px',
                  }}
                >
                  <button
                    type="submit"
                    disabled={isLinkingUser}
                    style={{
                      padding: '10px 20px',
                      background: isLinkingUser ? '#ccc' : '#4169E1',
                      color: 'white',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: isLinkingUser ? 'not-allowed' : 'pointer',
                      fontSize: '14px',
                      fontWeight: '600',
                      opacity: isLinkingUser ? 0.6 : 1,
                    }}
                  >
                    {isLinkingUser ? '⏳ Vinculando...' : '✅ Salvar Vinculação'}
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', color: '#666', fontSize: '13px' }}>
                    {selectedClientIds.length} tenant(s) selecionado(s)
                  </div>
                </div>
              )}
            </form>

            <div
              style={{
                marginTop: '24px',
                padding: '16px',
                backgroundColor: '#fef3c7',
                border: '1px solid #fcd34d',
                borderRadius: '8px',
                fontSize: '13px',
                color: '#92400e',
                lineHeight: '1.6',
              }}
            >
              <strong>💡 Dica:</strong> Selecione um usuário e escolha quais clientes/tenants ele pode acessar.
              Você pode atribuir um usuário a múltiplos tenants. Um usuário só pode acessar os tenants que estão vinculados aqui.
            </div>
          </div>
        )}
        </div>
      </div>

      {/* User Info - No final */}
      <div
        style={{
          marginTop: '24px',
          padding: '16px',
          backgroundColor: '#f3f4f6',
          borderRadius: '8px',
          fontSize: '13px',
          color: '#6b7280',
        }}
      >
        <strong>Usuário:</strong> {userProfile?.name} ({userProfile?.email})
        <br />
        <strong>Role:</strong> {userProfile?.role === 'admin' ? '👑 Admin' : '👤 User'}
      </div>
    </div>
  );
}
