/**
 * Lightweight in-memory SWR cache for instant (0ms) page switches between
 * WhatsApp Inbox, New Order, Order History, and Stock while fresh data
 * revalidates silently in the background.
 */
const memoryStore = new Map<string, { value: unknown; updatedAt: number }>();

export function readFastCache<T>(key: string, maxAgeMs = 10 * 60 * 1000): T | null {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > maxAgeMs) return null;
  return entry.value as T;
}

export function writeFastCache<T>(key: string, value: T): void {
  memoryStore.set(key, { value, updatedAt: Date.now() });
}
