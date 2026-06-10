import { BrowserRouter } from 'react-router-dom';
import { AppProvider } from './context';
import { AppContent } from './AppContent';
import './App.css';
import './styles/sidebar.css';
import './styles/admin-panel.css';
import './styles/step-flow.css';
import './styles/progress-bar.css';
import './styles/confirm-production.css';
import './styles/empty-state.css';
import './styles/experience.css';
import './styles/dashboard-page.css';
import './styles/topbar.css';
import './styles/toast.css';

function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
