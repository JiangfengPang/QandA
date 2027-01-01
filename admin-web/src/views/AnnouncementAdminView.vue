<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef, useTemplateRef, watch } from 'vue';
import { Eye, Megaphone, Pencil, Pin, PinOff, Plus, RefreshCw, Search, SearchX, Trash2 } from '@lucide/vue';
import { ElButton } from 'element-plus/es/components/button/index';
import { ElInput } from 'element-plus/es/components/input/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { ElPagination } from 'element-plus/es/components/pagination/index';
import { ElTable, ElTableColumn } from 'element-plus/es/components/table/index';
import { api } from '../api/request';
import PageHeader from '../components/admin/PageHeader.vue';
import { noticeDraft, noticePayload, type Notice } from '../components/notices/notice';
import { useNotices } from '../components/notices/useNotices';

const NoticeEditor = defineAsyncComponent(() => import('../components/notices/NoticeEditor.vue'));
const NoticePreview = defineAsyncComponent(() => import('../components/notices/NoticePreview.vue'));

const { page, size, search, keyword, data, busy, error, categories, applySearch, showLatest, load } = useNotices();
const panel = shallowRef<{ mode: 'edit'; row?: Notice } | { mode: 'preview'; row: Notice }>();
const updating = shallowRef(false);
const empty = computed(() => data.value?.meta.total === 0 && !keyword.value && !search.value.trim() && !error.value);
const pageTop = useTemplateRef('pageTop');

watch([page, size], () => pageTop.value?.scrollIntoView({ block: 'start' }));

function submitSearch(event: Event) {
  if (event instanceof KeyboardEvent && !event.isComposing) applySearch();
}

function preview(row: Notice) {
  if (!busy.value && !updating.value) panel.value = { mode: 'preview', row };
}

function published(firstPage: boolean) {
  panel.value = undefined;
  if (firstPage) showLatest();
  else void load();
}

async function update(row: Notice, action: 'pin' | 'delete') {
  if (updating.value || busy.value) return;
  const deleting = action === 'delete';
  const draft = noticeDraft(row);
  const pin = !draft.isPinned;
  if (deleting || pin) {
    const excerpt = row.title.length > 44 ? row.title.slice(0, 44) + '…' : row.title;
    try {
      await ElMessageBox.confirm(
        deleting ? '公告将从答题端移除，删除后无法恢复。' : '这篇公告将替换原置顶公告，未读用户会在答题端看到弹窗提醒。',
        (deleting ? '删除' : '置顶') + '「' + excerpt + '」？',
        {
          type: deleting ? 'warning' : 'info',
          confirmButtonText: deleting ? '确认删除' : '确认置顶',
          cancelButtonText: '取消',
          confirmButtonClass: deleting ? 'el-button--danger' : ''
        }
      );
    } catch { return; }
  }
  updating.value = true;
  try {
    const url = '/admin/announcements/' + row.id;
    if (deleting) await api.delete(url);
    else await api.put(url, noticePayload({ ...draft, isPinned: pin }, row));
    ElMessage.success(deleting ? '公告已删除' : pin ? '公告已置顶' : '已取消置顶');
    if (!deleting && pin && page.value !== 1) page.value = 1;
    else await load();
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : '操作失败，请重试');
  } finally {
    updating.value = false;
  }
}
</script>

