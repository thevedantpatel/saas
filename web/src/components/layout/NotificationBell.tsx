'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  BellRing,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Boxes,
  X,
  CheckCheck,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase';
import { useToast } from '@/components/ui/ToastContext';

export type NotificationKind = 'draft' | 'approved' | 'return' | 'low_stock' | 'missing_mrp';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  read: boolean;
}

interface NotificationBellProps {
  clientId: string;
  pendingDraftCount: number;
  missingMrpCount: number;
  onLiveEvent?: () => Promise<void>;
}

const READ_STORAGE_KEY = 'counterslate_read_notifs_v1';

function loadReadIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>) {
  try {
    const arr = Array.from(ids).slice(-100);
    window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

async function fireBrowserNotification(title: string, body: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;

  // 1. Instant desktop Notification (never hangs waiting for SW)
  try {
    const n = new window.Notification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    // Android Chrome & mobile PWAs require ServiceWorkerRegistration.showNotification
  }

  // 2. Mobile PWA / Android Chrome Service Worker notification (non-blocking)
  if ('serviceWorker' in navigator) {
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration()) ||
        (await navigator.serviceWorker.register('/sw.js'));
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: `counterslate-${Date.now()}`,
        });
        return true;
      }
    } catch {
      // Ignore if OS blocks SW notifications
    }
  }
  return false;
}

function playSoftChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Ignore autoplay restriction
  }
}

