import { ToastProvider } from '@/components/ui/ToastContext';
import { AuthGate } from '@/components/AuthGate';

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AuthGate>{children}</AuthGate>
    </ToastProvider>
  );
}