<template>
  <section ref="pageTop" class="admin-page notice-page">
    <PageHeader title="公告管理" :count="data?.meta.total">
      <ElButton :disabled="busy || updating" @click="load"><RefreshCw :size="16" aria-hidden="true" />刷新</ElButton>
      <ElButton v-if="!empty" type="primary" :disabled="updating" @click="panel = { mode: 'edit' }">
        <Plus :size="17" aria-hidden="true" />新增公告
      </ElButton>
    </PageHeader>

    <div v-if="empty" class="notice-state start">
      <div class="notice-art" aria-hidden="true">
        <div class="sheet"><i /><i /><i /></div>
        <Megaphone :size="52" :stroke-width="1.6" />
      </div>
      <h2>还没有公告</h2>
      <p>发布题库更新、维护通知或活动消息，学生可以在答题端查看。</p>
      <ElButton type="primary" @click="panel = { mode: 'edit' }">
        <Plus :size="17" aria-hidden="true" />新增公告
      </ElButton>
    </div>

    <template v-else>
      <div class="notice-toolbar">
        <ElInput v-model="search" clearable placeholder="搜索标题、摘要、标签或发布者" aria-label="搜索公告"
          :disabled="updating" @keydown.enter="submitSearch">
          <template #prefix><Search :size="17" aria-hidden="true" /></template>
        </ElInput>
        <div v-if="data && !error" class="notice-summary" role="status">
          <span>{{ keyword ? '找到' : '已发布' }} <b>{{ data.summary.publishedCount.toLocaleString('zh-CN') }}</b> 篇</span>
          <span><Eye :size="16" aria-hidden="true" />累计阅读 <b>{{ data.summary.totalReadCount.toLocaleString('zh-CN') }}</b> 人次</span>
        </div>
      </div>
      <div v-if="error" class="notice-state" role="alert">
        <h2>公告加载失败</h2><p>{{ error }}</p>
        <ElButton @click="load">重新加载</ElButton>
      </div>
      <div v-else-if="!data" class="notice-state" role="status">正在加载公告…</div>
      <div v-else-if="!data.rows.length && !busy" class="notice-state">
        <SearchX :size="33" :stroke-width="1.5" aria-hidden="true" />
        <h2>没有匹配的公告</h2>
        <ElButton @click="search = ''">清空搜索</ElButton>
      </div>
      <template v-else>
        <ElTable :data="data.rows" row-key="id" class="notice-table" v-loading="busy || updating"
          :aria-busy="busy || updating" empty-text="正在加载公告…" @row-click="preview">
          <!-- @vue-generic {Notice} -->
          <ElTableColumn label="公告标题" min-width="235">
            <template #default="{ row }">
              <button class="notice-item" :title="row.title" :disabled="busy || updating"
                @click.stop="preview(row)">
                <span class="notice-headline">
                  <span v-if="row.isPinned || row.pinned" class="pinned"><Pin :size="13" aria-hidden="true" />置顶</span>
                  <strong>{{ row.title }}</strong>
                </span>
                <span class="excerpt">{{ row.summary }}</span>
              </button>
            </template>
          </ElTableColumn>
          <ElTableColumn label="标签" width="104">
            <template #default="{ row }"><span class="category" :title="row.categoryLabel">{{ row.categoryLabel }}</span></template>
          </ElTableColumn>
          <ElTableColumn label="阅读人数" width="90" align="center">
            <template #default="{ row }"><b>{{ row.readCount.toLocaleString('zh-CN') }}</b></template>
          </ElTableColumn>
          <ElTableColumn label="发布与更新" width="195">
            <template #default="{ row }">
              <div class="time">发布于 {{ row.publishedAt }}</div>
              <div v-if="row.publishedAt !== row.updatedAt" class="time changed">更新于 {{ row.updatedAt }}</div>
            </template>
          </ElTableColumn>
          <!-- @vue-generic {Notice} -->
          <ElTableColumn label="操作" width="200" align="right">
            <template #default="{ row }">
              <div class="notice-actions" @click.stop>
                <button :disabled="busy || updating" @click="panel = { mode: 'edit', row }">
                  <Pencil :size="15" aria-hidden="true" />编辑
                </button>
                <button :disabled="busy || updating" @click="update(row, 'pin')">
                  <template v-if="row.isPinned || row.pinned"><PinOff :size="15" aria-hidden="true" />取消置顶</template>
                  <template v-else><Pin :size="15" aria-hidden="true" />置顶</template>
                </button>
                <button class="danger" title="删除公告" aria-label="删除公告" :disabled="busy || updating" @click="update(row, 'delete')">
                  <Trash2 :size="16" aria-hidden="true" />
                </button>
              </div>
            </template>
          </ElTableColumn>
        </ElTable>
        <ElPagination v-if="data.meta.total > 20" v-model:current-page="page" v-model:page-size="size" class="notice-pages"
          layout="total, sizes, prev, pager, next" :page-sizes="[20, 50, 100]" :total="data.meta.total"
          :disabled="busy || updating" />
      </template>
    </template>

    <NoticeEditor v-if="panel?.mode === 'edit'" :original="panel.row" :categories="categories"
      @close="panel = undefined" @published="published" />
    <NoticePreview v-else-if="panel?.mode === 'preview'" :notice="panel.row"
      @edit="panel = { mode: 'edit', row: panel.row }" @close="panel = undefined" />
  </section>
