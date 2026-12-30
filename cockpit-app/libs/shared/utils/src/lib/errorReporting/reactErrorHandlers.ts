import { reportError } from './sink';

interface ReactErrorInfo {
  componentStack?: string;
}

/**
 * Pass to `createRoot(container, reactErrorHandlers)`: render errors, caught by an error boundary or not, are
 * reported. React's default handlers log to the console, so these do too: nothing changes for the App.
 */
export const reactErrorHandlers = {
  onCaughtError(error: unknown, info: ReactErrorInfo) {
    console.error(error);
    reportError('React error caught by an error boundary', error, {
      componentStack: info.componentStack ?? '',
    });
  },
  onUncaughtError(error: unknown, info: ReactErrorInfo) {
    console.error(error);
    reportError('React render error', error, {
      componentStack: info.componentStack ?? '',
    });
  },
};
