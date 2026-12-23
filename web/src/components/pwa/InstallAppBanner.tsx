'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { TradeFlowLogo } from '@/components/ui/TradeFlowLogo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'tradeflow_install_dismissed_v2';

export function InstallAppBanner() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    if (window.localStorage.getItem(DISMISS_KEY) === '1') return;

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua);
    if (isIos && isSafari) {
      setIsIosSafari(true);
      setDismissed(false);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsIosSafari(false);
      setIosGuideOpen(false);
      setDismissed(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (dismissed || (!deferredPrompt && !isIosSafari)) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDismissed(true);
      }
      setDeferredPrompt(null);
      return;
    }
    if (isIosSafari) {
      setIosGuideOpen(true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    setIosGuideOpen(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  // Pin cleanly to bottom-3 on landing/login; lift above MobileGlassDock on app pages
  const hasMobileDock = ['/orders', '/new-order', '/stock', '/returns', '/settings'].some((p) =>
    pathname.startsWith(p)
  );

  return (
    <>
      <div
        className={`fixed inset-x-3 z-40 mx-auto max-w-md rounded-2xl border border-white/15 bg-[#0B1221] p-3 text-white shadow-2xl md:bottom-5 md:left-auto md:right-5 md:mx-0 ${
          hasMobileDock ? 'bottom-24' : 'bottom-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <TradeFlowLogo variant="icon" theme="dark" size={30} />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">Install TradeFlow App</p>
              <p className="truncate text-[11px] text-slate-300">
                {isIosSafari ? 'Add to your iPhone Home Screen' : 'Open full-screen from your phone'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-sky-400"
            >
              <Download className="h-3.5 w-3.5" />
              {isIosSafari ? 'How to Add' : 'Install'}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Dismiss install banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Clear 2-Step iPhone Safari Install Sheet */}
      {iosGuideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setIosGuideOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <TradeFlowLogo variant="icon" theme="light" size={30} />
                <h3 className="text-sm font-extrabold text-slate-950">Add TradeFlow to iPhone</h3>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs text-slate-500">
              Apple requires adding web apps using Safari&apos;s Share button (takes 5 seconds):
            </p>

            <ol className="mt-3.5 space-y-2.5 text-xs font-semibold text-slate-800">
              <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                  <Share className="h-4 w-4" />
                </span>
                <span>
                  1. Tap the blue <strong>Share</strong> icon at the very bottom center of Safari.
                </span>
              </li>
              <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                  <PlusSquare className="h-4 w-4" />
                </span>
                <span>
                  2. Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                  <strong>Add</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-4 w-full rounded-xl bg-[#0B1221] py-2.5 text-xs font-bold text-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
