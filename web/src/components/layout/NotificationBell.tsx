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

const READ_STORAGE_KEY = 'tradeflow_read_notifs_v1';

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

function fireBrowserNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    new window.Notification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    });
  } catch {
    // Some mobile browsers require SW notification; ignore gracefully
  }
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
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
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

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
    } else {
      setPermission(window.Notification.permission);
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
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

    for (const d of wa || []) {
      const id = `draft-${d.id}`;
      next.push({
        id,
        kind: 'draft',
        title: 'WhatsApp Order Needs Approval',
        body: d.raw_text ? `"${String(d.raw_text).slice(0, 72)}"` : `Forwarded from +${d.sender_phone}`,
        href: '/orders',
        createdAt: d.created_at,
        read: readIds.has(id),
      });
    }

    for (const doc of recentDocs || []) {
      const id = `doc-${doc.id}`;
      if (doc.doc_type === 'return') {
        next.push({
          id,
          kind: 'return',
          title: `Return Logged · ${doc.doc_number || 'RET'}`,
          body: doc.return_note || 'Material returned from site / tempo',
          href: '/returns',
          createdAt: doc.created_at,
          read: readIds.has(id),
        });
      } else {
        next.push({
          id,
          kind: 'approved',
          title: `${doc.doc_type === 'invoice' ? 'GST Bill' : 'Challan'} Issued · ${doc.doc_number || 'DOC'}`,
          body: `₹${Math.round(Number(doc.total_amount || 0)).toLocaleString('en-IN')} · Ready for tempo dispatch`,
          href: '/orders',
          createdAt: doc.created_at,
          read: readIds.has(id),
        });
      }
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

    setItems(next.slice(0, 12));
  }, [clientId, missingMrpCount]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot, pendingDraftCount]);

  // Live Supabase Realtime notifications
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase || !clientId) return;

    const channel = supabase
      .channel(`tradeflow-alerts-${clientId}`)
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
          const title = 'New WhatsApp Order Received';
          const body = row.raw_text ? `"${row.raw_text.slice(0, 72)}"` : `From +${row.sender_phone || ''}`;
          setItems((prev) => [
            {
              id: `draft-${row.id}`,
              kind: 'draft',
              title,
              body,
              href: '/orders',
              createdAt: row.created_at || new Date().toISOString(),
              read: false,
            },
            ...prev.slice(0, 11),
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
          event: 'UPDATE',
          schema: 'public',
          table: 'documents',
          filter: `client_id=eq.${clientId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            status?: string;
            doc_type?: string;
            doc_number?: string;
            total_amount?: number;
            created_at?: string;
          };
          if (row.status !== 'approved') return;
          const title =
            row.doc_type === 'return'
              ? `Return Logged · ${row.doc_number || 'RET'}`
              : `Order Approved · ${row.doc_number || 'DOC'}`;
          const body = `₹${Math.round(Number(row.total_amount || 0)).toLocaleString('en-IN')}`;
          setItems((prev) => [
            {
              id: `doc-${row.id}`,
              kind: row.doc_type === 'return' ? 'return' : 'approved',
              title,
              body,
              href: row.doc_type === 'return' ? '/returns' : '/orders',
              createdAt: row.created_at || new Date().toISOString(),
              read: false,
            },
            ...prev.filter((i) => i.id !== `doc-${row.id}`).slice(0, 11),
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
        showToast('Phone / browser alerts enabled!', 'success');
        fireBrowserNotification('TradeFlow Alerts Active', 'You will be notified of new orders & approvals.');
      } else {
        showToast('Browser blocked alerts — allow notifications in browser settings', 'warning');
      }
    } catch {
      showToast('In-app live alerts are active on this device', 'success');
    }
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
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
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
                Get instant pop-up alerts on this device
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
