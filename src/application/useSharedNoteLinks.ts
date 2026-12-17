import { useEffect } from 'react';
import { AppState, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { flushLocalStorageClientWrites, physicalStorageKey } from '@shared/lib/storage/localStorageClient';
import { INDEPENDENT_NOTES_KEY, noteLabel, readIndependentNotes, saveIndependentNotes, subscribeToNotes, type CalendarNote } from '@pages/day-plan/model/calendarNotes';
import { normalizedLink } from '@pages/day-plan/model/noteLinks';

type Share = { id: string; noteId: string; title: string; pageTitle?: string; url: string; createdAt: number };
type ShareBridge = {
  syncShareNotes: (notes: { id: string; title: string }[]) => void;
  pendingNoteLinks: () => Promise<Share[]>;
  ackNoteLinks: (ids: string[]) => void;
};

export function applyShares(notes: CalendarNote[], shares: Share[]) {
  let result = notes;
  let target: string | undefined;
  for (const item of [...shares].sort((a, b) => a.createdAt - b.createdAt)) {
    const url = normalizedLink(item.url);
    if (!url) continue;
    // A stable fallback also handles a removed destination and a repeated delivery.
    const fallback = 'shared-' + item.id;
    const note = result.find(n => n.id === item.noteId) ?? result.find(n => n.id === fallback);
    target = note?.id ?? fallback;
    if (note?.links?.some(link => link.url === url)) continue;
    const updated = {
      ...note, id: target, text: note?.text ?? (item.noteId ? '' : item.title.trim()),
      updatedAt: Math.max(item.createdAt, note?.updatedAt ?? 0),
      links: [{ url, sharedTitle: item.pageTitle }, ...(note?.links ?? [])],
    };
    result = [updated, ...result.filter(n => n.id !== target)];
  }
  return { result, target };
}

export function useSharedNoteLinks(ready: boolean, epoch: number) {
  useEffect(() => {
    const bridge: ShareBridge | undefined = NativeModules.PokitWidgetSync;
    if (!ready || Platform.OS !== 'ios' || !bridge?.pendingNoteLinks) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const publish = () => {
      clearTimeout(timer);
      bridge.syncShareNotes(readIndependentNotes().map(note => ({
        id: note.id, title: noteLabel(note)?.split('\n')[0].slice(0, 80) ?? '',
      })));
    };
    const receive = async () => {
      const shares = await bridge.pendingNoteLinks();
      if (!active || !shares.length) return;
      const notes = readIndependentNotes();
      const { result, target } = applyShares(notes, shares);
      if (result !== notes) saveIndependentNotes(result, target);
      await flushLocalStorageClientWrites();
      // The local cache can succeed even if disk is full. Only acknowledge durable writes.
      const raw = await AsyncStorage.getItem(physicalStorageKey(INDEPENDENT_NOTES_KEY));
      if (!active || !raw) return;
      const persisted = JSON.parse(raw) as CalendarNote[];
      const confirmed = shares.filter(item => persisted.some(note =>
        (note.id === item.noteId || note.id === 'shared-' + item.id)
        && note.links?.some(link => link.url === normalizedLink(item.url))));
      bridge.ackNoteLinks(confirmed.map(item => item.id));
    };
    const refresh = () => {
      publish();
      void receive().catch(() => { /* Retry outstanding shares on next activation. */ });
    };
    const unsubscribe = subscribeToNotes(() => {
      clearTimeout(timer);
      timer = setTimeout(publish, 350);
    });
    refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
      else publish();
    });
    return () => {
      active = false;
      clearTimeout(timer);
      listener.remove();
      unsubscribe();
    };
  }, [ready, epoch]);
}
