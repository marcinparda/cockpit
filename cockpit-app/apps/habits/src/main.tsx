import { StrictMode } from 'react';
import * as ReactDOM from 'react-dom/client';
import {
  reactErrorHandlers,
  startErrorReporting,
} from '@cockpit-app/shared-utils';
import { QueryClientProvider } from '@tanstack/react-query';
import { tanstackQueryClient } from '@cockpit-app/shared-react-data-access';
import { Toaster } from '@cockpit-app/shared-react-ui';
import App from './app/app';
import './styles.css';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('/sw.js')
    .catch((err) => console.error('SW registration failed:', err));
}

// Unhandled errors, logger errors and React render errors reach Grafana (docs/deployment/OBSERVABILITY.md).
void startErrorReporting('habits');

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
  reactErrorHandlers,
);

root.render(
  <StrictMode>
    <QueryClientProvider client={tanstackQueryClient}>
      <App />
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
);
