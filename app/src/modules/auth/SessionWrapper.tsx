'use client';

import { SessionProvider } from 'next-auth/react';
import PlanRefresh from './PlanRefresh';

export default function SessionWrapper({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchInterval={0} refetchOnWindowFocus={false} refetchWhenOffline={false}>
      <PlanRefresh />
      {children}
    </SessionProvider>
  );
}
