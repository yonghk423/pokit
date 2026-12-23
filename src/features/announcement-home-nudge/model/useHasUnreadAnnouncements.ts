import { useCallback, useRef, useState } from 'react';

import { getAnnouncementSummaries, toAnnouncementLocale } from '@entities/announcement';
import { loadAnnouncementReadIds } from '@shared/lib/storage';

import { useAnnouncementRefreshWhileVisible } from './useAnnouncementRefreshWhileVisible';

export function useHasUnreadAnnouncements(locale: string, enabled = true) {
  const [unread, setUnread] = useState(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    if (!enabled) return;
    const items = await getAnnouncementSummaries(toAnnouncementLocale(locale));
    if (current !== generation.current) return;
    const readIds = new Set(loadAnnouncementReadIds());
    setUnread(items.some(item => !readIds.has(item.id)));
  }, [enabled, locale]);

  useAnnouncementRefreshWhileVisible(refresh);
  return enabled && unread;
}
