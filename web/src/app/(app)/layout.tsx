import { AuthGate } from '@/components/AuthGate';
import { BottomNav } from '@/components/BottomNav';

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      {children}
      <BottomNav />
    </AuthGate>
  );
}
