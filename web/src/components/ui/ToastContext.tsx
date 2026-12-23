'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

type ToastVariant = 'success' | 'warning' | 'error';

interface ToastState {
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastCtx = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, variant: ToastVariant = 'success') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, variant });
    timerRef.current = setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  }, []);

  const dotColor =
    toast?.variant === 'error'
      ? 'bg-rose-400'
      : toast?.variant === 'warning'
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  return (
    <ToastCtx.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 md:bottom-6">
          <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-[#0B1221] px-4 py-2.5 text-xs font-medium text-white shadow-2xl">
            <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </ToastCtx.Provider>
  );
}
