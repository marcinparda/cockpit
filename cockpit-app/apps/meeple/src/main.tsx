import { StrictMode } from 'react';
import * as ReactDOM from 'react-dom/client';
import {
  reactErrorHandlers,
  startErrorReporting,
} from '@cockpit-app/shared-utils';
import { QueryClientProvider } from '@tanstack/react-query';
import { tanstackQueryClient } from '@cockpit-app/shared-react-data-access';
// The mat's fonts, part of the build so they work offline.
import '@fontsource/almendra/700.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/alegreya-sans/800.css';
import App from './app/app';
import './styles.css';

declare const __HAS_SERVICE_WORKER__: boolean;

// The service worker makes the App open offline; only the build has one (`pwa.mts`).
if (__HAS_SERVICE_WORKER__ && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('/sw.js')
    .catch((err) => console.error('SW registration failed:', err));
}

// Unhandled errors, logger errors and React render errors reach Grafana (docs/deployment/OBSERVABILITY.md).
void startErrorReporting('meeple');

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
  reactErrorHandlers,
);

root.render(
  <StrictMode>
    <QueryClientProvider client={tanstackQueryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