export function NotificationBell({
  clientId,
  pendingDraftCount,
  missingMrpCount,
  onLiveEvent,
}: NotificationBellProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
    } else {
      setPermission(window.Notification.permission);
    }
  }, []);

  const loadSnapshot = useCallback(
    async (notifyNew = false) => {
      const supabase = getSupabaseBrowser();
      if (!supabase || !clientId) return;

      const readIds = loadReadIds();
      const [{ data: wa }, { data: recentDocs }, { data: lowBatches }] = await Promise.all([
        supabase
          .from('whatsapp_drafts')
          .select('id, sender_phone, raw_text, created_at')
          .eq('client_id', clientId)
          .eq('status', 'needs_review')
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('documents')
          .select('id, doc_number, doc_type, status, total_amount, return_note, created_at')
          .eq('client_id', clientId)
          .in('status', ['approved'])
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('item_batches')
          .select('id, batch_shade_code, qty_available, client_items!inner(item_name, base_uom, is_active)')
          .eq('client_id', clientId)
          .lte('qty_available', 5)
          .limit(5),
      ]);

      const next: AppNotification[] = [];
      const newlyArrived: AppNotification[] = [];

      for (const d of wa || []) {
        const id = `draft-${d.id}`;
        const notif: AppNotification = {
          id,
          kind: 'draft',
          title: 'New WhatsApp Order Received',
          body: d.raw_text ? `"${String(d.raw_text).slice(0, 72)}"` : `Forwarded from +${d.sender_phone}`,
          href: '/orders',
          createdAt: d.created_at,
          read: readIds.has(id),
        };
        next.push(notif);
        if (notifyNew && initializedRef.current && !knownIdsRef.current.has(id)) {
          newlyArrived.push(notif);
        }
        knownIdsRef.current.add(id);
      }

      for (const doc of recentDocs || []) {
        const id = `doc-${doc.id}`;
        const notif: AppNotification =
          doc.doc_type === 'return'
            ? {
                id,
                kind: 'return',
                title: `Return Logged · ${doc.doc_number || 'RET'}`,
                body: doc.return_note || 'Material returned from site / tempo',
                href: '/returns',
                createdAt: doc.created_at,
                read: readIds.has(id),
              }
            : {
                id,
                kind: 'approved',
                title: `${doc.doc_type === 'invoice' ? 'GST Bill' : 'Challan'} Issued · ${doc.doc_number || 'DOC'}`,
                body:
                  Number(doc.total_amount || 0) > 0
                    ? `₹${Math.round(Number(doc.total_amount)).toLocaleString('en-IN')} · Ready for dispatch`
                    : 'A5 Delivery Challan ready for dispatch',
                href: '/history',
                createdAt: doc.created_at,
                read: readIds.has(id),
              };
        next.push(notif);
        if (notifyNew && initializedRef.current && !knownIdsRef.current.has(id)) {
          newlyArrived.push(notif);
        }
        knownIdsRef.current.add(id);
      }
        for (const b of lowBatches || []) {
        const ci = Array.isArray(b.client_items) ? b.client_items[0] : b.client_items;
        if (!ci || !ci.is_active) continue;
        const id = `low-${b.id}-${b.qty_available}`;
        next.push({
          id,
          kind: 'low_stock',
          title: `Low Stock · ${ci.item_name}`,
          body: `${b.batch_shade_code !== 'DEFAULT' ? `${b.batch_shade_code} · ` : ''}Only ${b.qty_available} ${ci.base_uom} left`,
          href: '/stock?filter=low_stock',
          createdAt: new Date().toISOString(),
          read: readIds.has(id),
        });
      }

      if (missingMrpCount > 0) {
        const id = `mrp-${missingMrpCount}`;
        next.push({
          id,
          kind: 'missing_mrp',
          title: `${missingMrpCount} SKU${missingMrpCount === 1 ? '' : 's'} Missing MRP`,
          body: 'Fill MRPs inline before billing on the counter',
          href: '/stock?filter=missing_mrp',
          createdAt: new Date().toISOString(),
          read: readIds.has(id),
        });
      }

      initializedRef.current = true;
      setItems(next.slice(0, 12));

      if (newlyArrived.length > 0) {
        const top = newlyArrived[0];
        playSoftChime();
        fireBrowserNotification(top.title, top.body);
        showToast(`${top.title}`, 'success');
        if (onLiveEvent) onLiveEvent();
      }
    },
    [clientId, missingMrpCount, onLiveEvent, showToast]
  );

  useEffect(() => {
    loadSnapshot(false);
  }, [loadSnapshot, pendingDraftCount]);

  // Reliable 8-second poller (runs even in background tabs so OS alerts pop up while in WhatsApp)
  useEffect(() => {
    if (!clientId) return;
    const interval = window.setInterval(() => {
      loadSnapshot(true);
    }, 8000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        loadSnapshot(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [clientId, loadSnapshot]);

  // Live Supabase Realtime notifications
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase || !clientId) return;

    const channel = supabase
      .channel(`counterslate-alerts-${clientId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'whatsapp_drafts',
          filter: `client_id=eq.${clientId}`,
        },
        (payload) => {
          const row = payload.new as { id: string; raw_text?: string; sender_phone?: string; created_at?: string };
          const id = `draft-${row.id}`;
          if (knownIdsRef.current.has(id)) return;
          knownIdsRef.current.add(id);
          const title = 'New WhatsApp Order Received';
          const body = row.raw_text ? `"${row.raw_text.slice(0, 72)}"` : `From +${row.sender_phone || ''}`;
          setItems((prev) => [
            {
              id,
              kind: 'draft',
              title,
              body,
              href: '/orders',
              createdAt: row.created_at || new Date().toISOString(),
              read: false,
            },
            ...prev.filter((i) => i.id !== id).slice(0, 11),
          ]);
          playSoftChime();
          fireBrowserNotification(title, body);
          showToast(title, 'success');
          if (onLiveEvent) onLiveEvent();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'documents',
          filter: `client_id=eq.${clientId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            status?: string;
            doc_type?: string;
            doc_number?: string;
            total_amount?: number;
            created_at?: string;
          };
          if (!row?.id || row.status !== 'approved') return;
          const id = `doc-${row.id}`;
          if (knownIdsRef.current.has(id)) return;
          knownIdsRef.current.add(id);
          const title =
            row.doc_type === 'return'
              ? `Return Logged · ${row.doc_number || 'RET'}`
              : `Order Approved · ${row.doc_number || 'DOC'}`;
          const body =
            Number(row.total_amount || 0) > 0
              ? `₹${Math.round(Number(row.total_amount)).toLocaleString('en-IN')}`
              : 'A5 Delivery Challan ready';
          setItems((prev) => [
            {
              id,
              kind: row.doc_type === 'return' ? 'return' : 'approved',
              title,
              body,
              href: row.doc_type === 'return' ? '/returns' : '/history',
              createdAt: row.created_at || new Date().toISOString(),
              read: false,
            },
            ...prev.filter((i) => i.id !== id).slice(0, 11),
          ]);
          playSoftChime();
          fireBrowserNotification(title, body);
          if (onLiveEvent) onLiveEvent();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [clientId, onLiveEvent, showToast]);

  // Close on Escape or outside click
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const unreadCount = items.filter((i) => !i.read).length;

  const markAllRead = () => {
    const readIds = loadReadIds();
    items.forEach((i) => readIds.add(i.id));
    saveReadIds(readIds);
    setItems((prev) => prev.map((i) => ({ ...i, read: true })));
  };

  const handleOpenItem = (notif: AppNotification) => {
    const readIds = loadReadIds();
    readIds.add(notif.id);
    saveReadIds(readIds);
    setItems((prev) => prev.map((i) => (i.id === notif.id ? { ...i, read: true } : i)));
    setOpen(false);
    router.push(notif.href);
  };

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await window.Notification.requestPermission();
      setPermission(res);
      if (res === 'granted') {
        playSoftChime();
        showToast('Phone / browser alerts enabled!', 'success');
        await fireBrowserNotification(
          'CounterSlate Alerts Active',
          'You will be notified of new WhatsApp orders & approvals.'
        );
      } else {
        showToast('Browser blocked alerts — allow notifications in browser settings', 'warning');
      }
    } catch {
      showToast('In-app live alerts are active on this device', 'success');
    }
  };

  const handleSendTestAlert = async () => {
    playSoftChime();
    showToast('Test alert fired!', 'success');
    await fireBrowserNotification(
      'CounterSlate Test Notification',
      'Live WhatsApp order & dispatch alerts are working on this device.'
    );
  };

  const renderIcon = (kind: NotificationKind) => {
    switch (kind) {
      case 'draft':
        return <MessageSquare className="h-4 w-4 text-emerald-600" />;
      case 'approved':
        return <CheckCircle2 className="h-4 w-4 text-indigo-600" />;
      case 'return':
        return <RotateCcw className="h-4 w-4 text-rose-600" />;
      case 'low_stock':
        return <Boxes className="h-4 w-4 text-amber-600" />;
      case 'missing_mrp':
        return <AlertTriangle className="h-4 w-4 text-amber-600" />;
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
        aria-label="Notifications"
        title="Live Notifications"
      >
        {unreadCount > 0 ? <BellRing className="h-4 w-4 text-indigo-600" /> : <Bell className="h-4 w-4" />}
        {unreadCount > 0 && (
          <span className="tabular-nums absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top))] z-50 mx-auto max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">Notifications</h3>
              <p className="text-[11px] text-slate-500">Live orders, approvals &amp; stock alerts</p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Read all
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close notifications"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {permission === 'default' && (
            <div className="flex items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50/70 px-4 py-2.5">
              <p className="text-[11px] font-semibold text-indigo-900">
                Turn on instant pop-up alerts on this device
              </p>
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
              >
                Enable
              </button>
            </div>
          )}

          {permission === 'granted' && (
            <div className="flex items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/60 px-4 py-2">
              <p className="text-[11px] font-medium text-emerald-800">
                Alerts active on this device
              </p>
              <button
                type="button"
                onClick={handleSendTestAlert}
                className="shrink-0 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                Test Alert
              </button>
            </div>
          )}

          {permission === 'denied' && (
            <div className="border-b border-amber-100 bg-amber-50/70 px-4 py-2 text-[11px] text-amber-900">
              Notifications are blocked in browser settings. Click the lock/tune icon in your
              address bar and set <strong>Notifications → Allow</strong>, then reload.
            </div>
          )}

          {permission === 'unsupported' && (
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-600">
              In-app live alerts &amp; bell badges are active. On iPhone, add CounterSlate to your Home
              Screen via Safari to enable pop-up banners.
            </div>
          )}

          <div className="max-h-[60dvh] divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                All caught up! New WhatsApp orders, approvals &amp; low-stock alerts appear here live.
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleOpenItem(n)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                    !n.read ? 'bg-indigo-50/35' : ''
                  }`}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                    {renderIcon(n.kind)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-slate-900">{n.title}</p>
                      {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{n.body}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
