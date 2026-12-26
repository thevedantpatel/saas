'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Share, PlusSquare, MoreVertical, ExternalLink, X } from 'lucide-react';
import { CounterSlateLogo } from '@/components/ui/CounterSlateLogo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type DeviceMode =
  | 'native_prompt'
  | 'ios_safari'
  | 'ios_chrome'
  | 'ios_inapp'
  | 'android_chrome'
  | 'android_inapp'
  | null;

const DISMISS_KEY = 'counterslate_install_dismissed_v1';

function detectMobileInstallMode(): DeviceMode {
  if (typeof window === 'undefined') return null;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);

  if (isIos) {
    if (/crios/.test(ua)) return 'ios_chrome';
    if (/gsa|whatsapp|fban|fbav|instagram|line/.test(ua)) return 'ios_inapp';
    if (/safari/.test(ua) && !/fxios|edgios/.test(ua)) return 'ios_safari';
    return 'ios_inapp';
  }

  if (isAndroid) {
    if (/gsa|whatsapp|fban|fbav|instagram|wv\)/.test(ua)) return 'android_inapp';
    return 'android_chrome';
  }

  return null;
}

export function InstallAppBanner() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [deviceMode, setDeviceMode] = useState<DeviceMode>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const isCapacitorNative =
      Boolean(
        (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
          ?.isNativePlatform?.()
      ) ||
      document.referrer.startsWith('android-app://') ||
      /capacitor/i.test(window.navigator.userAgent);
    if (isStandalone || isCapacitorNative) return;

    if (window.localStorage.getItem(DISMISS_KEY) === '1') return;

    const detected = detectMobileInstallMode();
    if (detected) {
      setDeviceMode(detected);
      setDismissed(false);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDeviceMode('native_prompt');
      setDismissed(false);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setDeviceMode(null);
      setGuideOpen(false);
      setDismissed(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (dismissed || (!deferredPrompt && !deviceMode) || pathname.startsWith('/new-order')) {
    return null;
  }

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
    setGuideOpen(true);
  };

  const handleDismiss = () => {
    setDismissed(true);
    setGuideOpen(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const hasMobileDock = [
    '/orders',
    '/new-order',
    '/history',
    '/parties',
    '/stock',
    '/returns',
    '/settings',
  ].some((p) => pathname.startsWith(p));

  const isNativeReady = Boolean(deferredPrompt);

  return (
    <>
      <div
        className={`fixed inset-x-3 z-40 mx-auto max-w-md rounded-2xl border border-white/15 bg-[#111827] p-3 text-white shadow-2xl md:bottom-5 md:left-auto md:right-5 md:mx-0 ${
          hasMobileDock ? 'bottom-24' : 'bottom-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <CounterSlateLogo variant="icon" theme="dark" size={30} />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">Install CounterSlate</p>
              <p className="truncate text-[11px] text-slate-300">
                {isNativeReady
                  ? 'Install for faster 1-tap access'
                  : deviceMode?.startsWith('ios')
                    ? 'Add to your iPhone Home Screen'
                    : 'Add to your Android Home Screen'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-[#C85A32] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#B14C27]"
            >
              <Download className="h-3.5 w-3.5" />
              {isNativeReady ? 'Install' : 'Install App'}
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

      {/* Browser-specific 2-Step Install Guide (iPhone Safari/Chrome/Google App & Android Chrome/Google App) */}
      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 sm:items-center"
          onClick={() => setGuideOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CounterSlateLogo variant="icon" theme="light" size={30} />
                <h3 className="text-sm font-extrabold text-slate-950">Install CounterSlate App</h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deviceMode === 'ios_safari' && (
              <ol className="mt-4 space-y-2.5 text-xs font-semibold text-slate-800">
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                    <Share className="h-4 w-4" />
                  </span>
                  <span>
                    1. Tap the blue <strong>Share</strong> icon at the bottom center of Safari.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                    <PlusSquare className="h-4 w-4" />
                  </span>
                  <span>
                    2. Scroll down and tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            )}

            {deviceMode === 'ios_chrome' && (
              <ol className="mt-4 space-y-2.5 text-xs font-semibold text-slate-800">
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                    <Share className="h-4 w-4" />
                  </span>
                  <span>
                    1. Tap the <strong>Share</strong> icon in the top-right address bar of Chrome.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                    <PlusSquare className="h-4 w-4" />
                  </span>
                  <span>
                    2. Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            )}

            {deviceMode === 'ios_inapp' && (
              <ol className="mt-4 space-y-2.5 text-xs font-semibold text-slate-800">
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                    <ExternalLink className="h-4 w-4" />
                  </span>
                  <span>
                    1. Tap the <strong>Safari / Open in Browser</strong> icon (bottom-right or{' '}
                    <strong>⋯</strong> menu).
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                    <PlusSquare className="h-4 w-4" />
                  </span>
                  <span>
                    2. In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            {deviceMode === 'android_chrome' && (
              <ol className="mt-4 space-y-2.5 text-xs font-semibold text-slate-800">
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                    <MoreVertical className="h-4 w-4" />
                  </span>
                  <span>
                    1. Tap the <strong>⋮ Menu</strong> in the top-right corner of Chrome.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                    <Download className="h-4 w-4" />
                  </span>
                  <span>
                    2. Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) →{' '}
                    <strong>Install</strong>.
                  </span>
                </li>
              </ol>
            )}

            {deviceMode === 'android_inapp' && (
              <ol className="mt-4 space-y-2.5 text-xs font-semibold text-slate-800">
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                    <ExternalLink className="h-4 w-4" />
                  </span>
                  <span>
                    1. Tap <strong>⋮ Menu</strong> (top-right) and choose{' '}
                    <strong>Open in Chrome</strong>.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                    <Download className="h-4 w-4" />
                  </span>
                  <span>
                    2. In Chrome, tap <strong>Install</strong> on the banner or{' '}
                    <strong>⋮ → Install app</strong>.
                  </span>
                </li>
              </ol>
            )}

            {(deviceMode === 'android_chrome' || deviceMode === 'android_inapp') && (
              <a
                href="/downloads/CounterSlate-v1.0.apk"
                download="CounterSlate-v1.0.apk"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
              >
                <Download className="h-4 w-4" />
                Or Download Android App (.apk) Directly
              </a>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-2.5 w-full rounded-xl bg-[#0B1221] py-2.5 text-xs font-bold text-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
