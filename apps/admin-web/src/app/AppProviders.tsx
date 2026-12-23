import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { VanMinhThemeProvider } from '@vm/ui';

import { queryClient } from '../store/queryClient';

interface AppProvidersProps {
  children: React.ReactNode;
}

export function AppProviders({ children }: AppProvidersProps): React.JSX.Element {
  return (
    <VanMinhThemeProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </VanMinhThemeProvider>
  );
}

