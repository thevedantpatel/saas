import { BottomNav } from '@/components/BottomNav';

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-md bg-slate-50 pb-20 shadow-sm">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <div>
          <h1 className="text-sm font-bold tracking-tight text-slate-900">Nagpur Interior Ops</h1>
          <p className="text-[11px] text-slate-500">v3.0 MVP • Ghat Road / Gandhibagh / Hingna</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
          Live Shell
        </span>
      </header>
      <main className="p-4">{children}</main>
      <BottomNav />
    </div>
  );
}
