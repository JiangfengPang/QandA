<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
  watch
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, ChevronDown, ChevronRight, Folder, FolderPlus, LibraryBig, Pencil, Plus, Upload } from '@lucide/vue';
import { ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus/es/components/dropdown/index';
import { ElDrawer } from 'element-plus/es/components/drawer/index';
import { ElMessage } from 'element-plus/es/components/message/index';
import WorkspaceHeader from '../components/workspace/WorkspaceHeader.vue';
import BankDirectory from '../components/workspace/BankDirectory.vue';
import DirectoryDivider from '../components/workspace/DirectoryDivider.vue';
import QuestionList from '../components/workspace/QuestionList.vue';
import QuestionKind from '../components/workspace/QuestionKind.vue';
import SubjectBanks from '../components/workspace/SubjectBanks.vue';
import { useWorkspace } from '../components/workspace/useWorkspace';
import { questionTypes, type QuestionType, type BankNode, type QuestionRow, type SubjectNode } from '../components/workspace/types';
import '../components/workspace/workspace.css';

const QuestionEditor = defineAsyncComponent(() => import('../components/workspace/QuestionEditor.vue'));
const ResourceEditor = defineAsyncComponent(() => import('../components/workspace/ResourceEditor.vue'));
const ImportDialog = defineAsyncComponent(() => import('../components/workspace/ImportDialog.vue'));
type Dialog =
  | { kind: 'question'; bank: BankNode; subject: SubjectNode; question?: QuestionRow; startType?: QuestionType }
  | { kind: 'subject'; subject?: SubjectNode }
  | { kind: 'bank'; subject: SubjectNode; bank?: BankNode }
  | { kind: 'import' };

const { subject, bank, subjects, loading, error, revision, locate, refresh } = useWorkspace();
const dialog = shallowRef<Dialog>();
const route = useRoute();
const router = useRouter();
const searchTerm = computed(() => typeof route.query.q === 'string' ? route.query.q : '');
const searchType = computed(() => typeof route.query.kind === 'string' && Object.hasOwn(questionTypes, route.query.kind) ? route.query.kind : '');
const globalSearch = shallowRef(Boolean(searchTerm.value || searchType.value));
const allQuestions = useTemplateRef('allQuestions');
const bankQuestions = useTemplateRef('bankQuestions');
const small = window.matchMedia('(max-width:900px)');
const mobile = shallowRef(small.matches);
const drawer = shallowRef(false);
const directory = shallowRef(true);
const directoryWidth = shallowRef<number>();
const current = computed(() => bank.value || subject.value);
watch(
  () => route.fullPath,
  () => {
    // The editor guards have already approved this history navigation.
    dialog.value = undefined;
    globalSearch.value = Boolean(searchTerm.value || searchType.value);
  }
);
const directoryProps = computed(() => ({
  subjects: subjects.value,
  subjectId: subject.value?.id,
  bankId: bank.value?.id,
  loading: loading.value,
  error: error.value
}));
const directoryEvents = {
  select,
  refresh: () => refresh(),
  'create-subject': () => open({ kind: 'subject' }),
  'edit-subject': (id: string) => open({ kind: 'subject', subject: subjects.value.find((s) => s.id === id) }),
  'create-bank': manageBank,
  'edit-bank': manageBank
};

function resize() {
  mobile.value = small.matches;
  drawer.value = false;
}
function open(value: Dialog) {
  drawer.value = false;
  dialog.value = value;
}
function manageBank(subjectId: string, bankId?: string) {
  const owner = subjects.value.find((s) => s.id === subjectId);
  if (owner) open({ kind: 'bank', subject: owner, bank: owner.banks.find((b) => b.id === bankId) });
}
function editQuestion(question?: QuestionRow, startType?: QuestionType) {
  const owner = question ? subjects.value.find((s) => s.id === question.bank.subjectId) : subject.value;
  const destination = question ? owner?.banks.find((b) => b.id === question.bankId) : bank.value;
  if (!owner || !destination) {
    ElMessage.warning('题库目录已变化，请刷新后重试');
    return;
  }
  open({ kind: 'question', bank: destination, subject: owner, question, startType });
}
function select(subjectId: string, bankId?: string) {
  globalSearch.value = drawer.value = false;
  locate({ subjectId, bankId }, true, true);
}
async function saved(subjectId?: string, bankId?: string) {
  const createdIn = dialog.value?.kind === 'question' && !dialog.value.question ? dialog.value.bank.id : undefined;
  dialog.value = undefined;
  if (subjectId) globalSearch.value = false;
  await refresh(subjectId ? { subjectId, bankId } : undefined);
  if (bank.value && createdIn === bank.value.id && !error.value)
    bankQuestions.value?.revealLast(bank.value.questionCount);
}
function exitSearch() {
  globalSearch.value = false;
  if (searchTerm.value || searchType.value) {
    void router.replace({ query: { subjectId: subject.value?.id, bankId: bank.value?.id } });
  }
}
async function search() {
  globalSearch.value = true;
  await nextTick();
  allQuestions.value?.focus();
}
function shortcuts(event: KeyboardEvent) {
  if (dialog.value || drawer.value || document.querySelector('.el-message-box')) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    void search();
  } else if (event.key === 'Escape' && globalSearch.value && !event.defaultPrevented) {
    exitSearch();
  }
}
onMounted(() => {
  small.addEventListener('change', resize);
  window.addEventListener('keydown', shortcuts);
});
onBeforeUnmount(() => {
  small.removeEventListener('change', resize);
  window.removeEventListener('keydown', shortcuts);
});
</script>

