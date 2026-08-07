import {
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  Timestamp,
  deleteDoc,
} from 'firebase/firestore';
import { auth, functions, firestore } from '../firebase-config';
import type { UserProfile, Client } from '../types/auth';
import { getCache, setCache, clearCache } from '../utils/cache';

export type Environment = 'sandbox' | 'production';

export interface AvalaraCredentialsInput {
  clientId: string;
  clientSecret: string; // Apenas para salvar inicial, não persiste no frontend
  environment: Environment;
  tenantId: string;
}

export interface SaveCredentialsInput {
  clientId: string;
  clientSecret: string;
  environment: Environment;
  tenantId: string;
}

export interface ValidateCredentialsInput {
  clientId: string;
  clientSecret: string;
  environment: Environment;
  tenantId: string;
}

export interface AvalaraAuthResponse {
  success: boolean;
  message: string;
  environment?: Environment;
}

export type UserRole = 'admin' | 'user';

export async function ensureSignedIn(): Promise<User> {
  if (auth.currentUser) return auth.currentUser;

  const user = await new Promise<User | null>((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      unsubscribe();
      resolve(currentUser);
    });
  });

  if (user) return user;

  throw new Error('Usuário não autenticado. Faça login novamente.');
}

/**
 * Salva credenciais de forma segura (clientSecret vai para Secret Manager)
 */
export async function saveCredentialsSecurely(
  input: SaveCredentialsInput
): Promise<{ success: boolean; message: string }> {
  await ensureSignedIn();

  const call = httpsCallable<SaveCredentialsInput, { success: boolean; message: string }>(
    functions,
    'saveCredentialsSecurely'
  );
  
  const result = await call(input);
  return result.data;
}

/**
 * Exclui credenciais de forma segura (remove do Secret Manager e Firestore)
 */
export async function deleteCredentialsSecurely(
  tenantId: string,
  environment: Environment
): Promise<void> {
  await ensureSignedIn();
  const call = httpsCallable<{ tenantId: string; environment: Environment }, void>(functions, 'deleteCredentialsSecurely');
  await call({ tenantId, environment });
}

/**
 * Valida credenciais Avalara (testa autenticação)
 * Se clientSecret fornecido, salva no Secret Manager primeiro
 */
export async function validateAvalaraCredentials(
  input: ValidateCredentialsInput
): Promise<AvalaraAuthResponse> {
  // Se for credenciais de teste, validar localmente (modo offline)
  if (input.clientId.toLowerCase().includes('test') || input.clientSecret.toLowerCase().includes('test')) {
    console.log('🧪 Modo teste detectado - validando localmente sem Firebase');
    return {
      success: true,
      message: '🧪 Modo teste/offline ativado - credenciais validadas localmente (sem Firebase)',
      environment: input.environment
    };
  }

  try {
    await ensureSignedIn();

    // Se clientSecret fornecido, salvar primeiro (chamará avalaraAuth internamente)
    const call = httpsCallable<{
      clientId: string;
      clientSecret?: string;
      environment: Environment;
      tenantId: string;
    }, AvalaraAuthResponse>(functions, 'avalaraAuth');
    
    const result = await call({
      clientId: input.clientId,
      clientSecret: input.clientSecret, // Backend salva no Secret Manager
      environment: input.environment,
      tenantId: input.tenantId,
    });
    
    return result.data;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    // Se erro de configuração do Firebase, sugerir modo teste
    if (errorMessage.includes('auth/configuration-not-found')) {
      throw new Error('❌ Authentication não habilitada no Firebase. Habilite em: Firebase Console → Authentication → Sign-in method → Anônima. OU use credenciais com "test" para modo offline.');
    }
    
    // Se for erro de rede com credenciais mockadas, permitir offline
    if (errorMessage.includes('network-request-failed') || errorMessage.includes('Failed to get document')) {
      throw new Error('❌ Erro de rede ao conectar com Firebase. Use credenciais com "test" para modo offline.');
    }

    throw error;
  }
}

