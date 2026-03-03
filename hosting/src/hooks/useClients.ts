import { useState, useEffect } from 'react';
import { listAllClients, getClientsByGroups, getClientsByIds } from '../services/authService';
import type { UserProfile, Client } from '../types/auth';

export function useClients(authState: { isAuthenticated: boolean; userProfile: UserProfile | null }, isAdmin: boolean) {
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  useEffect(() => {
    if (!authState.isAuthenticated || !authState.userProfile) return;

    const loadClients = async () => {
      try {
        let fetchedClients: Client[] = [];

        if (isAdmin) {
          // Admin vê todos os clientes
          fetchedClients = await listAllClients();
        } else {
          // Usuário comum: busca clientes através de grupos
          const groupIds = authState.userProfile?.groupIds || [];
          const clientIds = authState.userProfile?.clientIds || [];

          if (groupIds.length > 0) {
            fetchedClients = await getClientsByGroups(groupIds);
          } else if (clientIds.length > 0) {
            fetchedClients = await getClientsByIds(clientIds);
          } else {
            fetchedClients = [];
          }
        }

        setClients(fetchedClients);

        if (fetchedClients.length > 0) {
          setSelectedClientId((prev) => {
            if (prev && fetchedClients.some((c) => c.id === prev)) return prev;
            return fetchedClients[0].id;
          });
        } else {
          setSelectedClientId(null);
        }
      } catch (error) {
        console.warn('Não foi possível carregar clientes:', error);
      }
    };

    loadClients();
  }, [authState.isAuthenticated, authState.userProfile, isAdmin]);

  return {
    clients,
    selectedClientId,
    setSelectedClientId,
  };
}
