import { AuthGate } from '@/components/AuthGate';

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate>{children}</AuthGate>;
}
