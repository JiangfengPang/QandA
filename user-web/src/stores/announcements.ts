import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';
import { api } from '../api/request';
import type { AnnouncementItem } from '../data/announcementMock';

export const useAnnouncementsStore = defineStore('announcements', () => {
  const items = shallowRef<AnnouncementItem[]>([]);
  const unreadCount = computed(() => items.value.filter(item => !item.read).length);
  const loading = shallowRef(false);
  const error = shallowRef(false);
  let session = 0;
  let pendingLoad: Promise<void> | undefined;
  const pendingReads = new Map<string, Promise<void>>();

  function reset() {
    session++;
    items.value = [];
    loading.value = false;
    error.value = false;
    pendingLoad = undefined;
    pendingReads.clear();
  }

  function load() {
    if (pendingLoad) return pendingLoad;
    const current = session;
    loading.value = true;
    error.value = false;
    pendingLoad = api.get<AnnouncementItem[]>('/announcements')
      .then(rows => {
        if (current !== session) return;
        // Acknowledgements can finish while the list is refreshing.
        const seen = new Map(items.value.filter(item => item.read).map(item => [item.id, item]));
        items.value = rows.map(item => {
          const previous = seen.get(item.id);
          if (!previous || item.read) return item;
          return { ...item, read: true, readCount: Math.max(previous.readCount ?? 0, item.readCount ?? 0) };
        });
      })
      .catch(() => {
        if (current === session) error.value = true;
      })
      .finally(() => {
        if (current !== session) return;
        pendingLoad = undefined;
        loading.value = false;
      });
    return pendingLoad;
  }

  function markRead(id: string): Promise<void> {
    const pending = pendingReads.get(id);
    if (pending) return pending;
    if (!items.value.some(item => item.id === id && !item.read)) return Promise.resolve();

    const current = session;
    const acknowledgement = api.post<{ readCount: number }>(`/announcements/${encodeURIComponent(id)}/read`)
      .then(({ readCount }) => {
        if (current !== session) return;
        items.value = items.value.map(item => item.id === id ? { ...item, read: true, readCount } : item);
      })
      .finally(() => {
        if (current === session) pendingReads.delete(id);
      });
    pendingReads.set(id, acknowledgement);
    return acknowledgement;
  }

  async function markAllRead() {
    const current = session;
    const { readCounts } = await api.post<{ readCounts: Record<string, number> }>('/announcements/read-all');
    if (current !== session) return;
    items.value = items.value.map(item => (
      readCounts[item.id] === undefined ? item : { ...item, read: true, readCount: readCounts[item.id] }
    ));
  }

  return { items, unreadCount, loading, error, load, reset, markRead, markAllRead };
});
