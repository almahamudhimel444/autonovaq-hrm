'use client';

import { LangProvider } from '@/lib/i18n';
import { ToastProvider } from '@/components/ui';

export default function Providers({ children }) {
  return (
    <LangProvider>
      <ToastProvider>{children}</ToastProvider>
    </LangProvider>
  );
}