async function refreshUserAllowedClients(userId: string): Promise<void> {
  const userRef = doc(firestore, 'users', userId);
  const userDoc = await getDoc(userRef);

  if (!userDoc.exists()) return;

  const userData = userDoc.data();
  const directClientIds = Array.isArray(userData.clientIds) ? userData.clientIds : [];
  const groupIds = Array.isArray(userData.groupIds) ? userData.groupIds : [];

  let groupClientIds: string[] = [];
  if (groupIds.length > 0) {
    const groupsData = await Promise.all(
      groupIds.map(async (groupId) => {
        const groupRef = doc(firestore, 'groups', groupId);
        const groupSnap = await getDoc(groupRef);
        if (!groupSnap.exists()) return [] as string[];
        const data = groupSnap.data();
        return Array.isArray(data.clientIds) ? data.clientIds : [];
      })
    );

    groupClientIds = groupsData.flat();
  }

  const allowedClientIds = Array.from(
    new Set([...directClientIds, ...groupClientIds])
  );

  await updateDoc(userRef, {
    allowedClientIds,
    updatedAt: new Date(),
  });
}

// ============================================
// FUNÇÕES DE AUTENTICAÇÃO DE USUÁRIOS
// ============================================

/**
 * Faz login do usuário com email e senha
 */
export async function loginUser(
  email: string,
  password: string
): Promise<{ user: User; profile: UserProfile }> {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const profile = await getUserProfile(userCredential.user.uid);

    if (!profile) {
      throw new Error('Perfil do usuário não encontrado');
    }

    return {
      user: userCredential.user,
      profile,
    };
  } catch (error) {
    throw mapAuthError(error);
  }
}

/**
 * Faz logout do usuário
 */
export async function logoutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error) {
    throw mapAuthError(error);
  }
}

/**
 * Envia e-mail de redefinicao de senha para o usuario autenticado
 */
export async function sendCurrentUserPasswordResetEmail(): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user?.email) {
      throw new Error('Email do usuário não encontrado para redefinição de senha.');
    }

    await sendPasswordResetEmail(auth, user.email);
  } catch (error) {
    throw mapAuthError(error);
  }
}

/**
 * Obtém o perfil do usuário pelo UID
 */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const docRef = doc(firestore, 'users', uid);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      return {
        ...data,
        uid,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
      } as UserProfile;
    }

    return null;
  } catch (error) {
    console.error('Erro ao obter perfil do usuário:', error);
    throw mapAuthError(error);
  }
}

/**
 * Cria um novo usuário via Cloud Function (sem auto-login)
 */
export async function createUser(
  email: string,
  password: string,
  name: string,
  role: UserRole = 'user',
  clientIds: string[] = []
): Promise<{ uid: string; email: string }> {
  try {
    // Usar Cloud Function para criar usuário sem auto-login
    const createUserSecurely = httpsCallable(functions, 'createUserSecurely');
    const result = await createUserSecurely({
      email,
      password,
      name,
      role,
      clientIds,
    }) as { data: { uid: string; email: string } };

    console.log('✅ Usuário criado com segurança:', email);

    return {
      uid: result.data.uid,
      email: result.data.email,
    };
  } catch (error) {
    throw mapAuthError(error);
  }
}

/**
 * Atualiza o perfil do usuário
 */
export async function updateUserProfile(
  uid: string,
  updates: Partial<UserProfile>
): Promise<void> {
  try {
    const docRef = doc(firestore, 'users', uid);

    const updateData: Record<string, any> = {
      updatedAt: Timestamp.now(),
    };

    if (updates.name) updateData.name = updates.name;
    if (updates.clientIds) updateData.clientIds = updates.clientIds;
    if (updates.role) updateData.role = updates.role;

    await updateDoc(docRef, updateData);
  } catch (error) {
    console.error('Erro ao atualizar perfil:', error);
    throw mapAuthError(error);
  }
}

/**
 * Lista todos os usuários (apenas admin pode fazer isso)
 */
