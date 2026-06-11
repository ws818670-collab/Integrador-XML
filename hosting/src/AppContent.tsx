import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { useAuth, useUI } from './context';
import { Login } from './components/Login';
import { AppLayout } from './components/AppLayout';
import { SkeletonLoader } from './components/SkeletonLoader';

// Lazy loading das páginas para code splitting
const MainPage = lazy(() => import('./pages/MainPage').then(m => ({ default: m.MainPage })));
const UploadPage = lazy(() => import('./pages/UploadPage').then(m => ({ default: m.UploadPage })));
const LogsPage = lazy(() => import('./pages/LogsPage').then(m => ({ default: m.LogsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then(m => ({ default: m.AdminPage })));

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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', backgroundColor: 'var(--color-background)' }}>
        <div style={{ fontSize: '18px', color: 'var(--color-foreground-muted)' }}>Carregando...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function AdminRoute({
  children,
  isAuthenticated,
  isLoading,
}: {
  children: React.ReactNode;
  isAuthenticated: boolean;
  isLoading: boolean;
}) {
  const { userProfile } = useAuth();

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', backgroundColor: 'var(--color-background)' }}>
        <div style={{ fontSize: '18px', color: 'var(--color-foreground-muted)' }}>Carregando...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!userProfile || userProfile.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

export function AppContent() {
  const { isAuthenticated, isLoading, sessionExpired, setAuthState } = useAuth();
  const { showToast } = useUI();
  const navigate = useNavigate();
  const location = useLocation();

  // Detecta sessão expirada e redireciona para login com returnUrl
  useEffect(() => {
    if (sessionExpired && !isAuthenticated) {
      showToast('Sua sessão expirou. Fazendo login novamente.', 'warning');
      if (location.pathname !== '/login') {
        sessionStorage.setItem('returnUrl', location.pathname + location.search);
      }
      setAuthState({
        isAuthenticated: false,
        isLoading: false,
        userEmail: null,
        userProfile: null,
        sessionExpired: false,
      });
    }
  }, [sessionExpired, isAuthenticated, location.pathname, location.search, setAuthState, showToast]);

  return (
    <Routes>
      {/* Login - Página pública */}
      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <Login onLoginSuccess={(data) => {
              setAuthState({
                isAuthenticated: true,
                isLoading: false,
                userEmail: data.email,
                userProfile: data.profile,
                sessionExpired: false,
              });
              const returnUrl = sessionStorage.getItem('returnUrl');
              sessionStorage.removeItem('returnUrl');
              navigate(returnUrl || '/dashboard');
            }} />
          )
        }
      />

      {/* Home — Dashboard */}
      <Route
        path="/"
        element={
          <PrivateRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <DashboardPage />
              </Suspense>
            </AppLayout>
          </PrivateRoute>
        }
      />

      {/* Upload XML (Story 3.5) */}
      <Route
        path="/upload"
        element={
          <PrivateRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <UploadPage />
              </Suspense>
            </AppLayout>
          </PrivateRoute>
        }
      />

      {/* Dashboard */}
      <Route
        path="/dashboard"
        element={
          <PrivateRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <DashboardPage />
              </Suspense>
            </AppLayout>
          </PrivateRoute>
        }
      />

      {/* Logs */}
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

      {/* Settings — apenas admins */}
      <Route
        path="/settings"
        element={
          <AdminRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <SettingsPage />
              </Suspense>
            </AppLayout>
          </AdminRoute>
        }
      />

      {/* Admin — restrito a admins */}
      <Route
        path="/admin"
        element={
          <AdminRoute isAuthenticated={isAuthenticated} isLoading={isLoading}>
            <AppLayout>
              <Suspense fallback={<SkeletonLoader type="page" />}>
                <AdminPage />
              </Suspense>
            </AppLayout>
          </AdminRoute>
        }
      />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}
