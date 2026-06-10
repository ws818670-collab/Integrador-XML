import { type ReactNode, useEffect, useState } from 'react';
import { NavBar } from './NavBar';
import { Topbar } from './Topbar';
import { Toast } from './Toast';
import { ExecutionDetailsDrawer } from './ExecutionDetailsDrawer';

export function AppLayout({ children }: { children: ReactNode }) {
  const [showBrandIntro, setShowBrandIntro] = useState(false);

  useEffect(() => {
    const sessionKey = 'integrador-brand-intro-seen';
    let timeoutId: number | null = null;

    try {
      const hasSeenIntro = sessionStorage.getItem(sessionKey);
      if (!hasSeenIntro) {
        setShowBrandIntro(true);
        sessionStorage.setItem(sessionKey, '1');
        timeoutId = window.setTimeout(() => {
          setShowBrandIntro(false);
        }, 2400);
      }
    } catch {
      // Ignore environments where sessionStorage is blocked.
    }

    return () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  return (
    <div className="cinematic-shell app-shell-with-sidebar" style={{ minHeight: '100vh' }}>
      <div className="cinematic-glow cinematic-glow-left" aria-hidden="true" />
      <div className="cinematic-glow cinematic-glow-right" aria-hidden="true" />
      {showBrandIntro && (
        <div className="brand-intro-overlay" role="status" aria-live="polite">
          <div className="brand-intro-card">
            <p className="brand-intro-eyebrow">Integrador Fiscal</p>
            <h2>NFe e CTe em fluxo continuo</h2>
            <p className="brand-intro-subtitle">Preparando ambiente, credenciais e trilha de processamento.</p>
            <span className="brand-intro-loader" aria-hidden="true" />
          </div>
        </div>
      )}
      <NavBar />
      <div className="app-container-with-sidebar">
        <Topbar />
        <main
          className="route-stage app-main-with-sidebar"
          style={{ backgroundColor: 'var(--color-background)' }}
        >
          {children}
        </main>
      </div>
      <ExecutionDetailsDrawer />
      <Toast />
    </div>
  );
}
