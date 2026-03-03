import { useState, useEffect } from 'react';
import { onAuthStateChangedListener, logoutUser, getUserProfile } from '../services/authService';
import type { UserProfile } from '../types/auth';

export interface AuthState {
  isAuthenticated: boolean;
  userEmail: string | null;
  userProfile: UserProfile | null;
}

export function useAuth() {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    userEmail: null,
    userProfile: null,
  });
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChangedListener((user) => {
      if (!user) {
        setAuthState({
          isAuthenticated: false,
          userEmail: null,
          userProfile: null,
        });
        setIsAuthLoading(false);
        return;
      }

      (async () => {
        try {
          const profile = await getUserProfile(user.uid);
          setAuthState({
            isAuthenticated: true,
            userEmail: user.email,
            userProfile: profile,
          });
        } catch (error) {
          console.warn('Erro ao carregar perfil do usuário:', error);
          setAuthState({
            isAuthenticated: true,
            userEmail: user.email,
            userProfile: null,
          });
        } finally {
          setIsAuthLoading(false);
        }
      })();
    });

    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      await logoutUser();
      setAuthState({
        isAuthenticated: false,
        userEmail: null,
        userProfile: null,
      });
    } catch (error) {
      throw new Error(`Erro ao fazer logout: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  return {
    authState,
    isAuthLoading,
    handleLogout,
    isAdmin: authState.userProfile?.role === 'admin',
  };
}
