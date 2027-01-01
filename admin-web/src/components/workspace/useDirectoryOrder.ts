import { computed, shallowRef } from 'vue';
import { ElMessage } from 'element-plus/es/components/message/index';
import { api } from '../../api/request';
import { directoryOrder } from './directory';
import type { SubjectNode } from './types';

type Entry = { id: string; subjectId?: string };

export function useDirectoryOrder(subjects: () => SubjectNode[], blocked: () => boolean, refresh: () => void) {
  const saving = shallowRef(false);
  const source = shallowRef<Entry>();
  const destination = shallowRef<{ id: string; edge: 'before' | 'after' }>();
  const canOrder = computed(() => !blocked() && !saving.value);

  function siblings(entry: Entry) {
    return entry.subjectId ? subjects().find(item => item.id === entry.subjectId)?.banks ?? [] : subjects();
  }

  async function move(entry: Entry, targetId?: string) {
    if (!canOrder.value || !targetId) return;
    const ids = directoryOrder(siblings(entry), entry.id, targetId);
    if (!ids) return;
    saving.value = true;
    try {
      if (entry.subjectId) {
        await api.put('/admin/banks/sort-order', { subjectId: entry.subjectId, ids });
      } else {
        await api.put('/admin/subjects/sort-order', { ids });
      }
      ElMessage.success({ message: '排序已保存', duration: 1400, grouping: true });
    } catch (error) {
      ElMessage.error(error instanceof Error ? error.message : '排序保存失败，请重试');
    } finally {
      saving.value = false;
      // Reload even after a conflict, so stale IDs cannot be resubmitted.
      refresh();
    }
  }

  function shift(entry: Entry, step: -1 | 1) {
    const rows = siblings(entry);
    const index = rows.findIndex(item => item.id === entry.id);
    if (index >= 0) void move(entry, rows[index + step]?.id);
  }

  function start(event: DragEvent, entry: Entry) {
    if (!canOrder.value || !event.dataTransfer) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-qanda-directory', entry.id);
    source.value = entry;
  }

  function over(event: DragEvent, entry: Entry) {
    const from = source.value;
    if (!from || !canOrder.value || from.subjectId !== entry.subjectId) return;
    event.stopPropagation();
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (from.id === entry.id) {
      destination.value = undefined;
    } else if (destination.value?.id !== entry.id) {
      const rows = siblings(entry);
      const before = rows.findIndex(item => item.id === from.id) > rows.findIndex(item => item.id === entry.id);
      destination.value = { id: entry.id, edge: before ? 'before' : 'after' };
    }
  }

  function end() {
    source.value = undefined;
    destination.value = undefined;
  }

  function leave(event: DragEvent, entry: Entry) {
    if (destination.value?.id !== entry.id) return;
    if (event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget)) return;
    destination.value = undefined;
  }

  function drop(event: DragEvent, entry: Entry) {
    const from = source.value;
    if (!from || from.subjectId !== entry.subjectId) return;
    event.stopPropagation();
    event.preventDefault();
    end();
    void move(from, entry.id);
  }

  function dragStyle(entry: Entry) {
    if (!source.value || source.value.subjectId !== entry.subjectId) return;
    if (source.value.id === entry.id) return 'moving';
    if (destination.value?.id === entry.id) return 'insert-' + destination.value.edge;
  }

  return { canOrder, saving, start, over, leave, drop, end, shift, dragStyle };
}