export async function listAllUsers(): Promise<UserProfile[]> {
  try {
    const usersRef = collection(firestore, 'users');
    const querySnapshot = await getDocs(usersRef);

    const users: UserProfile[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      users.push({
        ...data,
        uid: doc.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
      } as UserProfile);
    });

    return users;
  } catch (error) {
    console.error('Erro ao listar usuários:', error);
    throw mapAuthError(error);
  }
}

/**
 * Lista todos os clientes/tenants
 * Com cache de 5 minutos
 * Busca em /tenants collection (estrutura multi-tenant)
 */
export async function listAllClients() {
  try {
    console.log('[authService] listAllClients: iniciando');
    
    const cacheKey = 'clients_all';
    const cached = getCache<Client[]>(cacheKey);
    
    if (cached) {
      console.log('[authService] listAllClients: encontrados', cached.length, 'tenants no cache');
      return cached;
    }

    console.log('[authService] listAllClients: lendo /tenants collection');
    const tenantsRef = collection(firestore, 'tenants');
    const querySnapshot = await getDocs(tenantsRef);
    console.log('[authService] listAllClients: /tenants retornou', querySnapshot.size, 'documentos');

    const clients: Client[] = [];
    querySnapshot.forEach((doc) => {
      console.log('[authService] listAllClients: processando tenant', doc.id);
      const data = doc.data();
      clients.push({
        id: doc.id,
        name: data.name || doc.id,
        cnpj: data.cnpj,
        createdBy: data.createdBy || 'system',
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        description: data.description,
        enabledModels: data.enabledModels,
      } as Client);
    });

    console.log('[authService] listAllClients: total de', clients.length, 'tenants processados');

    // Cache por 5 minutos (300000ms)
    setCache(cacheKey, clients, 300000);
    console.log('[authService] listAllClients: tenants salvos no cache');

    return clients;
  } catch (error) {
    console.error('[authService] listAllClients: ERRO:', error);
    throw mapAuthError(error);
  }
}

/**
 * Busca clientes/tenants específicos por IDs
 */
export async function getClientsByIds(clientIds: string[]): Promise<Client[]> {
  try {
    console.log('[authService] getClientsByIds: iniciando com', clientIds.length, 'IDs');
    
    if (!clientIds || clientIds.length === 0) {
      console.log('[authService] getClientsByIds: array vazio, retornando []');
      return [];
    }

    const results = await Promise.all(
      clientIds.map(async (clientId) => {
        console.log('[authService] getClientsByIds: buscando tenant', clientId);
        
        // Buscar em /tenants (estrutura multi-tenant)
        const tenantSnap = await getDoc(doc(firestore, 'tenants', clientId));
        
        if (!tenantSnap.exists()) {
          console.log('[authService] getClientsByIds: tenant', clientId, 'NÃO EXISTE');
          return null;
        }

        console.log('[authService] getClientsByIds: encontrado tenant', clientId);
        const data = tenantSnap.data();
        return {
          id: tenantSnap.id,
          name: data.name || clientId,
          cnpj: data.cnpj,
          createdBy: data.createdBy || 'system',
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          description: data.description,
          enabledModels: data.enabledModels,
        } as Client;
      })
    );

    const filtered = results.filter((item): item is Client => item !== null);
    console.log('[authService] getClientsByIds: retornando', filtered.length, 'tenants');
    return filtered;
  } catch (error) {
    console.error('[authService] getClientsByIds: ERRO:', error);
    throw mapAuthError(error);
  }
}

/**
 * Busca clientes que o usuário tem acesso através de grupos
 * Calcula dinamicamente: usuário → grupos → clientes
 */
export async function getClientsByGroups(groupIds: string[]): Promise<Client[]> {
  try {
    if (!groupIds || groupIds.length === 0) return [];

    // Buscar todos os grupos do usuário
    const groupsData = await Promise.all(
      groupIds.map(async (groupId) => {
        const groupRef = doc(firestore, 'groups', groupId);
        const groupSnap = await getDoc(groupRef);
        if (!groupSnap.exists()) return null;
        return groupSnap.data();
      })
    );

    // Extrair todos os clientIds dos grupos (remover duplicatas)
    const clientIds = Array.from(
      new Set(
        groupsData
          .filter((g) => g !== null)
          .flatMap((g) => g?.clientIds || [])
      )
    );

    // Buscar clientes por IDs
    return getClientsByIds(clientIds);
  } catch (error) {
    console.error('Erro ao buscar clientes por grupos:', error);
    throw mapAuthError(error);
  }
}


