import { type ReactNode } from 'react';
import { NavBar } from './NavBar';
import { ExecutionDetailsDrawer } from './ExecutionDetailsDrawer';

/**
 * AppLayout: Layout base com NavBar + Drawer para rotas autenticadas
 * Envolve o conteúdo das páginas com navegação e drawer de detalhes
 */
export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <NavBar />
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: '#f5f5f5' }}>
        {children}
      </main>
      <ExecutionDetailsDrawer />
    </div>
  );
}
