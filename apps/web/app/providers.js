'use client';
import { I18nProvider } from '@/lib/i18n';
import { CaseProvider } from '@/lib/store';

export default function Providers({ children }) {
  return (
    <I18nProvider>
      <CaseProvider>{children}</CaseProvider>
    </I18nProvider>
  );
}