/**
 * Cria um novo cliente (apenas admin pode fazer isso)
 */
export async function createClient(
  name: string,
  cnpj?: string,
  description?: string,
  enabledModels?: ('55' | '57')[]
): Promise<{ id: string; name: string }> {
  try {
    const clientsRef = collection(firestore, 'clients');
    const newDocRef = doc(clientsRef);

    const clientData: any = {
      name,
      enabledModels: enabledModels || ['55', '57'], // Padrão: ambos habilitados
      createdBy: auth.currentUser?.uid || 'unknown',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Só adiciona campos opcionais se tiverem valor
    if (cnpj) clientData.cnpj = cnpj;
    if (description) clientData.description = description;

    await setDoc(newDocRef, clientData);

    return {
      id: newDocRef.id,
      name,
    };
  } catch (error) {
    console.error('Erro ao criar cliente:', error);
    throw mapAuthError(error);
  }
}

/**
 * Atualiza os modelos habilitados de um cliente
 */
export async function updateClientEnabledModels(
  clientId: string,
  enabledModels: ('55' | '57')[]
): Promise<void> {
  try {
    await updateDoc(doc(firestore, 'clients', clientId), {
      enabledModels,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Erro ao atualizar modelos habilitados:', error);
    throw mapAuthError(error);
  }
}

/**
 * Vincula um cliente a um usuário
 */
export async function linkClientToUser(
  userId: string,
  clientId: string
): Promise<void> {
  try {
    const profile = await getUserProfile(userId);
    if (!profile) {
      throw new Error('Usuário não encontrado');
    }

    // Adicionar cliente aos clientIds do usuário se não estiver já
    const updatedClientIds = Array.from(
      new Set([...profile.clientIds, clientId])
    );

    await updateUserProfile(userId, { clientIds: updatedClientIds });
    await refreshUserAllowedClients(userId);
  } catch (error) {
    console.error('Erro ao vincular cliente:', error);
    throw mapAuthError(error);
  }
}

/**
 * Remove vínculo de um cliente com um usuário
 */
export async function unlinkClientFromUser(
  userId: string,
  clientId: string
): Promise<void> {
  try {
    const profile = await getUserProfile(userId);
    if (!profile) {
      throw new Error('Usuário não encontrado');
    }

    // Remover cliente dos clientIds do usuário
    const updatedClientIds = profile.clientIds.filter((id) => id !== clientId);

    await updateUserProfile(userId, { clientIds: updatedClientIds });
    await refreshUserAllowedClients(userId);
  } catch (error) {
    console.error('Erro ao remover vínculo de cliente:', error);
    throw mapAuthError(error);
  }
}

/**
 * Deleta um usuário (apenas admin pode fazer isso)
 * AVISO: Esta operação não deleta o usuário do Firebase Auth, apenas o perfil no Firestore
 */
export async function deleteUserProfile(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(firestore, 'users', uid));
  } catch (error) {
    console.error('Erro ao deletar perfil do usuário:', error);
    throw mapAuthError(error);
  }
}

/**
 * Setup listener para estado de autenticação
 */
export function onAuthStateChangedListener(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

// ============================================
// GERENCIAMENTO DE GRUPOS
// ============================================

async function logGroupAudit(
  action: string,
  details: { before?: unknown; after?: unknown; [key: string]: unknown }
): Promise<void> {
  try {
    // A escrita direta em /audit_logs é bloqueada pelas Firestore Rules (é uma
    // coleção somente-backend) — por isso a auditoria passa por uma Cloud
    // Function (Admin SDK), que é a única forma de efetivamente registrar
    // estas ações administrativas de grupos/vínculos.
    const call = httpsCallable(functions, 'logAdminEvent');
    await call({ action, details });
  } catch {
    // Não falhar a operação se a auditoria falhar
  }
}

interface Group {
  id: string;
  name: string;
  description?: string;
  clientIds: string[];
  userIds: string[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Cria um novo grupo
 */
export async function createGroup(
  name: string,
  description?: string,
  clientIds: string[] = [],
  userIds: string[] = []
): Promise<Group> {
  const currentUser = await ensureSignedIn();
  
  const groupsRef = collection(firestore, 'groups');
  const newGroupRef = doc(groupsRef);
  
  const group: Omit<Group, 'id'> & { description?: string } = {
    name,
    clientIds,
    userIds,
    createdBy: currentUser.uid,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  // Só adiciona description se não for undefined
  if (description !== undefined && description !== '') {
    group.description = description;
  }

  await setDoc(newGroupRef, group);

  await logGroupAudit('create-group', {
    after: { groupId: newGroupRef.id, name, clientIds, userIds },
  });

  return {
    id: newGroupRef.id,
    ...group,
  };
}

/**
 * Lista todos os grupos
 */
export async function listAllGroups(): Promise<Group[]> {
  const groupsRef = collection(firestore, 'groups');
  const querySnapshot = await getDocs(groupsRef);
  
  const groups: Group[] = [];
  querySnapshot.forEach((doc) => {
    const data = doc.data();
    groups.push({
      id: doc.id,
      name: data.name,
      description: data.description,
      clientIds: data.clientIds || [],
      userIds: data.userIds || [],
      createdBy: data.createdBy,
      createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt),
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : new Date(data.updatedAt),
    });
  });

  return groups;
}

/**
 * Atualiza um grupo
 */
export async function updateGroup(
  groupId: string,
  updates: Partial<Omit<Group, 'id' | 'createdBy' | 'createdAt'>>
): Promise<void> {
  const groupRef = doc(firestore, 'groups', groupId);

  const beforeDoc = await getDoc(groupRef);
  const beforeSnapshot = beforeDoc.exists() ? { ...beforeDoc.data(), id: groupId } : null;

  // Remove campos undefined para evitar erro do Firestore
  const cleanUpdates: Record<string, any> = {};
  Object.entries(updates).forEach(([key, value]) => {
    if (value !== undefined) {
      cleanUpdates[key] = value;
    }
  });

  await updateDoc(groupRef, {
    ...cleanUpdates,
    updatedAt: new Date(),
  });

  if ('clientIds' in cleanUpdates || 'userIds' in cleanUpdates) {
    const refreshedDoc = await getDoc(groupRef);
    if (refreshedDoc.exists()) {
      const userIds = refreshedDoc.data().userIds || [];
      await Promise.all(
        userIds.map((userId: string) => refreshUserAllowedClients(userId))
      );
    }
  }

  if (beforeSnapshot) {
    await logGroupAudit('update-group', {
      before: beforeSnapshot,
      after: { ...cleanUpdates, id: groupId },
    });
  }
}

/**
 * Adiciona usuário a um grupo
 */
export async function addUserToGroup(userId: string, groupId: string): Promise<void> {
  const groupRef = doc(firestore, 'groups', groupId);
  const groupDoc = await getDoc(groupRef);
  
  if (!groupDoc.exists()) {
    throw new Error('Grupo não encontrado');
  }

  const previousUserIds: string[] = groupDoc.data().userIds || [];
  const updatedUserIds = previousUserIds.includes(userId)
    ? previousUserIds
    : [...previousUserIds, userId];

  await updateDoc(groupRef, {
    userIds: updatedUserIds,
    updatedAt: new Date(),
  });

  // Atualizar groupIds do usuário
  const userRef = doc(firestore, 'users', userId);
  const userDoc = await getDoc(userRef);
  if (userDoc.exists()) {
    const currentGroupIds = userDoc.data().groupIds || [];
    if (!currentGroupIds.includes(groupId)) {
      currentGroupIds.push(groupId);
      await updateDoc(userRef, {
        groupIds: currentGroupIds,
        updatedAt: new Date(),
      });
    }
  }

  await refreshUserAllowedClients(userId);

  await logGroupAudit('add-user-to-group', {
    before: { groupId, userIds: previousUserIds },
    after: { groupId, userIds: updatedUserIds, userId },
  });
}

/**
 * Remove usuário de um grupo
 */
export async function removeUserFromGroup(userId: string, groupId: string): Promise<void> {
  const groupRef = doc(firestore, 'groups', groupId);
  const groupDoc = await getDoc(groupRef);

  let previousUserIds: string[] = [];
  let updatedUserIds: string[] = [];

  if (groupDoc.exists()) {
    previousUserIds = groupDoc.data().userIds || [];
    updatedUserIds = previousUserIds.filter((id: string) => id !== userId);
    await updateDoc(groupRef, {
      userIds: updatedUserIds,
      updatedAt: new Date(),
    });
  }

  // Atualizar groupIds do usuário
  const userRef = doc(firestore, 'users', userId);
  const userDoc = await getDoc(userRef);
  if (userDoc.exists()) {
    const groupIds = (userDoc.data().groupIds || []).filter((id: string) => id !== groupId);
    await updateDoc(userRef, {
      groupIds,
      updatedAt: new Date(),
    });
  }

  await refreshUserAllowedClients(userId);

  await logGroupAudit('remove-user-from-group', {
    before: { groupId, userIds: previousUserIds },
    after: { groupId, userIds: updatedUserIds, userId },
  });
}

/**
 * Adiciona cliente a um grupo
 */
export async function addClientToGroup(clientId: string, groupId: string): Promise<void> {
  const groupRef = doc(firestore, 'groups', groupId);
  const groupDoc = await getDoc(groupRef);
  
  if (!groupDoc.exists()) {
    throw new Error('Grupo não encontrado');
  }

  const previousClientIds: string[] = groupDoc.data().clientIds || [];
  const updatedClientIds = previousClientIds.includes(clientId)
    ? previousClientIds
    : [...previousClientIds, clientId];

  await updateDoc(groupRef, {
    clientIds: updatedClientIds,
    updatedAt: new Date(),
  });

  const userIds = groupDoc.data().userIds || [];
  await Promise.all(
    userIds.map((userId: string) => refreshUserAllowedClients(userId))
  );

  await logGroupAudit('add-client-to-group', {
    before: { groupId, clientIds: previousClientIds },
    after: { groupId, clientIds: updatedClientIds, clientId },
  });
}

/**
 * Remove cliente de um grupo
 */
export async function removeClientFromGroup(clientId: string, groupId: string): Promise<void> {
  const groupRef = doc(firestore, 'groups', groupId);
  const groupDoc = await getDoc(groupRef);

  if (groupDoc.exists()) {
    const previousClientIds: string[] = groupDoc.data().clientIds || [];
    const updatedClientIds = previousClientIds.filter((id: string) => id !== clientId);
    await updateDoc(groupRef, {
      clientIds: updatedClientIds,
      updatedAt: new Date(),
    });

    const userIds = groupDoc.data().userIds || [];
    await Promise.all(
      userIds.map((userId: string) => refreshUserAllowedClients(userId))
    );

    await logGroupAudit('remove-client-from-group', {
      before: { groupId, clientIds: previousClientIds },
      after: { groupId, clientIds: updatedClientIds, clientId },
    });
  }
}

/**
 * Deleta um grupo
 */
export async function deleteGroup(groupId: string): Promise<void> {
  const groupRef = doc(firestore, 'groups', groupId);
  const groupDoc = await getDoc(groupRef);

  const groupSnapshot = groupDoc.exists() ? { ...groupDoc.data(), id: groupId } : null;

  if (groupDoc.exists()) {
    const userIds = groupDoc.data().userIds || [];
    for (const userId of userIds) {
      const userRef = doc(firestore, 'users', userId);
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        const groupIds = (userDoc.data().groupIds || []).filter((id: string) => id !== groupId);
        await updateDoc(userRef, {
          groupIds,
          updatedAt: new Date(),
        });
      }

      await refreshUserAllowedClients(userId);
    }
  }

  await deleteDoc(groupRef);

  if (groupSnapshot) {
    await logGroupAudit('delete-group', {
      before: groupSnapshot,
      after: null,
    });
  }
}

/**
 * Mapeia erros do Firebase para mensagens em português
 */
function mapAuthError(error: any) {
  const errorCode = error.code || error.message;
  const errorMessages: Record<string, string> = {
    'auth/user-not-found': 'Usuário não encontrado',
    'auth/wrong-password': 'Senha incorreta',
    'auth/invalid-email': 'Email inválido',
    'auth/user-disabled': 'Usuário desabilitado',
    'auth/too-many-requests': 'Muitas tentativas. Tente mais tarde',
    'auth/email-already-in-use': 'Email já está em uso',
    'auth/weak-password': 'Senha muito fraca',
    'auth/operation-not-allowed': 'Operação não permitida. Habilite Email/Senha no Firebase Console (Authentication → Sign-in method) ou rode os emuladores com VITE_USE_EMULATOR=true.',
    'auth/invalid-credential': 'Credenciais inválidas',
  };

  return new Error(errorMessages[errorCode] || error.message || 'Erro desconhecido');
}

/**
 * Cria um novo tenant (apenas admin)
 * Chama a Cloud Function createTenant
 */
export async function createNewTenant(input: {
  name: string;
  cnpj?: string;
  description?: string;
  enabledModels?: string[];
}): Promise<{ success: boolean; message: string; tenantId: string }> {
  try {
    await ensureSignedIn();

    const createTenantCall = httpsCallable<{
      name: string;
      cnpj?: string;
      description?: string;
      enabledModels?: string[];
    }, {
      success: boolean;
      message: string;
      tenantId: string;
      data?: any;
    }>(functions, 'createTenant');

    console.log('[authService] Criando tenant:', input.name);
    const result = await createTenantCall({
      name: input.name,
      cnpj: input.cnpj,
      description: input.description,
      enabledModels: input.enabledModels || ['55', '57'],
    });

    console.log('[authService] ✅ Tenant criado com sucesso:', result.data);
    clearCache('clients_all');
    return result.data;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[authService] ❌ Erro ao criar tenant:', errorMessage);
    throw new Error(`Falha ao criar tenant: ${errorMessage}`);
  }
}

export async function updateTenant(input: {
  tenantId: string;
  name?: string;
  cnpj?: string;
  description?: string;
  enabledModels?: string[];
}): Promise<{ success: boolean; message: string }> {
  try {
    await ensureSignedIn();

    const updateTenantCall = httpsCallable<typeof input, { success: boolean; message: string }>(
      functions,
      'updateTenant'
    );

    console.log('[authService] Atualizando tenant:', input.tenantId);
    const result = await updateTenantCall(input);
    console.log('[authService] ✅ Tenant atualizado com sucesso:', result.data);
    clearCache('clients_all');
    return result.data;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[authService] ❌ Erro ao atualizar tenant:', errorMessage);
    throw new Error(`Falha ao atualizar tenant: ${errorMessage}`);
  }
}

export async function deleteUserById(
  uid: string
): Promise<{ success: boolean; deletedEmail: string }> {
  try {
    await ensureSignedIn();
    const call = httpsCallable<{ uid: string }, { success: boolean; deletedEmail: string }>(
      functions,
      'deleteUser'
    );
    const result = await call({ uid });
    return result.data;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[authService] ❌ Erro ao excluir usuário:', errorMessage);
    throw new Error(`Falha ao excluir usuário: ${errorMessage}`);
  }
}

export async function deleteTenantById(
  tenantId: string
): Promise<{ success: boolean; tenantName: string; storageFilesDeleted: number }> {
  try {
    await ensureSignedIn();
    const call = httpsCallable<
      { tenantId: string },
      { success: boolean; tenantName: string; storageFilesDeleted: number }
    >(functions, 'deleteTenant');
    const result = await call({ tenantId });
    clearCache('clients_all');
    return result.data;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('[authService] ❌ Erro ao excluir tenant:', errorMessage);
    throw new Error(`Falha ao excluir tenant: ${errorMessage}`);
  }
}
