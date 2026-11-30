import { tanstackQueryClient } from '@cockpit-app/shared-react-data-access';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@cockpit-app/shared-react-ui';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={tanstackQueryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
