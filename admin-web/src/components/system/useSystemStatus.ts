import { computed, onScopeDispose, shallowRef } from 'vue';
import { api } from '../../api/request';

export type ControlKey = 'userLoginDisabled' | 'practiceAnswerWorkerPaused';
type SystemControls = Record<ControlKey, boolean> & {
  userLoginDisabledUpdatedAt?: string | null;
  practiceAnswerWorkerPausedUpdatedAt?: string | null;
};

export type SystemHealth = {
  api: string;
  database: { status: string; latencyMs: number };
  queue: {
    counts: Record<string, number>;
    sessionCounts: Record<string, number>;
    recentFiveMinutes: { created: number; processed: number };
    failedReasonsTop10: Array<{ reason: string; count: number }>;
  };
  worker: {
    started: boolean;
    config: { enabled: boolean; batchSize: number; concurrency: number; pollMs: number; strictInterval: boolean };
  };
  version: { server: string };
  checkedAt: string;
};

export function queueTotals({ counts, sessionCounts }: SystemHealth['queue']) {
  const total = (key: string) => (counts[key] || 0) + (sessionCounts[key] || 0);
  return {
    pending: total('pending') + total('retrying'),
    processing: total('processing'),
    processed: total('processed'),
    failed: total('failed')
  };
}

export function useSystemStatus() {
  const controller = new AbortController();
  const { signal } = controller;
  const controls = shallowRef<SystemControls>();
  const health = shallowRef<SystemHealth>();
  const controlError = shallowRef('');
  const healthError = shallowRef('');
  const saving = shallowRef<ControlKey>();
  const checking = shallowRef(false);
  const busy = computed(() => Boolean(checking.value || saving.value));

  async function readControls() {
    controlError.value = '';
    try {
      controls.value = await api.get<SystemControls>('/admin/system/controls', { signal });
    } catch (cause) {
      controls.value = undefined;
      if (!signal.aborted) controlError.value = cause instanceof Error ? cause.message : '读取系统控制失败';
    }
  }

  async function readHealth() {
    healthError.value = '';
    try {
      health.value = await api.get<SystemHealth>('/admin/system/health', { signal });
    } catch (cause) {
      health.value = undefined;
      if (!signal.aborted) healthError.value = cause instanceof Error ? cause.message : '读取系统状态失败';
    }
  }

  async function refresh() {
    if (busy.value || signal.aborted) return;
    checking.value = true;
    // The health endpoint may use a cached snapshot. Always read the controls independently.
    await Promise.all([readControls(), readHealth()]);
    checking.value = false;
  }

  async function save(key: ControlKey, value: boolean) {
    if (!controls.value || busy.value || signal.aborted || controls.value[key] === value) return false;
    saving.value = key;
    try {
      controls.value = await api.put<SystemControls>('/admin/system/controls', { [key]: value });
      return true;
    } catch (cause) {
      // A network failure may come after the change was committed.
      if (!signal.aborted) await readControls();
      throw cause;
    } finally {
      saving.value = undefined;
      if (!signal.aborted) {
        checking.value = true;
        void readHealth().finally(() => { checking.value = false; });
      }
    }
  }

  onScopeDispose(() => controller.abort());
  void refresh();
  return { controls, health, controlError, healthError, checking, saving, busy, refresh, save };
}
