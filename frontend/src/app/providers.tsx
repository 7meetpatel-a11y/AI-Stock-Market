'use client';

import { Providers } from '@/components/Providers';
import { ReactNode } from 'react';

export function ClientProviders({ children }: { children: ReactNode }) {
  return <Providers>{children}</Providers>;
}