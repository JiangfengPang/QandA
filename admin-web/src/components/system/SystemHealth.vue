<script setup lang="ts">
import { computed } from 'vue';
import { ChevronDown, CircleCheck, CircleAlert, Database, Server, Workflow } from '@lucide/vue';
import { queueTotals, type SystemHealth } from './useSystemStatus';

const props = defineProps<{ data: SystemHealth; paused?: boolean }>();
const totals = computed(() => queueTotals(props.data.queue));
const queue = computed(() => [
  { key: 'pending', label: '待处理', count: totals.value.pending, warn: 1000, danger: 10000 },
  { key: 'processing', label: '处理中', count: totals.value.processing, warn: 100 },
  { key: 'processed', label: '已处理', count: totals.value.processed },
  { key: 'failed', label: '失败', count: totals.value.failed, danger: 0 }
]);
const workerState = computed(() => {
  if (props.paused) return '已暂停';
  if (!props.data.worker.config.enabled) return '未启用';
  if (!props.data.worker.started) return '未启动';
  if (props.paused === undefined) return '状态未知';
  return '运行中';
});
</script>

<template>
  <div class="health-readings">
    <div class="reading">
      <Server :size="17" /><span>服务接口</span>
      <span v-if="data.api === 'ok'" class="reading-state"><CircleCheck :size="15" />正常</span>
      <span v-else class="reading-state danger"><CircleAlert :size="15" />异常</span>
    </div>
    <div class="reading">
      <Database :size="17" /><span>数据库延迟</span>
      <span class="reading-state" :class="{ warn: data.database.latencyMs > 1000, danger: data.database.latencyMs > 3000 }">
        {{ data.database.latencyMs.toLocaleString() }} ms
      </span>
    </div>
    <div class="reading">
      <Workflow :size="17" /><span>队列处理服务</span>
      <span class="reading-state" :class="{ warn: workerState !== '运行中' }">{{ workerState }}</span>
    </div>
  </div>
  <section class="queue">
    <h3>答题队列</h3>
    <dl class="queue-counts">
      <div v-for="item in queue" :key="item.key">
        <dt :title="item.key === 'pending' ? '包含等待重试的任务' : undefined">{{ item.label }}</dt>
        <dd :class="{ warn: item.warn !== undefined && item.count > item.warn, danger: item.danger !== undefined && item.count > item.danger }">
          {{ item.count.toLocaleString() }}
        </dd>
      </div>
    </dl>
    <p class="recent">近 5 分钟收到 {{ data.queue.recentFiveMinutes.created.toLocaleString() }} 个任务，处理了 {{ data.queue.recentFiveMinutes.processed.toLocaleString() }} 个。</p>
    <div v-if="data.queue.failedReasonsTop10.length" class="failures">
      <h4>最近失败原因</h4>
      <p v-for="item in data.queue.failedReasonsTop10" :key="item.reason">
        <span>{{ item.reason }}</span><b>{{ item.count }} 次</b>
      </p>
    </div>
  </section>
  <details class="worker">
    <summary>处理服务配置<ChevronDown :size="16" /></summary>
    <dl>
      <div><dt>每批任务</dt><dd>{{ data.worker.config.batchSize }} 个</dd></div>
      <div><dt>并发数</dt><dd>{{ data.worker.config.concurrency }}</dd></div>
      <div><dt>轮询间隔</dt><dd>{{ data.worker.config.pollMs }} ms</dd></div>
      <div><dt>严格间隔</dt><dd>{{ data.worker.config.strictInterval ? '开启' : '关闭' }}</dd></div>
    </dl>
  </details>
</template>

<style scoped>
.health-readings, .queue-counts, .worker { font-variant-numeric: tabular-nums; }
.health-readings { margin-top: 12px; }
.reading, .reading-state {
  display: flex;
  align-items: center;
  gap: 10px;
}
.reading { padding: 12px 0; color: var(--ink); font-size: 14px; }
.reading > svg { color: var(--muted); }
.reading-state {
  gap: 6px;
  color: var(--green);
  font-weight: 550;
  margin-left: auto;
  font-size: 13px;
}
.queue { border-top: 1px solid var(--line); padding: 26px 0 22px; margin-top: 19px; }
.queue h3 { font-size: 16px; font-weight: 650; color: var(--ink); margin: 0; }
.queue-counts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 19px 0 12px;
  gap: 12px;
}
.queue-counts dt { color: var(--muted); font-size: 13px; }
.queue-counts dd {
  margin: 4px 0 0;
  font-size: clamp(20px, 1.8vw, 28px);
  font-weight: 650;
  color: var(--ink);
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.recent { font-size: 13px; color: var(--muted); margin: 0; line-height: 1.65; }
.failures { padding-top: 18px; }
.failures h4 { margin: 0; font-size: 14px; font-weight: 600; color: var(--danger); }
.failures p { display: flex; justify-content: space-between; gap: 12px; margin: 10px 0 0; font-size: 13px; }
.failures span { overflow-wrap: anywhere; }
.failures b { white-space: nowrap; font-weight: 550; }
.worker { border-top: 1px solid var(--line); }
.worker summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 17px 0;
  list-style: none;
  color: var(--muted);
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
}
.worker summary::-webkit-details-marker { display: none; }
.worker summary:hover { color: var(--blue); }
.worker[open] summary svg { transform: rotate(180deg); }
.worker dl { margin: 0; display: grid; gap: 11px; }
.worker dl div { display: flex; justify-content: space-between; font-size: 13px; }
.worker dt { color: var(--muted); }
.worker dd { margin: 0; color: var(--ink); }
.reading .warn, .queue-counts .warn { color: #a55a05; }
.reading .danger, .queue-counts .danger { color: var(--danger); }
</style>
