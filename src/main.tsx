import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { purgeLegacyLocalAccounts } from './utils/organizationStorage';
import './index.css';

// Wipe obsolete browser-side accounts, organization scopes and cached portal data
// before the app initializes. The server is the only source of organizations.
purgeLegacyLocalAccounts();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
