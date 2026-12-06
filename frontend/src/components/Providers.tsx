'use client';

import { ReactNode, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { useAuthStore } from '@/lib/auth';
import { useThemeStore } from '@/lib/theme';
import { useSocketStore } from '@/lib/socket';

// Create a client-side query client
function getQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30000, // 30 seconds
        gcTime: 5 * 60 * 1000, // 5 minutes
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => getQueryClient());
  const { initializeTheme } = useThemeStore();
  const { connect } = useSocketStore();
  const { isAuthenticated, setLoading } = useAuthStore();

  // Initialize theme on mount
  useEffect(() => {
    initializeTheme();
  }, [initializeTheme]);

  // Initialize auth state
  useEffect(() => {
    // Check if we have stored auth
    const storedAuth = localStorage.getItem('auth-storage');
    if (storedAuth) {
      try {
        const parsed = JSON.parse(storedAuth);
        if (parsed.state?.isAuthenticated && parsed.state?.accessToken) {
          // Token exists, keep user logged in
          // The API client will handle token refresh automatically
        } else {
          setLoading(false);
        }
      } catch {
        setLoading(false);
      }
    } else {
      setLoading(false);
    }
  }, [setLoading]);

  // Connect to WebSocket when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      connect();
    }
  }, [isAuthenticated, connect]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster
        position="top-right"
        toastOptions={{
          classNames: {
            toast: 'bg-surface-primary border border-border-primary text-text-primary',
            description: 'text-text-secondary',
            actionButton: 'bg-surface-secondary hover:bg-surface-tertiary',
            closeButton: 'text-text-muted hover:text-text-primary',
          },
        }}
      />
    </QueryClientProvider>
  );
}