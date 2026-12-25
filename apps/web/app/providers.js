'use client';

import { LangProvider } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/theme';
import { ToastProvider } from '@/components/ui';

export default function Providers({ children }) {
  return (
    <ThemeProvider>
      <LangProvider>
        <ToastProvider>{children}</ToastProvider>
      </LangProvider>
    </ThemeProvider>
  );
}
