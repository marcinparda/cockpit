import { StrictMode } from 'react';
import * as ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { tanstackQueryClient } from '@cockpit-app/shared-react-data-access';
import App from './app/app';
import './styles.css';

declare const __HAS_SERVICE_WORKER__: boolean;

// The service worker makes the App open offline; only the build has one (`pwa.mts`).
if (__HAS_SERVICE_WORKER__ && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('/sw.js')
    .catch((err) => console.error('SW registration failed:', err));
}

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
);

root.render(
  <StrictMode>
    <QueryClientProvider client={tanstackQueryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