<template>
  <div
    class="desk"
    :class="{ collapsed: !directory }"
    :style="{ '--directory-width': directoryWidth ? directoryWidth + 'px' : undefined }"
  >
    <WorkspaceHeader
      :loading="loading"
      :show-directory="mobile ? drawer : directory"
      @search="search"
      @refresh="refresh()"
      @toggle="mobile ? (drawer = !drawer) : (directory = !directory)"
    />
    <ElDrawer
      v-if="mobile"
      v-model="drawer"
      direction="ltr"
      size="min(315px, 88vw)"
      class="desk-drawer"
      :with-header="false"
      title="题库目录"
      append-to-body
    >
      <BankDirectory v-bind="directoryProps" v-on="directoryEvents" />
    </ElDrawer>
    <aside v-else v-show="directory" class="desk-directory" :inert="loading && !revision">
      <BankDirectory v-bind="directoryProps" v-on="directoryEvents" />
      <DirectoryDivider @width="directoryWidth = $event" />
    </aside>

    <section v-if="globalSearch" class="desk-content">
      <div class="desk-context">
        <div>
          <button class="desk-return" @click="exitSearch"><ArrowLeft :size="16" />返回工作台</button>
          <h2>全库搜索</h2>
        </div>
      </div>
      <div v-if="!revision && loading" class="desk-state" role="status">正在加载题库…</div>
      <QuestionList
        v-else
        ref="allQuestions"
        :key="JSON.stringify([searchTerm, searchType])"
        :initial-keyword="searchTerm"
        :initial-type="searchType"
        :revision="revision"
        @edit="editQuestion"
        @select="select"
        @changed="saved()"
      />
    </section>
    <section v-show="!globalSearch" class="desk-content">
      <div v-if="error" class="desk-state" role="alert">
        {{ error }}<button class="desk-btn" @click="refresh()">重新加载目录</button>
      </div>
      <template v-else-if="subject && current">
        <div class="desk-context">
          <div class="desk-info">
            <button v-if="bank" class="desk-return" :title="subject.name" @click="select(subject.id)">
              <Folder :size="15" :style="{ color: subject.color || undefined }" /><span>{{ subject.name }}</span
              ><ChevronRight :size="14" />题库
            </button>
            <div v-else class="desk-return">
              <Folder :size="15" :style="{ color: subject.color || undefined }" />科目管理
            </div>
            <div class="desk-title">
              <h2 :title="current.name">{{ current.name }}</h2>
              <button
                class="desk-icon"
                :title="bank ? '编辑题库' : '编辑科目'"
                :aria-label="bank ? '编辑题库' : '编辑科目'"
                @click="bank ? manageBank(subject.id, bank.id) : open({ kind: 'subject', subject })"
              >
                <Pencil :size="16" />
              </button>
              <span class="desk-active" :class="{ off: !subject.isActive || !current.isActive }">
                {{ bank && !subject.isActive ? '科目已停用' : current.isActive ? '已启用' : '已停用' }}
              </span>
              <span class="desk-total">{{
                bank ? bank.questionCount + ' 道题' : subject.banks.length + ' 个题库'
              }}</span>
            </div>
          </div>
          <div class="desk-actions">
            <button class="desk-btn" @click="open({ kind: 'import' })"><Upload :size="16" />导入题目</button>
            <div v-if="bank" class="add-question">
              <button class="desk-btn primary" @click="editQuestion()"><Plus :size="18" />新增题目</button>
              <ElDropdown trigger="click" placement="bottom-end" :show-arrow="false">
                <button class="desk-btn primary by-kind" aria-label="按题型新增" title="按题型新增"><ChevronDown :size="15" /></button>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem v-for="(_, key) in questionTypes" :key="key" @click="editQuestion(undefined, key)">
                      <QuestionKind :type="key" />
                    </ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
            </div>
            <button v-else class="desk-btn primary" @click="manageBank(subject.id)"><Plus :size="18" />新增题库</button>
          </div>
        </div>
        <QuestionList
          v-if="bank"
          ref="bankQuestions"
          :key="bank.id"
          :bank-id="bank.id"
          :revision="revision"
          @edit="editQuestion"
          @create="editQuestion()"
          @changed="saved()"
        />
        <SubjectBanks
          v-else
          :key="subject.id"
          :subject="subject"
          @select="select"
          @edit="manageBank"
          @create="manageBank(subject.id)"
        />
      </template>
      <div v-else-if="loading" class="desk-state">正在加载题库…</div>
      <div v-else class="desk-state">
        <LibraryBig :size="44" />
        <h2>创建第一个科目</h2>
        <span>在科目下建立题库，或直接导入 JSON 文件。</span>
        <div class="desk-actions">
          <button class="desk-btn" @click="open({ kind: 'import' })"><Upload :size="16" />导入题目</button>
          <button class="desk-btn primary" @click="open({ kind: 'subject' })">
            <FolderPlus :size="16" />新增科目
          </button>
        </div>
      </div>
    </section>
  </div>
  <QuestionEditor
    v-if="dialog?.kind === 'question'"
    :subject="dialog.subject"
    :bank="dialog.bank"
    :question="dialog.question"
    :start-type="dialog.startType"
    @close="dialog = undefined"
    @saved="saved()"
  />
  <ImportDialog
    v-else-if="dialog?.kind === 'import'"
    :subjects="subjects"
    :subject="subject"
    :bank="bank"
    @close="dialog = undefined"
    @imported="saved"
  />
  <ResourceEditor
    v-else-if="dialog"
    :kind="dialog.kind"
    :subject="dialog.subject"
    :bank="dialog.kind === 'bank' ? dialog.bank : undefined"
    @close="dialog = undefined"
    @saved="saved"
  />
</template>
