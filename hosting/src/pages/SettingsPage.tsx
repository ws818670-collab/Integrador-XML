import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useCredentials, useClients, useUI } from '../context';
import { httpsCallable } from 'firebase/functions';
import { functions, firestore } from '../firebase-config';
import { CredentialsForm } from '../components/CredentialsForm';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { FiscalRulesSettings } from '../components/FiscalRulesSettings';
import { TaxCodeSettings } from '../components/TaxCodeSettings';
import { RetentionSettings } from '../components/RetentionSettings';
import { collection, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';
import { createNewTenant, sendCurrentUserPasswordResetEmail, updateUserProfile as updateAuthUserProfile, saveCredentialsSecurely, deleteCredentialsSecurely } from '../services/authService';
import { linkUserToClients } from '../services/userManagementService';
import '../styles/settings-page.css';

/**
 * SettingsPage: Página com Configurações + Admin
 * Deep link: /settings
 * Inclui: Credenciais Avalara, Create Tenant, Usuários, Clientes e Vincular Usuários
 */
export function SettingsPage() {
    type SettingsTab = 'credentials' | 'profile' | 'new-client' | 'clients-table' | 'users' | 'link-users' | 'fiscal-rules' | 'tax-codes' | 'retention';

    const navigate = useNavigate();
    const location = useLocation();
  const TENANTS_PAGE_SIZE = 10;
  const USERS_PAGE_SIZE = 8;

  type TaxCodePair = {
    codigoEmpresa: string;
    codigoContribuinte: string;
    codigoContribuintes: string;
    contribuintePorCnpj: string;
  };
  type TaxComplianceCompany = {
    cnpj: string;
    sandbox: TaxCodePair;
    production: TaxCodePair;
  };
  type ContribuinteByCnpjRow = {
    cnpj: string;
    codigo: string;
  };

  const { userProfile, userEmail, setAuthState, isAuthenticated } = useAuth();
  const {
    setCredentials,
    clientId: contextClientId,
    environment: contextEnvironment,
    hasSecret: contextHasSecret,
    savedAt: contextSavedAt,
  } = useCredentials();
  const { selectedClientId } = useClients();
  const { showToast } = useUI();
  const [isSaving, setIsSaving] = useState(false);
  const [initialCredentials, setInitialCredentials] = useState<{
    clientId: string;
    environment: 'sandbox' | 'production';
    hasSecret?: boolean;
  } | null>(null);
  const [isDeletingCredentials, setIsDeletingCredentials] = useState(false);
  const [pendingDeleteEnv, setPendingDeleteEnv] = useState<'sandbox' | 'production' | null>(null);

  // Tab ativa
  const [activeTab, setActiveTab] = useState<SettingsTab>('credentials');
  const [profileName, setProfileName] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSendingPasswordReset, setIsSendingPasswordReset] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    cnpj: '',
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

  // State para gerenciar tenants/clientes
  const [tenants, setTenants] = useState<any[]>([]);
  const [isLoadingTenants, setIsLoadingTenants] = useState(true);
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [editingTenantRowKey, setEditingTenantRowKey] = useState<string | null>(null);
  const [editingModels, setEditingModels] = useState<string[]>([]);
  const [editingTaxCodes, setEditingTaxCodes] = useState({
    sandbox: { codigoEmpresa: '', codigoContribuinte: '' },
    production: { codigoEmpresa: '', codigoContribuinte: '' },
  });
  const [editingTaxCompanies, setEditingTaxCompanies] = useState<TaxComplianceCompany[]>([]);
  const [isImportingTaxCodes, setIsImportingTaxCodes] = useState(false);
  const [taxCodesImportMessage, setTaxCodesImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantModelFilter, setTenantModelFilter] = useState<'all' | '55' | '57'>('all');
  const [clientsTableFilters, setClientsTableFilters] = useState({
    cliente: '',
    cnpj: '',
    modelo: '',
    sbxEmpresa: '',
    sbxContribuinte: '',
    prdEmpresa: '',
    prdContribuinte: '',
  });
  const [tenantPage, setTenantPage] = useState(1);
  const [tenantPageSize, setTenantPageSize] = useState<number | 'all'>(TENANTS_PAGE_SIZE);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [userPage, setUserPage] = useState(1);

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

  const toSearchableText = (value: unknown): string => {
    if (typeof value === 'string') return value.toLowerCase();
    if (typeof value === 'number') return String(value).toLowerCase();
    return '';
  };

  const getUserTenantCount = (user: any): number => {
    const linkedIds = Array.from(
      new Set(
        [
          ...(Array.isArray(user?.clientIds) ? user.clientIds : []),
          ...(Array.isArray(user?.tenantIds) ? user.tenantIds : []),
          ...(Array.isArray(user?.tenants) ? user.tenants : []),
        ].filter((value) => typeof value === 'string' && Boolean(value.trim()))
      )
    );

    return linkedIds.length;
  };

  const normalizeCnpj = (value: unknown): string => String(value || '').replace(/\D/g, '');

  const normalizeTaxComplianceCompanies = (value: unknown): TaxComplianceCompany[] => {
    if (!Array.isArray(value)) return [];

    return value
      .map((item: any) => ({
        cnpj: normalizeCnpj(item?.cnpj),
        sandbox: {
          codigoEmpresa: String(item?.sandbox?.codigoEmpresa || ''),
          codigoContribuinte: String(item?.sandbox?.codigoContribuinte || ''),
          codigoContribuintes: Array.isArray(item?.sandbox?.codigoContribuintes)
            ? item.sandbox.codigoContribuintes.map((value: unknown) => String(value || '').trim()).filter(Boolean).join(', ')
            : '',
          contribuintePorCnpj:
            item?.sandbox?.contribuintePorCnpj && typeof item.sandbox.contribuintePorCnpj === 'object'
              ? Object.entries(item.sandbox.contribuintePorCnpj)
                  .map(([cnpj, codigo]) => `${normalizeCnpj(cnpj)}:${String(codigo || '').trim()}`)
                  .filter((entry) => !entry.endsWith(':'))
                  .join(', ')
              : '',
        },
        production: {
          codigoEmpresa: String(item?.production?.codigoEmpresa || ''),
          codigoContribuinte: String(item?.production?.codigoContribuinte || ''),
          codigoContribuintes: Array.isArray(item?.production?.codigoContribuintes)
            ? item.production.codigoContribuintes.map((value: unknown) => String(value || '').trim()).filter(Boolean).join(', ')
            : '',
          contribuintePorCnpj:
            item?.production?.contribuintePorCnpj && typeof item.production.contribuintePorCnpj === 'object'
              ? Object.entries(item.production.contribuintePorCnpj)
                  .map(([cnpj, codigo]) => `${normalizeCnpj(cnpj)}:${String(codigo || '').trim()}`)
                  .filter((entry) => !entry.endsWith(':'))
                  .join(', ')
              : '',
        },
      }))
      .filter((item) => Boolean(item.cnpj));
  };

  const parseContribuintesList = (value: string): string[] =>
    Array.from(
      new Set(
        String(value || '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );

  const parseContribuintePorCnpj = (value: string): Record<string, string> =>
    String(value || '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .reduce<Record<string, string>>((acc, entry) => {
        const separatorIndex = entry.indexOf(':');
        if (separatorIndex <= 0) return acc;

        const cnpj = normalizeCnpj(entry.slice(0, separatorIndex));
        const codigo = entry.slice(separatorIndex + 1).trim();
        if (!cnpj || !codigo) return acc;

        acc[cnpj] = codigo;
        return acc;
      }, {});

  const parseContribuintePorCnpjRows = (value: string): ContribuinteByCnpjRow[] =>
    String(value || '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const separatorIndex = entry.indexOf(':');
        if (separatorIndex < 0) {
          return {
            cnpj: entry,
            codigo: '',
          };
        }

        return {
          cnpj: entry.slice(0, separatorIndex).trim(),
          codigo: entry.slice(separatorIndex + 1).trim(),
        };
      });

  const stringifyContribuintePorCnpjRows = (rows: ContribuinteByCnpjRow[]): string =>
    rows
      .map((row) => `${String(row.cnpj || '').trim()}:${String(row.codigo || '').trim()}`)
      .join(', ');

  const buildEmptyCompany = (): TaxComplianceCompany => ({
    cnpj: '',
    sandbox: { codigoEmpresa: '', codigoContribuinte: '', codigoContribuintes: '', contribuintePorCnpj: '' },
    production: { codigoEmpresa: '', codigoContribuinte: '', codigoContribuintes: '', contribuintePorCnpj: '' },
  });

  const normalizeTenant = (tenant: any) => {
    const cnpjs = Array.isArray(tenant?.cnpjs)
      ? Array.from(new Set(tenant.cnpjs.map((item: unknown) => normalizeCnpj(item)).filter(Boolean)))
      : [];

    const primaryCnpj = normalizeCnpj(tenant?.cnpj);
    if (primaryCnpj && !cnpjs.includes(primaryCnpj)) {
      cnpjs.unshift(primaryCnpj);
    }

    return {
      ...tenant,
      cnpj: primaryCnpj || tenant?.cnpj || '',
      cnpjs,
      taxComplianceCompanies: normalizeTaxComplianceCompanies(tenant?.taxComplianceCompanies),
    };
  };

  const totalLinkedAssignments = useMemo(
    () => users.reduce((acc, user) => acc + ((user.clientIds?.length || user.tenants?.length || 0) as number), 0),
    [users]
  );

  const filteredTenants = useMemo(() => {
    const search = tenantSearch.trim().toLowerCase();
    return tenants.filter((tenant) => {
      const tenantName = toSearchableText(tenant?.name);
      const tenantCnpj = toSearchableText(tenant?.cnpj);
      const tenantCnpjs = Array.isArray(tenant?.cnpjs)
        ? tenant.cnpjs.map((value: unknown) => toSearchableText(value)).join(' ')
        : '';
      const tenantCompaniesCnpjs = Array.isArray(tenant?.taxComplianceCompanies)
        ? tenant.taxComplianceCompanies
            .map((company: any) => toSearchableText(company?.cnpj))
            .filter(Boolean)
            .join(' ')
        : '';

      const matchesSearch =
        !search ||
        tenantName.includes(search) ||
        tenantCnpj.includes(search) ||
        tenantCnpjs.includes(search) ||
        tenantCompaniesCnpjs.includes(search);

      const models: string[] = Array.isArray(tenant.enabledModels)
        ? tenant.enabledModels.filter((model: unknown): model is string => typeof model === 'string')
        : [];
      const matchesModel = tenantModelFilter === 'all' || models.includes(tenantModelFilter);

      return matchesSearch && matchesModel;
    });
  }, [tenants, tenantSearch, tenantModelFilter]);

  const getTenantModels = (tenant: any): string[] =>
    Array.isArray(tenant?.enabledModels)
      ? tenant.enabledModels.filter((model: unknown): model is string => typeof model === 'string')
      : [];

  const getTenantEnvironmentSummary = (tenant: any, environment: 'sandbox' | 'production') => {
    const primaryCompany = Array.isArray(tenant?.taxComplianceCompanies) && tenant.taxComplianceCompanies.length > 0
      ? tenant.taxComplianceCompanies[0]
      : null;

    return {
      codigoEmpresa:
        String(primaryCompany?.[environment]?.codigoEmpresa || tenant?.taxComplianceCodes?.[environment]?.codigoEmpresa || '').trim(),
      codigoContribuinte:
        String(primaryCompany?.[environment]?.codigoContribuinte || tenant?.taxComplianceCodes?.[environment]?.codigoContribuinte || '').trim(),
    };
  };

  const clientsTableRows = useMemo(() => {
    return tenants.flatMap((tenant) => {
      const modelsText = getTenantModels(tenant).join(', ') || '-';
      const companies = Array.isArray(tenant?.taxComplianceCompanies) ? tenant.taxComplianceCompanies : [];

      if (companies.length === 0) {
        const sbx = getTenantEnvironmentSummary(tenant, 'sandbox');
        const prd = getTenantEnvironmentSummary(tenant, 'production');
        const fallbackCnpj = String(tenant?.cnpj || '').trim() || '-';

        return [{
          rowKey: `${tenant.id}:fallback`,
          tenant,
          tenantName: String(tenant?.name || '-'),
          cnpj: fallbackCnpj,
          modelsText,
          sbxEmpresa: sbx.codigoEmpresa || '-',
          sbxContribuinte: sbx.codigoContribuinte || '-',
          prdEmpresa: prd.codigoEmpresa || '-',
          prdContribuinte: prd.codigoContribuinte || '-',
          empresasCount: 0,
        }];
      }

      return companies.map((company: any, companyIndex: number) => ({
        rowKey: `${tenant.id}:company:${companyIndex}`,
        tenant,
        tenantName: String(tenant?.name || '-'),
        cnpj: String(company?.cnpj || '-').trim() || '-',
        modelsText,
        sbxEmpresa: String(company?.sandbox?.codigoEmpresa || '').trim() || '-',
        sbxContribuinte: String(company?.sandbox?.codigoContribuinte || '').trim() || '-',
        prdEmpresa: String(company?.production?.codigoEmpresa || '').trim() || '-',
        prdContribuinte: String(company?.production?.codigoContribuinte || '').trim() || '-',
        empresasCount: companies.length,
      }));
    });
  }, [tenants]);

  const clientsTableFilteredRows = useMemo(() => {
    const filters = {
      cliente: clientsTableFilters.cliente.trim().toLowerCase(),
      cnpj: clientsTableFilters.cnpj.trim().toLowerCase(),
      modelo: clientsTableFilters.modelo.trim().toLowerCase(),
      sbxEmpresa: clientsTableFilters.sbxEmpresa.trim().toLowerCase(),
      sbxContribuinte: clientsTableFilters.sbxContribuinte.trim().toLowerCase(),
      prdEmpresa: clientsTableFilters.prdEmpresa.trim().toLowerCase(),
      prdContribuinte: clientsTableFilters.prdContribuinte.trim().toLowerCase(),
    };

    return clientsTableRows.filter((row) => {
      if (filters.cliente && !row.tenantName.toLowerCase().includes(filters.cliente)) return false;
      if (filters.cnpj && !row.cnpj.toLowerCase().includes(filters.cnpj)) return false;
      if (filters.modelo && !row.modelsText.toLowerCase().includes(filters.modelo)) return false;
      if (filters.sbxEmpresa && !row.sbxEmpresa.toLowerCase().includes(filters.sbxEmpresa)) return false;
      if (filters.sbxContribuinte && !row.sbxContribuinte.toLowerCase().includes(filters.sbxContribuinte)) return false;
      if (filters.prdEmpresa && !row.prdEmpresa.toLowerCase().includes(filters.prdEmpresa)) return false;
      if (filters.prdContribuinte && !row.prdContribuinte.toLowerCase().includes(filters.prdContribuinte)) return false;

      return true;
    });
  }, [clientsTableFilters, clientsTableRows]);

  const paginatedClientsTableRows = useMemo(() => {
    const effectiveSize = tenantPageSize === 'all' ? Math.max(1, clientsTableFilteredRows.length) : tenantPageSize;
    const start = (tenantPage - 1) * effectiveSize;
    return clientsTableFilteredRows.slice(start, start + effectiveSize);
  }, [clientsTableFilteredRows, tenantPage, tenantPageSize]);

  const clientsTableTotalPages = useMemo(() => {
    const effectiveSize = tenantPageSize === 'all' ? Math.max(1, clientsTableFilteredRows.length) : tenantPageSize;
    return Math.max(1, Math.ceil(clientsTableFilteredRows.length / effectiveSize));
  }, [clientsTableFilteredRows.length, tenantPageSize]);

  const tenantTotalPages = useMemo(
    () => {
      const effectiveSize = tenantPageSize === 'all' ? Math.max(1, filteredTenants.length) : tenantPageSize;
      return Math.max(1, Math.ceil(filteredTenants.length / effectiveSize));
    },
    [filteredTenants.length, tenantPageSize]
  );

  const paginatedTenants = useMemo(() => {
    const effectiveSize = tenantPageSize === 'all' ? Math.max(1, filteredTenants.length) : tenantPageSize;
    const start = (tenantPage - 1) * effectiveSize;
    return filteredTenants.slice(start, start + effectiveSize);
  }, [filteredTenants, tenantPage, tenantPageSize]);

  const filteredUsers = useMemo(() => {
    const search = userSearch.trim().toLowerCase();
    return users.filter((user) => {
      const role = user.role || 'user';
      const matchesRole = userRoleFilter === 'all' || role === userRoleFilter;
      const userName = toSearchableText(user?.name);
      const userEmail = toSearchableText(user?.email);
      const userId = toSearchableText(user?.id);
      const matchesSearch =
        !search ||
        userName.includes(search) ||
        userEmail.includes(search) ||
        userId.includes(search);
      return matchesRole && matchesSearch;
    });
  }, [userRoleFilter, userSearch, users]);

  const userTotalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredUsers.length / USERS_PAGE_SIZE)),
    [filteredUsers.length]
  );

  const paginatedUsers = useMemo(() => {
    const start = (userPage - 1) * USERS_PAGE_SIZE;
    return filteredUsers.slice(start, start + USERS_PAGE_SIZE);
  }, [filteredUsers, userPage]);

  const settingsTabs = useMemo(
    () => [
      { id: 'credentials' as const, label: 'Credenciais', icon: '🔑' },
      { id: 'profile' as const, label: 'Perfil', icon: '👤' },
      ...(userProfile?.role === 'admin'
        ? [
            { id: 'new-client' as const, label: 'Novo Cliente', icon: '🏢' },
            { id: 'clients-table' as const, label: `Tabela Clientes (${tenants.length})`, icon: '📋' },
            { id: 'users' as const, label: `Usuários (${users.length})`, icon: '👥' },
            { id: 'link-users' as const, label: 'Vincular Usuários', icon: '🔗' },
            { id: 'fiscal-rules' as const, label: 'Regras Fiscais', icon: '📜' },
            { id: 'tax-codes' as const, label: 'Tax Codes', icon: '🏷️' },
            { id: 'retention' as const, label: 'Retenção', icon: '🗑️' },
          ]
        : []),
    ],
    [tenants.length, userProfile?.role, users.length]
  );

  const defaultFormData = useMemo(
    () => ({
      name: '',
      cnpj: '',
      enabledModels: ['55', '57'],
    }),
    []
  );

  const hasUnsavedChanges = useMemo(() => {
    const isNewClientDirty =
      formData.name !== defaultFormData.name ||
      formData.cnpj !== defaultFormData.cnpj ||
      formData.enabledModels.join(',') !== defaultFormData.enabledModels.join(',');

    const isLinkUsersDirty = selectedUserId !== '' || selectedClientIds.length > 0;
    const isTenantEditDirty = editingTenantId !== null;
    const isProfileDirty = profileName.trim() !== String(userProfile?.name || '').trim();

    return isNewClientDirty || isLinkUsersDirty || isTenantEditDirty || isProfileDirty;
  }, [defaultFormData, editingTenantId, formData, profileName, selectedClientIds.length, selectedUserId, userProfile?.name]);

  const activeFeedback = useMemo(() => {
    if (activeTab === 'profile') {
      return profileMessage;
    }

    if (activeTab === 'new-client') {
      return tenantMessage || taxCodesImportMessage;
    }

    if (activeTab === 'link-users') {
      return linkMessage;
    }

    return null;
  }, [activeTab, linkMessage, profileMessage, taxCodesImportMessage, tenantMessage]);

  const requestTabChange = (nextTab: SettingsTab) => {
    if (nextTab === activeTab) return;

    if (hasUnsavedChanges) {
      const confirmed = window.confirm('Existem alterações não salvas. Deseja trocar de aba mesmo assim?');
      if (!confirmed) {
        return;
      }
    }

    setActiveTab(nextTab);
    navigate(`/settings?tab=${nextTab}`, { replace: true });
  };

  const getTabFromSearch = (search: string): SettingsTab | null => {
    const tab = new URLSearchParams(search).get('tab');
    const allowedTabs: SettingsTab[] = ['credentials', 'profile', 'new-client', 'clients-table', 'users', 'link-users', 'fiscal-rules', 'tax-codes', 'retention'];
    return tab && allowedTabs.includes(tab as SettingsTab) ? (tab as SettingsTab) : null;
  };

  const handleSaveProfile = async () => {
    if (!userProfile?.uid) {
      setProfileMessage({ type: 'error', text: '❌ Usuário não autenticado.' });
      return;
    }

    const sanitizedName = profileName.trim();
    if (!sanitizedName) {
      setProfileMessage({ type: 'error', text: '❌ Informe um nome válido.' });
      return;
    }

    setIsSavingProfile(true);
    setProfileMessage(null);

    try {
      await updateAuthUserProfile(userProfile.uid, { name: sanitizedName });
      setAuthState({
        isAuthenticated,
        isLoading: false,
        userEmail,
        userProfile: {
          ...userProfile,
          name: sanitizedName,
          updatedAt: new Date(),
        },
        sessionExpired: false,
      });
      setProfileMessage({ type: 'success', text: '✅ Perfil atualizado com sucesso.' });
    } catch (error) {
      const errorText = error instanceof Error ? error.message : 'Erro desconhecido';
      setProfileMessage({ type: 'error', text: `❌ ${errorText}` });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSendPasswordReset = async () => {
    setIsSendingPasswordReset(true);
    setProfileMessage(null);
    try {
      await sendCurrentUserPasswordResetEmail();
      setProfileMessage({
        type: 'success',
        text: `✅ Email de redefinição enviado para ${userEmail || userProfile?.email || 'seu e-mail'}.`,
      });
    } catch (error) {
      const errorText = error instanceof Error ? error.message : 'Erro desconhecido';
      setProfileMessage({ type: 'error', text: `❌ ${errorText}` });
    } finally {
      setIsSendingPasswordReset(false);
    }
  };

  const startEditingTenant = (tenant: any, rowKey?: string) => {
    setEditingTenantId(tenant.id);
    setEditingTenantRowKey(rowKey || `${tenant.id}:fallback`);
    setEditingModels(getTenantModels(tenant));
    setEditingTaxCompanies(
      (Array.isArray(tenant.taxComplianceCompanies) ? tenant.taxComplianceCompanies : []).map(
        (company: any) => ({
          cnpj: String(company?.cnpj || ''),
          sandbox: {
            codigoEmpresa: String(company?.sandbox?.codigoEmpresa || ''),
            codigoContribuinte: String(company?.sandbox?.codigoContribuinte || ''),
            codigoContribuintes: Array.isArray(company?.sandbox?.codigoContribuintes)
              ? company.sandbox.codigoContribuintes
                  .map((value: unknown) => String(value || '').trim())
                  .filter(Boolean)
                  .join(', ')
              : '',
            contribuintePorCnpj:
              company?.sandbox?.contribuintePorCnpj && typeof company.sandbox.contribuintePorCnpj === 'object'
                ? Object.entries(company.sandbox.contribuintePorCnpj)
                    .map(([cnpj, codigo]) => `${normalizeCnpj(cnpj)}:${String(codigo || '').trim()}`)
                    .filter((entry) => !entry.endsWith(':'))
                    .join(', ')
                : '',
          },
          production: {
            codigoEmpresa: String(company?.production?.codigoEmpresa || ''),
            codigoContribuinte: String(company?.production?.codigoContribuinte || ''),
            codigoContribuintes: Array.isArray(company?.production?.codigoContribuintes)
              ? company.production.codigoContribuintes
                  .map((value: unknown) => String(value || '').trim())
                  .filter(Boolean)
                  .join(', ')
              : '',
            contribuintePorCnpj:
              company?.production?.contribuintePorCnpj && typeof company.production.contribuintePorCnpj === 'object'
                ? Object.entries(company.production.contribuintePorCnpj)
                    .map(([cnpj, codigo]) => `${normalizeCnpj(cnpj)}:${String(codigo || '').trim()}`)
                    .filter((entry) => !entry.endsWith(':'))
                    .join(', ')
                : '',
          },
        })
      )
    );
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
  };

  const stopEditingTenant = () => {
    setEditingTenantId(null);
    setEditingTenantRowKey(null);
    setEditingModels([]);
    setEditingTaxCompanies([]);
    setEditingTaxCodes({
      sandbox: { codigoEmpresa: '', codigoContribuinte: '' },
      production: { codigoEmpresa: '', codigoContribuinte: '' },
    });
  };

  const saveTenantEdition = async (tenant: any, rowKey?: string) => {
    const normalizedCompanies = editingTaxCompanies
      .map((company) => ({
        cnpj: normalizeCnpj(company.cnpj),
        sandbox: {
          codigoEmpresa: String(company.sandbox.codigoEmpresa || '').trim(),
          codigoContribuinte: String(company.sandbox.codigoContribuinte || '').trim(),
          codigoContribuintes: parseContribuintesList(company.sandbox.codigoContribuintes),
          contribuintePorCnpj: parseContribuintePorCnpj(company.sandbox.contribuintePorCnpj),
        },
        production: {
          codigoEmpresa: String(company.production.codigoEmpresa || '').trim(),
          codigoContribuinte: String(company.production.codigoContribuinte || '').trim(),
          codigoContribuintes: parseContribuintesList(company.production.codigoContribuintes),
          contribuintePorCnpj: parseContribuintePorCnpj(company.production.contribuintePorCnpj),
        },
      }))
      .filter((company) => Boolean(company.cnpj));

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
      taxComplianceCompanies: normalizedCompanies,
      cnpjs: Array.from(
        new Set(
          [
            ...normalizedCompanies.map((company) => company.cnpj),
            normalizeCnpj(tenant.cnpj),
          ].filter(Boolean)
        )
      ),
    });

    setTenants((prevTenants) =>
      prevTenants.map((t) =>
        t.id === tenant.id
          ? {
              ...t,
              enabledModels: editingModels,
              taxComplianceCodes: {
                sandbox: { ...editingTaxCodes.sandbox },
                production: { ...editingTaxCodes.production },
              },
              taxComplianceCompanies: normalizedCompanies,
              cnpjs: Array.from(
                new Set(
                  [
                    ...normalizedCompanies.map((company) => company.cnpj),
                    normalizeCnpj(t.cnpj),
                  ].filter(Boolean)
                )
              ),
            }
          : t
      )
    );

    setEditingTaxCompanies(
      normalizedCompanies.map((company) => ({
        cnpj: company.cnpj,
        sandbox: {
          codigoEmpresa: String(company?.sandbox?.codigoEmpresa || ''),
          codigoContribuinte: String(company?.sandbox?.codigoContribuinte || ''),
          codigoContribuintes: Array.isArray(company?.sandbox?.codigoContribuintes)
            ? company.sandbox.codigoContribuintes.map((value: unknown) => String(value || '').trim()).filter(Boolean).join(', ')
            : '',
          contribuintePorCnpj:
            company?.sandbox?.contribuintePorCnpj && typeof company.sandbox.contribuintePorCnpj === 'object'
              ? Object.entries(company.sandbox.contribuintePorCnpj)
                  .map(([cnpj, codigo]) => `${normalizeCnpj(cnpj)}:${String(codigo || '').trim()}`)
                  .filter((entry) => !entry.endsWith(':'))
                  .join(', ')
              : '',
        },
        production: {
          codigoEmpresa: String(company?.production?.codigoEmpresa || ''),
          codigoContribuinte: String(company?.production?.codigoContribuinte || ''),
          codigoContribuintes: Array.isArray(company?.production?.codigoContribuintes)
            ? company.production.codigoContribuintes.map((value: unknown) => String(value || '').trim()).filter(Boolean).join(', ')
            : '',
          contribuintePorCnpj:
            company?.production?.contribuintePorCnpj && typeof company.production.contribuintePorCnpj === 'object'
              ? Object.entries(company.production.contribuintePorCnpj)
                  .map(([cnpj, codigo]) => `${normalizeCnpj(cnpj)}:${String(codigo || '').trim()}`)
                  .filter((entry) => !entry.endsWith(':'))
                  .join(', ')
              : '',
        },
      }))
    );

    // Keep editor open on the same row after save.
    setEditingTenantId(tenant.id);
    setEditingTenantRowKey(rowKey || `${tenant.id}:fallback`);
  };

  // Sincronizar estado visual de credenciais com o cliente selecionado no contexto global.
  useEffect(() => {
    if (!selectedClientId) {
      setInitialCredentials(null);
      return;
    }

    if (contextClientId && contextHasSecret) {
      setInitialCredentials({
        clientId: contextClientId,
        environment: contextEnvironment,
        hasSecret: contextHasSecret,
      });
      return;
    }

    setInitialCredentials(null);
    // contextSavedAt está aqui como trigger intencional: força re-sync quando savedAt muda
  }, [selectedClientId, contextClientId, contextEnvironment, contextHasSecret, contextSavedAt]);

  // Bug fix: fechar painel de confirmação de exclusão ao trocar de cliente
  useEffect(() => {
    setPendingDeleteEnv(null);
  }, [selectedClientId]);

  useEffect(() => {
    setProfileName(String(userProfile?.name || ''));
  }, [userProfile?.name]);

  useEffect(() => {
    const tabFromSearch = getTabFromSearch(location.search);
    if (tabFromSearch && tabFromSearch !== activeTab) {
      setActiveTab(tabFromSearch);
    }
  }, [activeTab, location.search]);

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
        const tenantsList = snapshot.docs.map(doc => normalizeTenant({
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

  useEffect(() => {
    const currentTotalPages = activeTab === 'clients-table' ? clientsTableTotalPages : tenantTotalPages;
    if (tenantPage > currentTotalPages) {
      setTenantPage(currentTotalPages);
    }
  }, [activeTab, clientsTableTotalPages, tenantPage, tenantTotalPages]);
  
  useEffect(() => {
    if (userPage > userTotalPages) {
      setUserPage(userTotalPages);
    }
  }, [userPage, userTotalPages]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) {
        return;
      }

      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleSaveCredentials = async (credentials: {
    clientId: string;
    clientSecret: string;
    environment: 'sandbox' | 'production';
  }) => {
    if (!selectedClientId) {
      showToast('Selecione um cliente na barra superior antes de salvar credenciais', 'error');
      return;
    }

    setIsSaving(true);

    try {
      await saveCredentialsSecurely({
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
        environment: credentials.environment,
        tenantId: selectedClientId,
      });

      setCredentials({
        clientId: credentials.clientId,
        environment: credentials.environment,
        hasSecret: true,
        savedAt: new Date(),
      });

      setInitialCredentials({
        clientId: credentials.clientId,
        environment: credentials.environment,
        hasSecret: true,
      });

      showToast('Credenciais salvas com sucesso', 'success');
    } catch (error: any) {
      showToast(`Erro ao salvar credenciais de ${credentials.environment}. Tente novamente.`, 'error');
      console.error('Erro ao salvar credenciais:', error);
    } finally {
      setIsSaving(false);
    }
  };
  
  const handleDeleteCredentials = (environment: 'sandbox' | 'production') => {
    setPendingDeleteEnv(environment);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteEnv || !selectedClientId) return;

    setIsDeletingCredentials(true);

    try {
      await deleteCredentialsSecurely(selectedClientId, pendingDeleteEnv);

      setInitialCredentials(null);
      setCredentials({
        clientId: null,
        environment: pendingDeleteEnv,
        hasSecret: false,
        savedAt: null,
      });

      showToast(`Credenciais ${pendingDeleteEnv} removidas com sucesso`, 'success');
    } catch (error: any) {
      showToast(`Erro ao excluir credenciais de ${pendingDeleteEnv}. Tente novamente.`, 'error');
      console.error('Erro ao excluir credenciais:', error);
    } finally {
      setIsDeletingCredentials(false);
      setPendingDeleteEnv(null);
    }
  };

  // Handle criar tenant
  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingTenant(true);
    setTenantMessage(null);

    try {
      const normalizedCnpjs = Array.from(
        new Set(
          formData.cnpj
            .split(',')
            .map((item) => item.replace(/\D/g, '').trim())
            .filter(Boolean)
        )
      );

      const result = await createNewTenant({
        name: formData.name,
        cnpj: normalizedCnpjs[0] || undefined,
        enabledModels: formData.enabledModels,
      });

      setTenantMessage({
        type: 'success',
        text: `✅ ${result.message}`,
      });

      setFormData(defaultFormData);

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
      setSelectedUserId('');
      setSelectedClientIds([]);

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
    const tenantsList = snapshot.docs.map((doc) => normalizeTenant({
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

  const isClientsTableActive = activeTab === 'clients-table';

  return (
    <div className="settings-page-shell" style={{ 
      padding: isClientsTableActive ? '20px 12px' : '32px 24px', 
      maxWidth: isClientsTableActive ? '1760px' : '1200px', 
      width: '100%',
      margin: '0 auto',
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #f8fafc 0%, #eef2f7 100%)',
    }}>
      {/* HEADER COM GRADIENTE */}
      <div className="reveal-section reveal-delay-1 settings-hero" style={{
        marginBottom: '32px',
        background: 'linear-gradient(135deg, #1a3278 0%, #1e3a8a 68%, #264aa8 100%)',
        borderRadius: '16px',
        padding: '40px 32px',
        color: 'white',
        boxShadow: '0 12px 30px rgba(30, 58, 138, 0.28)',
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

      <div className="settings-summary-grid reveal-section reveal-delay-2">
        <article className="settings-summary-card">
          <span>Clientes cadastrados</span>
          <strong>{tenants.length}</strong>
        </article>
        <article className="settings-summary-card">
          <span>Usuários ativos</span>
          <strong>{users.length}</strong>
        </article>
        <article className="settings-summary-card">
          <span>Vínculos usuário-cliente</span>
          <strong>{totalLinkedAssignments}</strong>
        </article>
        <article className="settings-summary-card">
          <span>Credencial do cliente atual</span>
          <strong>{contextHasSecret ? 'Configurada' : 'Pendente'}</strong>
        </article>
      </div>

      {/* TABS/ABAS - PILLS DESIGN */}
      <div className="reveal-section reveal-delay-3 settings-tabs" style={{
        display: 'flex',
        gap: '12px',
        marginBottom: '32px',
        overflowX: 'auto',
        paddingBottom: '8px',
        scrollBehavior: 'smooth',
      }}>
        {settingsTabs.map((tab) => (
          <button
            key={tab.id}
            className={`settings-tab-pill ${activeTab === tab.id ? 'is-active' : ''}`}
            onClick={() => requestTabChange(tab.id)}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* CONTEÚDO DAS ABAS */}
      <div className="reveal-section reveal-delay-3 settings-content-surface" style={{
        backgroundColor: 'white',
        border: '1px solid rgba(59, 130, 246, 0.1)',
        borderRadius: '20px',
        padding: isClientsTableActive ? '16px' : '32px',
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
          background: 'radial-gradient(circle, rgba(30, 58, 138, 0.08) 0%, transparent 70%)',
          borderRadius: '50%',
          pointerEvents: 'none',
        }} />
        
        <div style={{
          position: 'relative',
          zIndex: 1,
        }} className="settings-tab-content" key={activeTab}>
        {activeFeedback && (
          <div className={`settings-feedback-banner ${activeFeedback.type}`}>
            {activeFeedback.text}
          </div>
        )}

        {activeTab === 'profile' && (
          <div style={{ maxWidth: '680px' }}>
            <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
              👤 Perfil do Usuário
            </h2>

            <div style={{ display: 'grid', gap: '14px', marginBottom: '20px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#334155' }}>
                  Nome
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Seu nome"
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#334155' }}>
                  Email
                </label>
                <input
                  type="text"
                  value={userEmail || userProfile?.email || ''}
                  readOnly
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', background: '#f8fafc', color: '#64748b' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#334155' }}>
                  Perfil de acesso
                </label>
                <input
                  type="text"
                  value={userProfile?.role === 'admin' ? 'Admin' : 'Usuário'}
                  readOnly
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', background: '#f8fafc', color: '#64748b' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={isSavingProfile || !profileName.trim()}
                style={{
                  padding: '10px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: isSavingProfile ? '#94a3b8' : '#2563eb',
                  color: '#fff',
                  cursor: isSavingProfile ? 'not-allowed' : 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                }}
              >
                {isSavingProfile ? '⏳ Salvando...' : '💾 Salvar Perfil'}
              </button>

              <button
                type="button"
                onClick={handleSendPasswordReset}
                disabled={isSendingPasswordReset}
                style={{
                  padding: '10px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  color: '#334155',
                  cursor: isSendingPasswordReset ? 'not-allowed' : 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                }}
              >
                {isSendingPasswordReset ? '⏳ Enviando...' : '🔐 Redefinir Senha por Email'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: CREDENCIAIS */}
        {activeTab === 'credentials' && (
          <div>
            {pendingDeleteEnv && (
              <div style={{
                padding: '16px', borderRadius: '8px', border: '1px solid var(--color-status-rejected)',
                background: 'var(--color-background-raised)', marginBottom: '12px'
              }}>
                <p style={{ margin: '0 0 12px', fontSize: '14px', color: 'var(--color-foreground)' }}>
                  Excluir credenciais de <strong>{pendingDeleteEnv}</strong> do tenant{' '}
                  <strong>{tenants.find(t => t.id === selectedClientId)?.name || selectedClientId}</strong>?
                  Esta ação é irreversível e o token OAuth será invalidado imediatamente.
                </p>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={handleConfirmDelete}
                    disabled={isDeletingCredentials}
                    style={{
                      background: 'var(--color-status-rejected)', color: 'white', border: 'none',
                      borderRadius: '6px', padding: '8px 16px', cursor: isDeletingCredentials ? 'not-allowed' : 'pointer',
                      opacity: isDeletingCredentials ? 0.7 : 1,
                    }}
                  >
                    {isDeletingCredentials ? 'Excluindo...' : 'Confirmar exclusão'}
                  </button>
                  <button
                    onClick={() => setPendingDeleteEnv(null)}
                    disabled={isDeletingCredentials}
                    style={{
                      background: 'var(--color-background-raised)', border: '1px solid var(--color-border)',
                      borderRadius: '6px', padding: '8px 16px', cursor: isDeletingCredentials ? 'not-allowed' : 'pointer',
                      color: 'var(--color-foreground)',
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <CredentialsForm
              onSave={handleSaveCredentials}
              onDeleteCredentials={handleDeleteCredentials}
              onEnvironmentChange={(nextEnv) => setCredentials({ environment: nextEnv })}
              initialCredentials={initialCredentials}
              isSaving={isSaving}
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

        {/* TAB 2: CRIAR NOVO CLIENTE / TABELA DE CLIENTES */}
        {(activeTab === 'new-client' || activeTab === 'clients-table') && userProfile?.role === 'admin' && (
          <div>
            {activeTab === 'new-client' && (
              <>
            <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
              🏢 Novo Cliente
            </h2>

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
                  CNPJ(s) (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: 12.345.678/0001-90, 98.765.432/0001-10"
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
                <small style={{ color: '#6b7280', display: 'block', marginTop: '6px' }}>
                  Informe varios CNPJs separados por virgula para habilitar relacionamento 1 cliente : N empresas.
                </small>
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
                <button
                  type="button"
                  onClick={() => requestTabChange('clients-table')}
                  style={{
                    padding: '10px 20px',
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    borderRadius: '6px',
                    cursor: 'pointer',
                  }}
                >
                  📋 Abrir Tabela de Clientes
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
            </div>
              </>
            )}

            {activeTab === 'clients-table' && (
              <div>
                <h2 style={{ marginBottom: '8px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
                  📋 Tabela de Clientes
                </h2>
                <div style={{ marginBottom: '20px', fontSize: '13px', color: '#64748b' }}>
                  Tela dedicada para visualizar e editar o mapeamento fiscal por cliente em formato de tabela.
                </div>
              </div>
            )}

            {/* LISTAGEM DE CLIENTES CADASTRADOS */}
            {activeTab === 'clients-table' && (
            <>
            <div style={{ marginTop: '28px' }}>
              <div
                style={{
                  border: '1px solid #e5e7eb',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  background: '#ffffff',
                  boxShadow: '0 10px 26px rgba(15, 23, 42, 0.06)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '14px 16px',
                    borderBottom: '1px solid #e5e7eb',
                    background: '#f8fafc',
                  }}
                >
                  <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>Registros</div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!editingTenantId) {
                        window.alert('Clique em Editar no cliente desejado para adicionar CNPJs (1:N) direto na tabela.');
                        return;
                      }

                      setEditingTaxCompanies((prev) => [...prev, buildEmptyCompany()]);
                    }}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '10px',
                      border: '1px solid #6366f1',
                      background: '#4f46e5',
                      color: '#fff',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    + CNPJ (1:N)
                  </button>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>Cliente</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>CNPJ</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>Modelos</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>SBX Empresa</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>SBX Contrib.</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>PRD Empresa</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>PRD Contrib.</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>Empresas</th>
                        <th style={{ textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #e5e7eb', fontSize: '13px', color: '#0f172a' }}>Ações</th>
                      </tr>
                      <tr>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }}><input type="text" placeholder="Filtrar" value={clientsTableFilters.cliente} onChange={(e) => { setClientsTableFilters((prev) => ({ ...prev, cliente: e.target.value })); setTenantPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '12px' }} /></th>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }}><input type="text" placeholder="Filtrar" value={clientsTableFilters.cnpj} onChange={(e) => { setClientsTableFilters((prev) => ({ ...prev, cnpj: e.target.value })); setTenantPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '12px' }} /></th>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }}><input type="text" placeholder="Filtrar" value={clientsTableFilters.modelo} onChange={(e) => { setClientsTableFilters((prev) => ({ ...prev, modelo: e.target.value })); setTenantPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '12px' }} /></th>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }}><input type="text" placeholder="Filtrar" value={clientsTableFilters.sbxEmpresa} onChange={(e) => { setClientsTableFilters((prev) => ({ ...prev, sbxEmpresa: e.target.value })); setTenantPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '12px' }} /></th>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }}><input type="text" placeholder="Filtrar" value={clientsTableFilters.sbxContribuinte} onChange={(e) => { setClientsTableFilters((prev) => ({ ...prev, sbxContribuinte: e.target.value })); setTenantPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '12px' }} /></th>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }}><input type="text" placeholder="Filtrar" value={clientsTableFilters.prdEmpresa} onChange={(e) => { setClientsTableFilters((prev) => ({ ...prev, prdEmpresa: e.target.value })); setTenantPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '12px' }} /></th>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }}><input type="text" placeholder="Filtrar" value={clientsTableFilters.prdContribuinte} onChange={(e) => { setClientsTableFilters((prev) => ({ ...prev, prdContribuinte: e.target.value })); setTenantPage(1); }} style={{ width: '100%', padding: '7px 10px', borderRadius: '10px', border: '1px solid #d1d5db', fontSize: '12px' }} /></th>
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }} />
                        <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb' }} />
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedClientsTableRows.map((row, index) => {
                        const tenant = row.tenant;

                        return (
                          <React.Fragment key={`clients-grid-${row.rowKey}`}>
                            <tr style={{ background: index % 2 === 0 ? '#fff' : '#fafafa' }}>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.tenantName || '-'}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.cnpj || '-'}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.modelsText}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.sbxEmpresa}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.sbxContribuinte}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.prdEmpresa}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.prdContribuinte}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px', color: '#334155' }}>{row.empresasCount}</td>
                              <td style={{ padding: '10px 14px', borderBottom: '1px solid #edf2f7', fontSize: '13px' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingTenantId === tenant.id && editingTenantRowKey === row.rowKey) {
                                      stopEditingTenant();
                                      return;
                                    }
                                    startEditingTenant(tenant, row.rowKey);
                                  }}
                                  style={{ background: 'transparent', color: '#1d4ed8', border: 'none', cursor: 'pointer', padding: 0, fontSize: '12px', fontWeight: 600 }}
                                >
                                  {editingTenantId === tenant.id && editingTenantRowKey === row.rowKey ? 'Fechar' : 'Editar 1:N'}
                                </button>
                              </td>
                            </tr>

                            {editingTenantId === tenant.id && editingTenantRowKey === row.rowKey && (
                              <tr style={{ background: '#f8fafc' }}>
                                <td colSpan={9} style={{ padding: '14px', borderBottom: '1px solid #dbe3ee' }}>
                                  <div style={{ display: 'grid', gap: '10px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>Editar 1:N por CNPJ (direto na tabela)</div>
                                      <button
                                        type="button"
                                        onClick={() => setEditingTaxCompanies((prev) => [...prev, buildEmptyCompany()])}
                                        style={{ padding: '5px 10px', background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd', borderRadius: '6px', cursor: 'pointer', fontSize: '11px', fontWeight: 600 }}
                                      >
                                        + Adicionar CNPJ
                                      </button>
                                    </div>

                                    <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                                        <input
                                          type="checkbox"
                                          checked={editingModels.includes('55')}
                                          onChange={(e) => {
                                            if (e.target.checked) {
                                              setEditingModels([...editingModels, '55'].sort());
                                            } else {
                                              setEditingModels(editingModels.filter((m) => m !== '55'));
                                            }
                                          }}
                                        />
                                        NFe 55
                                      </label>
                                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                                        <input
                                          type="checkbox"
                                          checked={editingModels.includes('57')}
                                          onChange={(e) => {
                                            if (e.target.checked) {
                                              setEditingModels([...editingModels, '57'].sort());
                                            } else {
                                              setEditingModels(editingModels.filter((m) => m !== '57'));
                                            }
                                          }}
                                        />
                                        CTe 57
                                      </label>
                                    </div>

                                    <div style={{ overflowX: 'auto' }}>
                                      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', background: '#fff', border: '1px solid #e2e8f0' }}>
                                        <thead>
                                          <tr style={{ background: '#f1f5f9' }}>
                                            <th style={{ textAlign: 'left', padding: '8px', fontSize: '11px' }}>CNPJ</th>
                                            <th style={{ textAlign: 'left', padding: '8px', fontSize: '11px' }}>SBX Empresa</th>
                                            <th style={{ textAlign: 'left', padding: '8px', fontSize: '11px' }}>SBX Contribuinte</th>
                                            <th style={{ textAlign: 'left', padding: '8px', fontSize: '11px' }}>PRD Empresa</th>
                                            <th style={{ textAlign: 'left', padding: '8px', fontSize: '11px' }}>PRD Contribuinte</th>
                                            <th style={{ textAlign: 'left', padding: '8px', fontSize: '11px' }}>Ação</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {editingTaxCompanies.map((company, companyIndex) => (
                                            <tr key={`${tenant.id}-inline-company-${companyIndex}`}>
                                              <td style={{ padding: '8px', borderTop: '1px solid #f1f5f9' }}>
                                                <input
                                                  type="text"
                                                  placeholder="CNPJ"
                                                  value={company.cnpj}
                                                  onChange={(e) =>
                                                    setEditingTaxCompanies((prev) =>
                                                      prev.map((item, idx) => (idx === companyIndex ? { ...item, cnpj: e.target.value } : item))
                                                    )
                                                  }
                                                  style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                                />
                                              </td>
                                              <td style={{ padding: '8px', borderTop: '1px solid #f1f5f9' }}>
                                                <input
                                                  type="text"
                                                  placeholder="Código Empresa"
                                                  value={company.sandbox.codigoEmpresa}
                                                  onChange={(e) =>
                                                    setEditingTaxCompanies((prev) =>
                                                      prev.map((item, idx) =>
                                                        idx === companyIndex ? { ...item, sandbox: { ...item.sandbox, codigoEmpresa: e.target.value } } : item
                                                      )
                                                    )
                                                  }
                                                  style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                                />
                                              </td>
                                              <td style={{ padding: '8px', borderTop: '1px solid #f1f5f9' }}>
                                                <input
                                                  type="text"
                                                  placeholder="Código Contribuinte"
                                                  value={company.sandbox.codigoContribuinte}
                                                  onChange={(e) =>
                                                    setEditingTaxCompanies((prev) =>
                                                      prev.map((item, idx) =>
                                                        idx === companyIndex ? { ...item, sandbox: { ...item.sandbox, codigoContribuinte: e.target.value } } : item
                                                      )
                                                    )
                                                  }
                                                  style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                                />
                                              </td>
                                              <td style={{ padding: '8px', borderTop: '1px solid #f1f5f9' }}>
                                                <input
                                                  type="text"
                                                  placeholder="Código Empresa"
                                                  value={company.production.codigoEmpresa}
                                                  onChange={(e) =>
                                                    setEditingTaxCompanies((prev) =>
                                                      prev.map((item, idx) =>
                                                        idx === companyIndex ? { ...item, production: { ...item.production, codigoEmpresa: e.target.value } } : item
                                                      )
                                                    )
                                                  }
                                                  style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                                />
                                              </td>
                                              <td style={{ padding: '8px', borderTop: '1px solid #f1f5f9' }}>
                                                <input
                                                  type="text"
                                                  placeholder="Código Contribuinte"
                                                  value={company.production.codigoContribuinte}
                                                  onChange={(e) =>
                                                    setEditingTaxCompanies((prev) =>
                                                      prev.map((item, idx) =>
                                                        idx === companyIndex ? { ...item, production: { ...item.production, codigoContribuinte: e.target.value } } : item
                                                      )
                                                    )
                                                  }
                                                  style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                                />
                                              </td>
                                              <td style={{ padding: '8px', borderTop: '1px solid #f1f5f9' }}>
                                                <button
                                                  type="button"
                                                  onClick={() => setEditingTaxCompanies((prev) => prev.filter((_, idx) => idx !== companyIndex))}
                                                  style={{ padding: '6px 8px', background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                                                >
                                                  Remover
                                                </button>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                      <button
                                        type="button"
                                        onClick={stopEditingTenant}
                                        style={{ padding: '7px 12px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}
                                      >
                                        Cancelar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await saveTenantEdition(tenant, row.rowKey);
                                          } catch (error) {
                                            console.error('Erro ao atualizar tenant:', error);
                                          }
                                        }}
                                        style={{ padding: '7px 12px', background: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}
                                      >
                                        Salvar
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="settings-pagination" style={{ marginTop: '10px' }}>
                <span>
                  Página {tenantPage} de {clientsTableTotalPages} ({clientsTableFilteredRows.length} registro(s))
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label htmlFor="tenant-page-size" style={{ fontSize: '12px', color: '#64748b' }}>
                    Exibir
                  </label>
                  <select
                    id="tenant-page-size"
                    value={String(tenantPageSize)}
                    onChange={(e) => {
                      const value = e.target.value;
                      setTenantPageSize(value === 'all' ? 'all' : Number(value));
                      setTenantPage(1);
                    }}
                    style={{ border: '1px solid #d1d5db', borderRadius: '6px', padding: '5px 8px', fontSize: '12px', color: '#334155' }}
                  >
                    <option value="10">10</option>
                    <option value="15">15</option>
                    <option value="20">20</option>
                    <option value="all">Tudo</option>
                  </select>
                </div>
                <div className="settings-pagination-actions">
                  <button
                    type="button"
                    onClick={() => setTenantPage((prev) => Math.max(1, prev - 1))}
                    disabled={tenantPage === 1}
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() => setTenantPage((prev) => Math.min(clientsTableTotalPages, prev + 1))}
                    disabled={tenantPage >= clientsTableTotalPages}
                  >
                    Próxima
                  </button>
                </div>
              </div>
            </div>
            <div style={{ marginTop: '40px', paddingTop: '32px', borderTop: '2px solid #e5e7eb', display: 'none' }}>
              <h3 style={{ marginBottom: '20px', fontSize: '16px', fontWeight: '600', color: '#1f2937' }}>
                🛠️ Editor Detalhado de Cliente
              </h3>

              <div className="settings-filters-row">
                <input
                  className="settings-filter-input"
                  type="text"
                  placeholder="Buscar por nome ou CNPJ"
                  value={tenantSearch}
                  onChange={(e) => {
                    setTenantSearch(e.target.value);
                    setTenantPage(1);
                  }}
                />
                <select
                  className="settings-filter-select"
                  value={tenantModelFilter}
                  onChange={(e) => {
                    setTenantModelFilter(e.target.value as 'all' | '55' | '57');
                    setTenantPage(1);
                  }}
                >
                  <option value="all">Todos os modelos</option>
                  <option value="55">Somente NFe 55</option>
                  <option value="57">Somente CTe 57</option>
                </select>
              </div>

              {isLoadingTenants ? (
                <SkeletonLoader type="list" count={3} />
              ) : filteredTenants.length > 0 ? (
                <>
                <div style={{ overflowX: 'auto' }}>
                  <table className="settings-table">
                    <thead>
                      <tr>
                        <th>Nome</th>
                        <th>Modelos</th>
                        <th>Codigos Tax Compliance</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedTenants.map((tenant) => (
                        <tr key={tenant.id}>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: '500', color: '#1f2937' }}>{tenant.name}</div>
                            {tenant.cnpj && <div style={{ fontSize: '12px', color: '#6b7280' }}>{tenant.cnpj}</div>}
                            {Array.isArray(tenant.taxComplianceCompanies) && tenant.taxComplianceCompanies.length > 0 && (
                              <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '4px' }}>
                                {tenant.taxComplianceCompanies.length} empresa(s) vinculada(s)
                              </div>
                            )}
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
                                {getTenantModels(tenant).includes('55') && (
                                  <span style={{ display: 'inline-block', padding: '4px 8px', backgroundColor: '#dbeafe', color: '#0c4a6e', borderRadius: '4px', fontSize: '12px', fontWeight: '500' }}>
                                    NFe 55
                                  </span>
                                )}
                                {getTenantModels(tenant).includes('57') && (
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
                                <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', marginBottom: '2px' }}>
                                  Fallback por cliente (legado)
                                </div>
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
                                <div style={{ marginTop: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '8px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155' }}>Empresas (1:N) por CNPJ</div>
                                    <button
                                      type="button"
                                      onClick={() => setEditingTaxCompanies((prev) => [...prev, buildEmptyCompany()])}
                                      style={{
                                        padding: '4px 8px',
                                        background: '#e0f2fe',
                                        color: '#0369a1',
                                        border: '1px solid #bae6fd',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                      }}
                                    >
                                      + Empresa
                                    </button>
                                  </div>

                                  {editingTaxCompanies.length === 0 ? (
                                    <div style={{ fontSize: '11px', color: '#6b7280' }}>
                                      Nenhuma empresa cadastrada. Use + Empresa para mapear por CNPJ.
                                    </div>
                                  ) : (
                                    <div style={{ display: 'grid', gap: '8px' }}>
                                      {editingTaxCompanies.map((company, index) => (
                                        <div key={`${tenant.id}-company-${index}`} style={{ border: '1px solid #e2e8f0', borderRadius: '6px', padding: '8px' }}>
                                          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px', marginBottom: '6px' }}>
                                            <input
                                              type="text"
                                              placeholder="CNPJ da empresa"
                                              value={company.cnpj}
                                              onChange={(e) =>
                                                setEditingTaxCompanies((prev) =>
                                                  prev.map((item, itemIndex) =>
                                                    itemIndex === index
                                                      ? { ...item, cnpj: e.target.value }
                                                      : item
                                                  )
                                                )
                                              }
                                              style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setEditingTaxCompanies((prev) => prev.filter((_, itemIndex) => itemIndex !== index))
                                              }
                                              style={{
                                                padding: '6px 8px',
                                                background: '#fef2f2',
                                                color: '#b91c1c',
                                                border: '1px solid #fecaca',
                                                borderRadius: '4px',
                                                cursor: 'pointer',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                              }}
                                            >
                                              Remover
                                            </button>
                                          </div>

                                          <div style={{ fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>SBX</div>
                                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '6px' }}>
                                            <input
                                              type="text"
                                              placeholder="Codigo Empresa"
                                              value={company.sandbox.codigoEmpresa}
                                              onChange={(e) =>
                                                setEditingTaxCompanies((prev) =>
                                                  prev.map((item, itemIndex) =>
                                                    itemIndex === index
                                                      ? {
                                                          ...item,
                                                          sandbox: {
                                                            ...item.sandbox,
                                                            codigoEmpresa: e.target.value,
                                                          },
                                                        }
                                                      : item
                                                  )
                                                )
                                              }
                                              style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                            <input
                                              type="text"
                                              placeholder="Codigo Contribuinte"
                                              value={company.sandbox.codigoContribuinte}
                                              onChange={(e) =>
                                                setEditingTaxCompanies((prev) =>
                                                  prev.map((item, itemIndex) =>
                                                    itemIndex === index
                                                      ? {
                                                          ...item,
                                                          sandbox: {
                                                            ...item.sandbox,
                                                            codigoContribuinte: e.target.value,
                                                          },
                                                        }
                                                      : item
                                                  )
                                                )
                                              }
                                              style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                          </div>
                                          <input
                                            type="text"
                                            placeholder="Lista fallback de contribuintes (separados por virgula)"
                                            value={company.sandbox.codigoContribuintes}
                                            onChange={(e) =>
                                              setEditingTaxCompanies((prev) =>
                                                prev.map((item, itemIndex) =>
                                                  itemIndex === index
                                                    ? {
                                                        ...item,
                                                        sandbox: {
                                                          ...item.sandbox,
                                                          codigoContribuintes: e.target.value,
                                                        },
                                                      }
                                                    : item
                                                )
                                              )
                                            }
                                            style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px', marginBottom: '6px' }}
                                          />
                                          <div style={{ marginTop: '6px', border: '1px solid #e2e8f0', borderRadius: '6px', overflow: 'hidden' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                                              <thead>
                                                <tr style={{ background: '#f8fafc' }}>
                                                  <th style={{ textAlign: 'left', padding: '6px', borderBottom: '1px solid #e2e8f0' }}>CNPJ</th>
                                                  <th style={{ textAlign: 'left', padding: '6px', borderBottom: '1px solid #e2e8f0' }}>Codigo Contribuinte</th>
                                                  <th style={{ width: '80px', padding: '6px', borderBottom: '1px solid #e2e8f0' }}>Acao</th>
                                                </tr>
                                              </thead>
                                              <tbody>
                                                {parseContribuintePorCnpjRows(company.sandbox.contribuintePorCnpj).map((row, rowIndex) => (
                                                  <tr key={`${tenant.id}-company-${index}-sbx-row-${rowIndex}`}>
                                                    <td style={{ padding: '6px', borderBottom: '1px solid #f1f5f9' }}>
                                                      <input
                                                        type="text"
                                                        placeholder="Somente numeros"
                                                        value={row.cnpj}
                                                        onChange={(e) =>
                                                          setEditingTaxCompanies((prev) =>
                                                            prev.map((item, itemIndex) => {
                                                              if (itemIndex !== index) return item;

                                                              const rows = parseContribuintePorCnpjRows(item.sandbox.contribuintePorCnpj);
                                                              rows[rowIndex] = {
                                                                ...rows[rowIndex],
                                                                cnpj: e.target.value,
                                                              };

                                                              return {
                                                                ...item,
                                                                sandbox: {
                                                                  ...item.sandbox,
                                                                  contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                                },
                                                              };
                                                            })
                                                          )
                                                        }
                                                        style={{ width: '100%', padding: '5px 6px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '11px' }}
                                                      />
                                                    </td>
                                                    <td style={{ padding: '6px', borderBottom: '1px solid #f1f5f9' }}>
                                                      <input
                                                        type="text"
                                                        placeholder="Ex: 002"
                                                        value={row.codigo}
                                                        onChange={(e) =>
                                                          setEditingTaxCompanies((prev) =>
                                                            prev.map((item, itemIndex) => {
                                                              if (itemIndex !== index) return item;

                                                              const rows = parseContribuintePorCnpjRows(item.sandbox.contribuintePorCnpj);
                                                              rows[rowIndex] = {
                                                                ...rows[rowIndex],
                                                                codigo: e.target.value,
                                                              };

                                                              return {
                                                                ...item,
                                                                sandbox: {
                                                                  ...item.sandbox,
                                                                  contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                                },
                                                              };
                                                            })
                                                          )
                                                        }
                                                        style={{ width: '100%', padding: '5px 6px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '11px' }}
                                                      />
                                                    </td>
                                                    <td style={{ padding: '6px', textAlign: 'center', borderBottom: '1px solid #f1f5f9' }}>
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          setEditingTaxCompanies((prev) =>
                                                            prev.map((item, itemIndex) => {
                                                              if (itemIndex !== index) return item;

                                                              const rows = parseContribuintePorCnpjRows(item.sandbox.contribuintePorCnpj).filter(
                                                                (_, idx) => idx !== rowIndex
                                                              );

                                                              return {
                                                                ...item,
                                                                sandbox: {
                                                                  ...item.sandbox,
                                                                  contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                                },
                                                              };
                                                            })
                                                          )
                                                        }
                                                        style={{
                                                          padding: '4px 6px',
                                                          background: '#fef2f2',
                                                          color: '#b91c1c',
                                                          border: '1px solid #fecaca',
                                                          borderRadius: '4px',
                                                          cursor: 'pointer',
                                                          fontSize: '10px',
                                                          fontWeight: 600,
                                                        }}
                                                      >
                                                        Remover
                                                      </button>
                                                    </td>
                                                  </tr>
                                                ))}
                                              </tbody>
                                            </table>
                                            <div style={{ padding: '6px', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingTaxCompanies((prev) =>
                                                    prev.map((item, itemIndex) => {
                                                      if (itemIndex !== index) return item;

                                                      const rows = parseContribuintePorCnpjRows(item.sandbox.contribuintePorCnpj);
                                                      rows.push({ cnpj: '', codigo: '' });

                                                      return {
                                                        ...item,
                                                        sandbox: {
                                                          ...item.sandbox,
                                                          contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                        },
                                                      };
                                                    })
                                                  )
                                                }
                                                style={{
                                                  padding: '4px 8px',
                                                  background: '#e0f2fe',
                                                  color: '#0369a1',
                                                  border: '1px solid #bae6fd',
                                                  borderRadius: '4px',
                                                  cursor: 'pointer',
                                                  fontSize: '11px',
                                                  fontWeight: 600,
                                                }}
                                              >
                                                + Linha CNPJ
                                              </button>
                                            </div>
                                          </div>
                                          <div style={{ fontSize: '10px', color: '#64748b', marginBottom: '6px' }}>
                                            Recomendado para multi-CNPJ: informe o código por CNPJ (como na planilha). A lista fallback só é usada se o mapa não estiver preenchido.
                                          </div>

                                          <div style={{ fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>PRD</div>
                                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                            <input
                                              type="text"
                                              placeholder="Codigo Empresa"
                                              value={company.production.codigoEmpresa}
                                              onChange={(e) =>
                                                setEditingTaxCompanies((prev) =>
                                                  prev.map((item, itemIndex) =>
                                                    itemIndex === index
                                                      ? {
                                                          ...item,
                                                          production: {
                                                            ...item.production,
                                                            codigoEmpresa: e.target.value,
                                                          },
                                                        }
                                                      : item
                                                  )
                                                )
                                              }
                                              style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                            <input
                                              type="text"
                                              placeholder="Codigo Contribuinte"
                                              value={company.production.codigoContribuinte}
                                              onChange={(e) =>
                                                setEditingTaxCompanies((prev) =>
                                                  prev.map((item, itemIndex) =>
                                                    itemIndex === index
                                                      ? {
                                                          ...item,
                                                          production: {
                                                            ...item.production,
                                                            codigoContribuinte: e.target.value,
                                                          },
                                                        }
                                                      : item
                                                  )
                                                )
                                              }
                                              style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px' }}
                                            />
                                          </div>
                                          <input
                                            type="text"
                                            placeholder="Lista fallback de contribuintes (separados por virgula)"
                                            value={company.production.codigoContribuintes}
                                            onChange={(e) =>
                                              setEditingTaxCompanies((prev) =>
                                                prev.map((item, itemIndex) =>
                                                  itemIndex === index
                                                    ? {
                                                        ...item,
                                                        production: {
                                                          ...item.production,
                                                          codigoContribuintes: e.target.value,
                                                        },
                                                      }
                                                    : item
                                                )
                                              )
                                            }
                                            style={{ width: '100%', padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '12px', marginTop: '6px' }}
                                          />
                                          <div style={{ marginTop: '6px', border: '1px solid #e2e8f0', borderRadius: '6px', overflow: 'hidden' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                                              <thead>
                                                <tr style={{ background: '#f8fafc' }}>
                                                  <th style={{ textAlign: 'left', padding: '6px', borderBottom: '1px solid #e2e8f0' }}>CNPJ</th>
                                                  <th style={{ textAlign: 'left', padding: '6px', borderBottom: '1px solid #e2e8f0' }}>Codigo Contribuinte</th>
                                                  <th style={{ width: '80px', padding: '6px', borderBottom: '1px solid #e2e8f0' }}>Acao</th>
                                                </tr>
                                              </thead>
                                              <tbody>
                                                {parseContribuintePorCnpjRows(company.production.contribuintePorCnpj).map((row, rowIndex) => (
                                                  <tr key={`${tenant.id}-company-${index}-prd-row-${rowIndex}`}>
                                                    <td style={{ padding: '6px', borderBottom: '1px solid #f1f5f9' }}>
                                                      <input
                                                        type="text"
                                                        placeholder="Somente numeros"
                                                        value={row.cnpj}
                                                        onChange={(e) =>
                                                          setEditingTaxCompanies((prev) =>
                                                            prev.map((item, itemIndex) => {
                                                              if (itemIndex !== index) return item;

                                                              const rows = parseContribuintePorCnpjRows(item.production.contribuintePorCnpj);
                                                              rows[rowIndex] = {
                                                                ...rows[rowIndex],
                                                                cnpj: e.target.value,
                                                              };

                                                              return {
                                                                ...item,
                                                                production: {
                                                                  ...item.production,
                                                                  contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                                },
                                                              };
                                                            })
                                                          )
                                                        }
                                                        style={{ width: '100%', padding: '5px 6px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '11px' }}
                                                      />
                                                    </td>
                                                    <td style={{ padding: '6px', borderBottom: '1px solid #f1f5f9' }}>
                                                      <input
                                                        type="text"
                                                        placeholder="Ex: 003"
                                                        value={row.codigo}
                                                        onChange={(e) =>
                                                          setEditingTaxCompanies((prev) =>
                                                            prev.map((item, itemIndex) => {
                                                              if (itemIndex !== index) return item;

                                                              const rows = parseContribuintePorCnpjRows(item.production.contribuintePorCnpj);
                                                              rows[rowIndex] = {
                                                                ...rows[rowIndex],
                                                                codigo: e.target.value,
                                                              };

                                                              return {
                                                                ...item,
                                                                production: {
                                                                  ...item.production,
                                                                  contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                                },
                                                              };
                                                            })
                                                          )
                                                        }
                                                        style={{ width: '100%', padding: '5px 6px', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '11px' }}
                                                      />
                                                    </td>
                                                    <td style={{ padding: '6px', textAlign: 'center', borderBottom: '1px solid #f1f5f9' }}>
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          setEditingTaxCompanies((prev) =>
                                                            prev.map((item, itemIndex) => {
                                                              if (itemIndex !== index) return item;

                                                              const rows = parseContribuintePorCnpjRows(item.production.contribuintePorCnpj).filter(
                                                                (_, idx) => idx !== rowIndex
                                                              );

                                                              return {
                                                                ...item,
                                                                production: {
                                                                  ...item.production,
                                                                  contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                                },
                                                              };
                                                            })
                                                          )
                                                        }
                                                        style={{
                                                          padding: '4px 6px',
                                                          background: '#fef2f2',
                                                          color: '#b91c1c',
                                                          border: '1px solid #fecaca',
                                                          borderRadius: '4px',
                                                          cursor: 'pointer',
                                                          fontSize: '10px',
                                                          fontWeight: 600,
                                                        }}
                                                      >
                                                        Remover
                                                      </button>
                                                    </td>
                                                  </tr>
                                                ))}
                                              </tbody>
                                            </table>
                                            <div style={{ padding: '6px', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setEditingTaxCompanies((prev) =>
                                                    prev.map((item, itemIndex) => {
                                                      if (itemIndex !== index) return item;

                                                      const rows = parseContribuintePorCnpjRows(item.production.contribuintePorCnpj);
                                                      rows.push({ cnpj: '', codigo: '' });

                                                      return {
                                                        ...item,
                                                        production: {
                                                          ...item.production,
                                                          contribuintePorCnpj: stringifyContribuintePorCnpjRows(rows),
                                                        },
                                                      };
                                                    })
                                                  )
                                                }
                                                style={{
                                                  padding: '4px 8px',
                                                  background: '#e0f2fe',
                                                  color: '#0369a1',
                                                  border: '1px solid #bae6fd',
                                                  borderRadius: '4px',
                                                  cursor: 'pointer',
                                                  fontSize: '11px',
                                                  fontWeight: 600,
                                                }}
                                              >
                                                + Linha CNPJ
                                              </button>
                                            </div>
                                          </div>
                                          <div style={{ fontSize: '10px', color: '#64748b', marginTop: '6px' }}>
                                            Para o modelo 1 codigo empresa + N contribuintes, priorize este mapeamento por CNPJ.
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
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
                                {Array.isArray(tenant.taxComplianceCompanies) && tenant.taxComplianceCompanies.length > 0 && (
                                  <div style={{ marginTop: '2px' }}>
                                    <strong>Empresas:</strong>{' '}
                                    {tenant.taxComplianceCompanies
                                      .slice(0, 3)
                                      .map((company: any) => company.cnpj)
                                      .filter(Boolean)
                                      .join(', ')}
                                    {tenant.taxComplianceCompanies.length > 3 && ` +${tenant.taxComplianceCompanies.length - 3}`}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              {editingTenantId === tenant.id ? (
                                <>
                                  <button
                                    onClick={async () => {
                                      const confirmed = window.confirm(
                                        'Confirmar salvamento das alterações de modelos e códigos fiscais deste cliente?'
                                      );

                                      if (!confirmed) {
                                        return;
                                      }

                                      try {
                                        const normalizedCompanies = editingTaxCompanies
                                          .map((company) => ({
                                            cnpj: normalizeCnpj(company.cnpj),
                                            sandbox: {
                                              codigoEmpresa: String(company.sandbox.codigoEmpresa || '').trim(),
                                              codigoContribuinte: String(company.sandbox.codigoContribuinte || '').trim(),
                                              codigoContribuintes: parseContribuintesList(company.sandbox.codigoContribuintes),
                                              contribuintePorCnpj: parseContribuintePorCnpj(company.sandbox.contribuintePorCnpj),
                                            },
                                            production: {
                                              codigoEmpresa: String(company.production.codigoEmpresa || '').trim(),
                                              codigoContribuinte: String(company.production.codigoContribuinte || '').trim(),
                                              codigoContribuintes: parseContribuintesList(company.production.codigoContribuintes),
                                              contribuintePorCnpj: parseContribuintePorCnpj(company.production.contribuintePorCnpj),
                                            },
                                          }))
                                          .filter((company) => Boolean(company.cnpj));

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
                                          taxComplianceCompanies: normalizedCompanies,
                                          cnpjs: Array.from(
                                            new Set(
                                              [
                                                ...normalizedCompanies.map((company) => company.cnpj),
                                                normalizeCnpj(tenant.cnpj),
                                              ].filter(Boolean)
                                            )
                                          ),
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
                                                  taxComplianceCompanies: normalizedCompanies,
                                                  cnpjs: Array.from(
                                                    new Set(
                                                      [
                                                        ...normalizedCompanies.map((company) => company.cnpj),
                                                        normalizeCnpj(t.cnpj),
                                                      ].filter(Boolean)
                                                    )
                                                  ),
                                                }
                                              : t
                                          )
                                        );
                                        setEditingTenantId(null);
                                        setEditingModels([]);
                                        setEditingTaxCompanies([]);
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
                                      setEditingTaxCompanies([]);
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
                                    startEditingTenant(tenant);
                                  }}
                                  style={{
                                    padding: '6px 12px',
                                    background: '#3F48CC',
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
                <div className="settings-pagination">
                  <span>
                    Página {tenantPage} de {tenantTotalPages} ({filteredTenants.length} cliente(s))
                  </span>
                  <div className="settings-pagination-actions">
                    <button
                      type="button"
                      onClick={() => setTenantPage((prev) => Math.max(1, prev - 1))}
                      disabled={tenantPage === 1}
                    >
                      Anterior
                    </button>
                    <button
                      type="button"
                      onClick={() => setTenantPage((prev) => Math.min(tenantTotalPages, prev + 1))}
                      disabled={tenantPage === tenantTotalPages}
                    >
                      Próxima
                    </button>
                  </div>
                </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                  Nenhum cliente encontrado para os filtros atuais.
                </div>
              )}
            </div>
            </>
            )}
          </div>
        )}

        {/* TAB 3: USUÁRIOS */}
        {activeTab === 'users' && userProfile?.role === 'admin' && (
          <div>
            <h2 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>
              👥 Usuários
            </h2>

            <div className="settings-filters-row">
              <input
                className="settings-filter-input"
                type="text"
                placeholder="Buscar por nome, email ou ID"
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUserPage(1);
                }}
              />
              <select
                className="settings-filter-select"
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value as 'all' | 'admin' | 'user');
                  setUserPage(1);
                }}
              >
                <option value="all">Todos os perfis</option>
                <option value="admin">Somente admin</option>
                <option value="user">Somente user</option>
              </select>
            </div>

            {isLoadingUsers ? (
              <SkeletonLoader type="list" count={3} />
            ) : filteredUsers.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="settings-table">
                  <thead>
                    <tr>
                      <th>Nome</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Tenants</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedUsers.map((user) => (
                      <tr key={user.id}>
                        <td>{user.name || '—'}</td>
                        <td>{user.email || '—'}</td>
                        <td>
                          <span className={`settings-role-badge ${(user.role || 'user') === 'admin' ? 'admin' : 'user'}`}>
                            {user.role || 'user'}
                          </span>
                        </td>
                        <td>{getUserTenantCount(user)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="settings-pagination">
                  <span>
                    Página {userPage} de {userTotalPages} ({filteredUsers.length} usuário(s))
                  </span>
                  <div className="settings-pagination-actions">
                    <button
                      type="button"
                      onClick={() => setUserPage((prev) => Math.max(1, prev - 1))}
                      disabled={userPage === 1}
                    >
                      Anterior
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserPage((prev) => Math.min(userTotalPages, prev + 1))}
                      disabled={userPage === userTotalPages}
                    >
                      Próxima
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                Nenhum usuário encontrado para os filtros atuais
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
                            e.currentTarget.style.borderColor = '#3F48CC';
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
                      background: isLinkingUser ? '#ccc' : '#3F48CC',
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
        {activeTab === 'fiscal-rules' && userProfile?.role === 'admin' && (
          <FiscalRulesSettings tenantId={selectedClientId || ''} />
        )}

        {activeTab === 'tax-codes' && userProfile?.role === 'admin' && (
          <TaxCodeSettings tenantId={selectedClientId || ''} />
        )}

        {activeTab === 'retention' && userProfile?.role === 'admin' && (
          <RetentionSettings tenantId={selectedClientId || ''} />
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