</template>

<style scoped>
.notice-page { scroll-margin-block-start: 26px; }
.notice-toolbar, .notice-summary, .notice-summary span, .notice-headline, .pinned, .notice-actions, .notice-actions button {
  display: flex;
  align-items: center;
}
.notice-toolbar { justify-content: space-between; gap: 16px; margin-bottom: 18px; }
.notice-toolbar .el-input { width: min(345px, 50%); }
.notice-summary { gap: 18px; font-size: 13px; color: var(--muted); }
.notice-summary span { gap: 5px; }
.notice-summary b, .notice-table b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; }
.notice-table :deep(.el-table__row) { cursor: pointer; }
.notice-item, .notice-actions button {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  font: inherit;
}
.notice-item {
  display: block;
  text-align: left;
  width: 100%;
  line-height: 1.55;
}
.notice-headline { gap: 8px; }
.notice-headline strong { font-weight: 570; }
.notice-headline strong, .excerpt, .category { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pinned {
  flex: none;
  gap: 3px;
  font-size: 12px;
  font-weight: 550;
  color: #ae6011;
}
.excerpt { display: block; font-size: 12px; color: var(--muted); margin-top: 3px; }
.notice-item:hover strong { color: var(--blue); }
.category {
  display: inline-block;
  max-width: 100%;
  vertical-align: middle;
  color: #405a88;
  background: #eef3fb;
  border-radius: 5px;
  font-size: 12px;
  padding-inline: 8px;
}
.time { font-variant-numeric: tabular-nums; font-size: 13px; color: #445672; }
.changed { color: var(--muted); font-size: 12px; }
.notice-actions { gap: 3px; justify-content: flex-end; }
.notice-actions button {
  height: 32px;
  padding-inline: 7px;
  gap: 5px;
  font-size: 13px;
  color: #465c7d;
  border-radius: 6px;
  white-space: nowrap;
}
.notice-actions button:nth-child(2) { width: 86px; }
.notice-actions .danger { color: var(--muted); }
.notice-actions button:hover { background: var(--soft); color: var(--blue); }
.notice-actions .danger:hover { background: #fff0ef; color: var(--danger); }
.notice-pages { margin-top: 20px; justify-content: flex-end; }
.notice-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 38dvh;
  color: var(--muted);
}
.notice-state.start { min-height: 62dvh; border-top: 1px solid var(--line); }
.notice-state h2 { margin: 4px 0 0; font-size: 19px; font-weight: 620; color: var(--ink); }
.notice-state p { margin: 0 0 6px; font-size: 14px; }
.notice-art {
  position: relative;
  width: 144px;
  height: 112px;
  margin-bottom: 6px;
  color: var(--blue);
}
.sheet {
  position: absolute;
  inset: 8px 38px 10px 31px;
  border: 1.5px solid #a4bdf2;
  background: #fafcff;
  border-radius: 9px;
  transform: rotate(-11deg);
  box-shadow: -6px 5px 0 #e1eaff;
  padding: 17px 12px;
}
.sheet i { display: block; height: 4px; margin-bottom: 9px; border-radius: 3px; background: #d5e2fd; }
.sheet i:first-child { width: 27px; background: #86acf5; height: 6px; margin-bottom: 13px; }
.sheet i:last-child { width: 36px; }
.notice-art svg {
  position: absolute;
  right: 12px;
  bottom: 4px;
  fill: #e0ebff;
}
</style>
