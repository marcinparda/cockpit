import { StrictMode } from 'react';
import * as ReactDOM from 'react-dom/client';
import {
  reactErrorHandlers,
  startErrorReporting,
} from '@cockpit-app/shared-utils';
import App from './app/app';
import './styles.css';

import { Providers } from './app/providers';

// Unhandled errors, logger errors and React render errors reach Grafana (docs/deployment/OBSERVABILITY.md).
void startErrorReporting('cockpit');

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement,
  reactErrorHandlers,
);

root.render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>,
);
