import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config';

/**
 * Service para gerenciar usuários (admin only)
 */

/**
 * Vincular usuário aos clientes/tenants
 * @param userId - ID do usuário
 * @param clientIds - Array de IDs de clientes/tenants
 */
export async function linkUserToClients(
  userId: string,
  clientIds: string[]
): Promise<{
  success: boolean;
  message: string;
  userId: string;
  clientIds: string[];
}> {
  const linkUserToClientsCallable = httpsCallable(functions, 'linkUserToClients');

  const response = await linkUserToClientsCallable({
    userId,
    clientIds,
  });

  return response.data as any;
}
