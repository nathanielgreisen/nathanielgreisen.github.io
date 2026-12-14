import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import AuthProvider from './AuthProvider';
import ErrorBoundary from './components/ErrorBoundary';
import './index.css';

const root = document.getElementById('root')!;
const settings = root.dataset.page === 'settings';
const app = <App settings={settings} />;

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>{settings ? app : <AuthProvider>{app}</AuthProvider>}</ErrorBoundary>
  </StrictMode>,
);
