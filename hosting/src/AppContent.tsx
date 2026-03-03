import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { useAuth } from './context';
import { Login } from './components/Login';
import { AppLayout } from './components/AppLayout';
import { SkeletonLoader } from './components/SkeletonLoader';

// Lazy loading das páginas para code splitting
const MainPage = lazy(() => import('./pages/MainPage').then(m => ({ default: m.MainPage })));
const LogsPage = lazy(() => import('./pages/LogsPage').then(m => ({ default: m.LogsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));

/**
 * PrivateRoute: Protege rotas autenticadas
 */
function PrivateRoute({
  children,
  isAuthenticated,
  isLoading,
}: {
  children: React.ReactNode;
  isAuthenticated: boolean;
  isLoading: boolean;
}) {
  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', backgroundColor: '#f5f5f5' }}>
        <div style={{ fontSize: '18px', color: '#666' }}>Carregando...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

/**
 * AppContent: Router + usando estado global do Context
 * Elimina prop drilling - componentes acessam estado via hooks
 */
export function AppContent() {
  const { isAuthenticated, isLoading, setAuthState } = useAuth();
  const navigate = useNavigate();

  return (
    <Routes>
      {/* Login - Página pública */}
      <Route 
        path="/login" 
        element={
          isAuthenticated ? (
            <Navigate to="/" replace />
          ) : (
            <Login onLoginSuccess={(data) => {
              setAuthState({
                isAuthenticated: true,
                isLoading: false,
                userEmail: data.email,
                userProfile: data.profile,
              });
              // Deep link automático para a página principal após login
              navigate('/');
            }} />
          )
        } 
      />

      {/* Main - Página principal */}
      <Route 
        path="/"
        element={
          <PrivateRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <MainPage />
              </Suspense>
            </AppLayout>
          </PrivateRoute>
        }
      />

      {/* Logs - Página de logs com deep link */}
      <Route 
        path="/logs"
        element={
          <PrivateRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <LogsPage />
              </Suspense>
            </AppLayout>
          </PrivateRoute>
        }
      />

      {/* Settings - Página com Configurações + Admin */}
      <Route 
        path="/settings"
        element={
          <PrivateRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <SettingsPage />
              </Suspense>
            </AppLayout>
          </PrivateRoute>
        }
      />

      {/* Catch-all - redireciona para login ou main */}
      <Route path="*" element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />} />
    </Routes>
  );
}
