'use client';

import { AppShell } from './app-shell';
import { Providers } from '../providers';

export default function Page() {
  return (
    <Providers>
      <AppShell />
    </Providers>
  );
}
