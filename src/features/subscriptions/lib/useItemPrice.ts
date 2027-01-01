import { useCallback, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { itemProduct } from '../../../../supabase/functions/_shared/itemProduct';
import { useSubscriptionStore } from '../model/subscriptionStore';
import { readItemPrices } from './itemCatalog';

type Quote = { value?: string | null; listeners: Set<() => void> };
const visible = new Map<string, Quote>();
const pending = new Set<string>();
let task: ReturnType<typeof setTimeout> | undefined;
let visibility: ReturnType<typeof AppState.addEventListener> | undefined;
let generation = 0;

// Collect mounted cards into bounded StoreKit requests. Never infer money from the UI language.
function queue(sku: string) {
  pending.add(sku);
  if (task !== undefined) return;
  task = setTimeout(() => {
    task = undefined;
    const ids = [...pending];
    pending.clear();
    for (let i = 0; i < ids.length; i += 40) void load(ids.slice(i, i + 40));
  }, 20);
}

async function load(ids: string[]) {
  const current = generation;
  const batch = ids.map(id => [id, visible.get(id)] as const);
  const prices = await readItemPrices(ids).catch(() => null);
  if (current !== generation) return;
  for (const [id, quote] of batch) {
    if (!quote || visible.get(id) !== quote) continue;
    quote.value = prices?.get(id) ?? null;
    quote.listeners.forEach(notify => notify());
  }
}

function subscribe(sku: string, notify: () => void) {
  if (!sku) return () => {};
  let quote = visible.get(sku);
  if (!quote) {
    quote = { listeners: new Set() };
    visible.set(sku, quote);
    queue(sku);
  }
  quote.listeners.add(notify);
  visibility ??= AppState.addEventListener('change', state => {
    if (state !== 'active') return;
    // The App Store account or territory may have changed while in the background.
    generation++;
    for (const [id, current] of visible) {
      current.value = undefined;
      current.listeners.forEach(listener => listener());
      queue(id);
    }
  });
  return () => {
    quote.listeners.delete(notify);
    if (!quote.listeners.size) {
      visible.delete(sku);
      pending.delete(sku);
    }
    if (!visible.size) {
      visibility?.remove();
      visibility = undefined;
      clearTimeout(task);
      task = undefined;
    }
  };
}

export function useItemPrice(id: string) {
  const configured = useSubscriptionStore(state => state.isConfigured);
  const hydrated = useSubscriptionStore(state => state.isHydrated);
  const sku = Platform.OS === 'ios' && configured ? itemProduct(id) : '';
  return useSyncExternalStore(
    useCallback(notify => subscribe(sku, notify), [sku]),
    () => !sku && (hydrated || Platform.OS !== 'ios') ? null : visible.get(sku)?.value,
    () => undefined,
  );
}
