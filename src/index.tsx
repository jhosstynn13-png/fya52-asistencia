import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/frontend/App';
import { ErrorBoundary } from '@/frontend/components/ErrorBoundary';
import { LanguageProvider } from '@/frontend/contexts/LanguageContext';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </ErrorBoundary>
  </React.StrictMode>
);