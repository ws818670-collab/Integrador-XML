/**
 * Tipos de Autenticação e Autorização
 * Arquivo: hosting/src/types/auth.ts
 */

export type UserRole = 'admin' | 'user';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  groupIds: string[]; // IDs dos grupos que o usuário pertence
  clientIds: string[]; // IDs dos clientes que o usuário tem acesso (calculado a partir de groupIds)
  allowedClientIds?: string[]; // IDs efetivos para acesso multi-tenant (clientIds + grupos)
  createdAt: Date;
  updatedAt: Date;
}

export interface Client {
  id: string;
  name: string;
  cnpj?: string;
  cnpjs?: string[];
  createdBy: string; // uid do admin que criou
  createdAt: Date;
  updatedAt: Date;
  description?: string;
  enabledModels?: ('55' | '57')[]; // Modelos habilitados para este cliente (padrão: ambos)
}

export interface Group {
  id: string;
  name: string;
  description?: string;
  clientIds: string[]; // Clientes que pertencem a este grupo
  userIds: string[]; // Usuários que pertencem a este grupo
  createdBy: string; // uid do admin que criou
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  profile: UserProfile | null;
}

export interface LoginError {
  code: string;
  message: string;
}
