<template>
  <section class="practice-room">
    <div v-if="loading" class="run-empty">
      <van-loading type="spinner">正在加载题目…</van-loading>
    </div>
    <div v-else-if="!currentQuestion" class="run-empty">
      <h2>{{ loadFailed ? '题目加载失败' : '暂无可练习的题目' }}</h2>
      <button v-if="loadFailed" class="study-button study-button--primary" @click="loadPractice">重新加载</button>
      <button class="study-button" @click="returnToLibrary">返回</button>
    </div>
    <PracticeSummary v-else-if="showSummary" :title="quizTitle" :stats="stats"
      :perfect="perfectChapter" :sound="chapterSound" :font-class="questionFontClass"
      :questions="questions" :records="quizSessionRecords" :short-answers="reviewedShortAnswers" :pending="processingResults"
      @back="returnToLibrary" @retry="retryMistakes" @resume="resumeUnanswered">
      <template #feedback="{ question, record }">
        <AnswerFeedback :correct="record.correct" :type="question.type" :selected="record.userAnswer"
          :answer="record.answer" :user-summary="answerKeySummary(question, record.userAnswer)"
          :parts="officialAnswerSpeechParts(question, record.answer)"
          :explanation="record.explanation" show-detail />
      </template>
    </PracticeSummary>

    <div v-else class="run-screen">
      <header class="run-top">
        <div class="run-toolbar">
          <button class="run-back" aria-label="返回" @click="returnToLibrary"><ArrowLeft :size="21" /></button>
          <div class="run-breadcrumb">
            <span v-if="bank?.subjectName">{{ bank.subjectName }}</span>
            <ChevronRight v-if="bank?.subjectName" :size="16" />
            <h1 :title="quizTitle">{{ retrying ? '本轮错题重练' : bank?.name || '答题练习' }}</h1>
          </div>
          <PracticePace v-if="stats.total && !isShortQuestion" :model-value="advanceDelay" :saving="savingDelay !== null" @update:model-value="saveAdvanceDelay" @pause="clearCorrectAnswerAutoAdvanceTimer" />
          <button class="run-finish" :disabled="sessionSubmitting" @click="finishQuiz">
            {{ stats.total ? '结束练习' : '结束阅读' }}
          </button>
        </div>
        <div v-if="isCompactPracticeViewport || !showQuestionOverviewFeature" class="run-meter">
          <template v-if="stats.total">
            <span>{{ stats.shortCount ? '已完成' : '已答' }} <b>{{ stats.answered }}</b> / {{ stats.total }}</span>
            <progress aria-label="答题进度" :value="stats.answered" :max="stats.total" />
          </template>
          <span v-else>文档 {{ currentProgressNumber }} / {{ totalProgressCount }}</span>
          <button v-if="showQuestionOverviewFeature" class="qx-mobile-overview-btn" aria-label="答题卡"
            @click="openOverview"><Grid2x2 :size="16" /> 答题卡</button>
        </div>
      </header>
      <div class="run-layout" :class="{ 'has-sheet': showQuestionOverviewFeature && !isCompactPracticeViewport }">
        <div class="run-work">
          <div ref="quizMainRef" class="run-scroll" @touchstart.passive="handleTouchStart" @touchend.passive="handleTouchEnd"
            @wheel.passive="clearCorrectAnswerAutoAdvanceTimer" @touchmove.passive="clearCorrectAnswerAutoAdvanceTimer">
            <article class="run-question" :class="questionFontClass" :aria-label="'第 ' + currentProgressNumber + ' 题'">
              <header class="run-meta">
                <div class="run-ordinal" aria-live="polite" aria-atomic="true">
                  <strong>{{ String(currentProgressNumber).padStart(2, '0') }}</strong>
                  <span>/</span>{{ totalProgressCount }}
                </div>
                <span class="run-type">{{ currentQuestionTypeBadge }}</span>
                <span v-if="isSubjectPractice && currentUnitProgress" class="run-unit">
                  本单元 {{ currentUnitProgress.current }} / {{ currentUnitProgress.total }}
                </span>
                <button class="run-favorite" :class="{ active: currentQuestion.favorite }"
                  :disabled="currentFavoriteSubmitting" :aria-pressed="!!currentQuestion.favorite"
                  :aria-label="currentQuestion.favorite ? '取消收藏本题' : '收藏本题'" @click="toggleFavorite">
                  <Star :size="18" :fill="currentQuestion.favorite ? 'currentColor' : 'none'" />
                  <span>{{ currentQuestion.favorite ? '已收藏' : '收藏' }}</span>
                </button>
              </header>
              <TutorButton :question="currentQuestion" :answered="submitted || (isShortQuestion && !needsReference)"
                :selected="submitted ? currentUserAnswerSummary : isShortQuestion ? reviewedShortAnswers[currentQuestion.id] : undefined"
                :correct="lastResult?.correct" @pause="clearCorrectAnswerAutoAdvanceTimer" />
              <template v-if="isPythonQuestion">
                <PythonMarkdown v-if="questionStemText" preview-images class="run-stem qx-question-title" :markdown="questionStemText" />
                <PythonMarkdown v-if="pythonAnswerMarkdown" preview-images class="run-document" :markdown="pythonAnswerMarkdown" />
                <p v-else>暂无文档内容。</p>
              </template>
              <template v-else>
                <h2 v-if="questionStemText" class="run-stem qx-question-title">{{ questionStemText }}</h2>
                <template v-if="isReadingQuestion">
                  <section :key="displayProgress.group?.key" class="run-reading" aria-label="阅读原文">
                    <button :aria-expanded="passageExpanded" @click="passageExpanded = !passageExpanded">
                      <BookOpen :size="17" /> 阅读原文
                      <span>{{ passageExpanded ? '收起' : '展开' }}</span>
                      <ChevronDown :size="16" />
                    </button>
                    <div v-show="passageExpanded" class="run-passage" tabindex="0">
                      <PythonMarkdown v-if="readingPassageText" preview-images :markdown="readingPassageText" />
                      <p v-else>本题暂未录入阅读原文。</p>
                    </div>
                  </section>
                  <h3 class="run-subquestion">
                    <span>小题 {{ readingSubQuestionProgress.current }} / {{ readingSubQuestionProgress.total }}</span>
                    {{ readingQuestionText }}
                  </h3>
                </template>
                <ShortAnswer v-if="isShortQuestion" :key="currentQuestion.id" v-model="textAnswer"
                  :reference="currentQuestion.answer[0]" :explanation="currentQuestion.explanation"
                  :response="reviewedShortAnswers[currentQuestion.id]" @update:model-value="updateDraft([$event])" />
                <div v-else-if="isFillQuestion" class="run-fill">
                  <template v-if="isMultiFillQuestion">
                    <label v-for="(blank, index) in currentFillBlanks" :key="blank.id || index" :for="fillInputId(index)">
                      {{ fillBlankLabel(blank, index) }}
                      <input :id="fillInputId(index)" v-model="fillAnswers[index]" :disabled="submitted"
                        maxlength="5000" autocomplete="off" :placeholder="blank.prompt || '输入答案'"
                        @input="updateFillDraft" @keydown.enter.prevent="!$event.isComposing && handleFillEnter(index)" />
                    </label>
                  </template>
                  <label v-else for="fillAnswer">你的答案
                    <input id="fillAnswer" v-model="textAnswer" :disabled="submitted" maxlength="5000" autocomplete="off"
                      placeholder="输入答案，按回车确认" @input="updateFillDraft"
                      @keydown.enter.prevent="!$event.isComposing && submitAnswer()" />
                  </label>
                </div>
                <AnswerOptions v-else :key="currentQuestion.id" :options="currentOptions" :type="currentQuestion.type"
                  :selected="selectedAnswers" :answer="answer" :submitted="submitted" :haptics="preferences.answerHaptics" @choose="confirmOption" />
                <p v-if="answerTip" role="alert" class="run-error">{{ answerTip }}</p>
              </template>

              <Teleport defer to="#run-touch-actions" :disabled="!isCompactPracticeViewport">
                <footer class="run-actions">
                  <button class="study-button run-prev" :disabled="!canGoPrevious" @click="prevQuestion">
                    <ArrowLeft :size="17" /> 上一题
                  </button>
                  <AnswerControl :haptics="preferences.answerHaptics && (needsManualConfirm || needsReference)"
                    class="study-button study-button--primary run-primary" :disabled="primaryActionDisabled || sessionSubmitting"
                    :style="{ '--advance-duration': advanceDelay + 's' }" :class="{ advancing: advancePending }" @activate="handlePrimaryQuizAction">
                    {{ primaryActionText }}
                    <BookOpen v-if="needsReference" :size="17" />
                    <Check v-else-if="needsManualConfirm || currentIndex === questions.length - 1" :size="17" />
                    <ArrowRight v-else :size="17" />
                  </AnswerControl>
                  <button v-if="advancePending" class="run-pause" @click="clearCorrectAnswerAutoAdvanceTimer">
                    <Pause :size="15" /> 暂停<span>自动切题</span>
                  </button>
                  <button v-else-if="(needsManualConfirm || needsReference) && currentIndex < questions.length - 1" class="run-skip" @click="nextQuestion">跳过</button>
                  <p v-if="isMultipleQuestion && !submitted" class="run-guidance">
                    {{ selectedAnswers.length ? '已选 ' + selectedAnswers.length + ' 项，确认后查看结果' : '可选择多项，选好后确认答案' }}
                  </p>
                </footer>
              </Teleport>
              <div v-if="submitted && !isPythonQuestion" ref="feedbackRef" @pointerdown="clearCorrectAnswerAutoAdvanceTimer"
                @focusin="clearCorrectAnswerAutoAdvanceTimer">
                <AnswerFeedback :correct="!!lastResult?.correct" :type="currentQuestion.type" :selected="selectedAnswers"
                  :answer="answer" :parts="currentOfficialAnswerParts" :user-summary="currentUserAnswerSummary"
                  :explanation="explanation" :show-detail="showAnswerDetail" @reveal="revealExplanation"
                  @detail-ready="bringFeedbackIntoView" />
              </div>
            </article>
          </div>
          <div id="run-touch-actions"></div>
        </div>

        <PracticeOverview v-if="shouldRenderQuizOverview" :key="String(isCompactPracticeViewport)"
          :compact="isCompactPracticeViewport" :questions="questions" :current="currentIndex"
          :records="quizSessionRecords" :short-answers="reviewedShortAnswers" :drafts="drafts" :stats="stats" :subject="isSubjectPractice"
          :random="practiceOrder === 'random'" @close="quizOverviewOpen = false" @jump="jumpToQuestion" />
      </div>
    </div>

    <PracticeExitDialog :show="!!exitIntent" :intent="exitIntent || 'leave'" :answered="stats.answered"
      :unanswered="stats.unanswered.length" :has-short="stats.shortCount > 0" :drafts="draftCount" :busy="sessionSubmitting || finishing"
      :can-save="!!practiceResumeKey && !!(stats.answered || draftCount)" :error="exitError"
      @continue="dismissExit" @locate="locateUnanswered" @save="saveAndLeave" @submit="completePractice" />

    <van-dialog v-model:show="showPracticeResumeChoiceDialog" title="继续上次练习？"
      :show-confirm-button="false" :close-on-click-overlay="false" :close-on-popstate="false">
      <div class="run-resume">
        <p v-if="stats.total">{{ stats.shortCount ? '已完成' : '已答' }} {{ stats.answered }} / {{ stats.total }} 题<span v-if="draftCount">，{{ draftCount }} 题待确认</span>。</p>
        <p v-else>上次读到第 {{ resumePosition }} 篇，共 {{ questions.length }} 篇。</p>
        <button class="study-button study-button--primary" @click="choosePracticeResumeRestore('continue')">继续练习</button>
        <button class="study-button" @click="choosePracticeResumeRestore('clear')">清除进度</button>
      </div>
    </van-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { showToast } from 'vant';
import { ApiError, api } from '../api/request';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, Grid2x2, Pause, Star } from '@lucide/vue';
import TutorButton from '../components/practice/TutorButton.vue';
import AnswerControl from '../components/practice/AnswerControl.vue';
import AnswerOptions from '../components/practice/AnswerOptions.vue';
import ShortAnswer from '../components/practice/ShortAnswer.vue';
import AnswerFeedback from '../components/practice/AnswerFeedback.vue';
import PracticeOverview from '../components/practice/PracticeOverview.vue';
import PracticeExitDialog from '../components/practice/PracticeExitDialog.vue';
import PracticeSummary from '../components/practice/PracticeSummary.vue';
import PracticePace from '../components/practice/PracticePace.vue';
import { answerHaptics } from '../utils/answerHaptics';
import { prepareChapterSound, type ChapterSound } from '../utils/chapterSound';
import { isPerfectChapter, practiceRunStats, readDrafts, writeDrafts, type PracticeDrafts, type ReviewedShortAnswers } from '../utils/practiceRun';
import { useAuthStore } from '../stores/auth';
import { useVisualViewportHeight } from '../composables/useVisualViewportHeight';
import { isAnswerCorrect, isFillAnswerCorrect, normalizeAnswer } from '../utils/answer';
import { documentMarkdown, judgeAnswerKey, normalizeOptions, optionKeyDisplay, questionTypeBadge } from '../utils/question';
import {
  canGoToPreviousQuestion,
  getQuestionDisplayProgress,
  getReadingSubQuestionProgress,
  getUnitQueueProgress,
} from '../utils/practiceProgress';
import { canAutoAdvanceAfterCorrectAnswer, needsManualAnswerConfirm } from '../utils/practiceInteraction';
import { speechItemsForQuestion, type SpeechItem } from '../utils/pronunciation';
import {
  applyPracticeResumeSnapshotQuestionOrder,
  applySavedPracticeQuestionOrder,
  buildPracticeResumeKey,
  clearPracticeResume,
  isPracticeResumeSnapshotComplete,
  newerPracticeResume,
  practiceResumeSessionRecordsFromSnapshot,
  practiceResumeShortAnswersFromSnapshot,
  practiceResumeUpdatedAt,
  readPracticeResume,
  resolvePracticeResumeRestoreIndex,
  savePracticeResume,
  shouldAskToRestorePracticeResume,
  shouldClearPracticeResumeOnExit,
  shouldSavePracticeResumeSnapshot,
  writePracticeResumeSnapshot
} from '../utils/practiceResume';
import {
  clearRemotePracticeResume,
  createRemotePracticeResumeSaveController,
  fetchRemotePracticeResume,
} from '../utils/practiceResumeRemote';
import {
  dedupePendingAnswerRecords,
  enqueuePendingAnswer,
  nextPendingRetryDelayMs,
  removePendingAnswer,
  readPendingAnswerQueue,
  resetAuthFailedPendingAnswers,
  selectDuePendingAnswers,
  selectPendingAnswersByPracticeSession,
  summarizePendingAnswerQueue,
  updatePendingAnswer,
  type PendingAnswerRecord
} from '../utils/pendingAnswerQueue';
import {
  syncPendingAnswerSessions,
  createPendingAnswerClientSubmissionId,
  groupPendingAnswerRecordsByPracticeSession,
  postPendingAnswerSessionKeepalive,
  type PendingAnswerSyncResult
} from '../utils/pendingAnswerSync';
import type { PracticeSessionRecord } from '../types/practice';
import '../styles/practice-room.css';

const PythonMarkdown = defineAsyncComponent(() => import('../components/PythonMarkdown.vue'));

type FillBlankDefinition = {
  id: string;
  label: string;
  prompt: string;
  answer: string[];
};

type AnswerSpeechPart = {
  key: string;
  prefix: string;
  value: string;
  speechItems: SpeechItem[];
};

type PendingAnswerSyncStatus = PendingAnswerRecord['status'] | 'synced';
type PracticeResumeRestoreChoice = 'continue' | 'clear';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const bank = ref<any>(null);
const questions = ref<any[]>([]);
const currentIndex = ref(0);
const loading = ref(true);
const submitted = ref(false);
const selectedAnswers = ref<string[]>([]);
const textAnswer = ref('');
const fillAnswers = ref<string[]>([]);
const answer = ref<string[]>([]);
const explanation = ref('');
const answerTip = ref('');
const lastResult = ref<{ correct: boolean } | null>(null);
const quizOverviewOpen = ref(false);
const quizMainRef = ref<HTMLElement | null>(null);
const feedbackRef = ref<HTMLElement | null>(null);
const explanationRevealed = ref(false);
const passageExpanded = ref(true);
const showPracticeResumeChoiceDialog = ref(false);
const resumePosition = ref(1);
const loadFailed = ref(false);
const showSummary = ref(false);
const retrying = ref(false);
const processingResults = ref(false);
const exitIntent = ref<'leave' | 'finish' | null>(null);
const exitError = ref('');
const finishing = ref(false);
const drafts = ref<PracticeDrafts>({});
const draftCount = computed(() => Object.keys(drafts.value).length);
type AdvanceDelay = 0 | 1 | 1.5 | 2 | 5;
const savingDelay = ref<AdvanceDelay | null>(null);
const advanceDelay = computed(() => {
  const prefs = auth.user?.preferences;
  return savingDelay.value ?? (prefs?.autoAdvanceOnCorrect === false ? 0 : prefs?.autoAdvanceSeconds ?? 2);
});

async function saveAdvanceDelay(seconds: AdvanceDelay) {
  if (savingDelay.value !== null || seconds === advanceDelay.value) return;
  savingDelay.value = seconds;
  try {
    await auth.updatePreferences(seconds === 0
      ? { autoAdvanceOnCorrect: false }
      : { autoAdvanceOnCorrect: true, autoAdvanceSeconds: seconds });
  } catch {
    showToast({ type: 'fail', message: '切题设置保存失败，请重试' });
  } finally {
    savingDelay.value = null;
  }
}
const advancePending = ref(false);
let followFeedback = false;
let resolveLeave: ((leave: boolean) => void) | null = null;
let bypassExit = false;
let disposed = false;
const COMPACT_PRACTICE_VIEWPORT_QUERY = '(max-width: 980px), (hover: none) and (pointer: coarse) and (max-device-width: 600px)';
const isCompactPracticeViewport = ref(
  typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia(COMPACT_PRACTICE_VIEWPORT_QUERY).matches
);
const touchStartX = ref(0);
const touchStartY = ref(0);
const touchStartTime = ref(0);
const touchStartInHorizontalScroller = ref(false);
const quizSessionRecords = ref<Record<string, PracticeSessionRecord>>({});
const reviewedShortAnswers = ref<ReviewedShortAnswers>({});
const practiceSessionId = ref('');
const sessionSubmitting = ref(false);
const sessionSubmitted = ref(false);
const favoriteSubmittingByQuestionId = ref<Record<string, boolean>>({});
const MAX_RECORDED_ANSWER_SECONDS = 30 * 60;
const PENDING_ANSWER_SYNC_BATCH_SIZE = 20;
const questionVisibleStartedAt = ref(Date.now());
const questionActiveElapsedMs = ref(0);
let practiceViewportMediaQuery: MediaQueryList | null = null;
let pendingAnswerSyncRunning = false;
let pendingAnswerRetryTimer: ReturnType<typeof setTimeout> | null = null;
let lastKeepaliveSessionSubmitAt = 0;
let correctAnswerAutoAdvanceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPracticeResumeChoiceResolve: ((choice: PracticeResumeRestoreChoice) => void) | null = null;
let practiceResumeReady = false;
const answerSubmitLocks = new Set<string>();
const elapsedBeforeSwitch = new Map<string, number>();

const currentQuestion = computed(() => questions.value[currentIndex.value] || null);
const currentFavoriteSubmitting = computed(() => {
  const questionId = String(currentQuestion.value?.id || '');
  return questionId ? Boolean(favoriteSubmittingByQuestionId.value[questionId]) : false;
});
const currentOptions = computed(() => normalizeOptions(currentQuestion.value?.options || []));
const isMultipleQuestion = computed(() => currentQuestion.value?.type === 'multiple');
const currentQuestionTypeBadge = computed(() => questionTypeBadge(currentQuestion.value));
const isFillQuestion = computed(() => currentQuestion.value?.type === 'fill');
const isShortQuestion = computed(() => currentQuestion.value?.type === 'short');
const needsReference = computed(() => isShortQuestion.value && reviewedShortAnswers.value[currentQuestion.value.id] === undefined);
const isPythonQuestion = computed(() => currentQuestion.value?.type === 'python');
const isReadingQuestion = computed(() => currentQuestion.value?.type === 'reading');
const questionStemText = computed(() => String(currentQuestion.value?.question || currentQuestion.value?.stem || '').trim());
const readingPassageText = computed(() => String(currentQuestion.value?.readingPassage || '').trim());
const readingQuestionText = computed(() => String(currentQuestion.value?.readingQuestion || '').trim());
const currentFillBlanks = computed(() => fillBlankDefinitions(currentQuestion.value));
const isMultiFillQuestion = computed(() => currentFillBlanks.value.length > 1);
const pythonAnswerMarkdown = computed(() => documentMarkdown(currentQuestion.value));
const needsManualConfirm = computed(() => needsManualAnswerConfirm(currentQuestion.value?.type, submitted.value));
const primaryActionText = computed(() => {
  if (needsReference.value) return '查看参考答案';
  if (needsManualConfirm.value) return '确认答案';
  if (currentIndex.value === questions.value.length - 1) return stats.value.total ? '完成练习' : '完成阅读';
  return questions.value[currentIndex.value + 1]?.type === 'python' ? '下一篇' : '下一题';
});
const primaryActionDisabled = computed(() => {
  if (!needsManualConfirm.value) return false;
  if (isFillQuestion.value) return !fillUserAnswerValues(currentQuestion.value).every((item) => String(item || '').trim());
  return selectedAnswers.value.length === 0;
});
const displayProgress = computed(() => getQuestionDisplayProgress(questions.value, currentIndex.value));
const currentProgressNumber = computed(() => displayProgress.value.current);
const totalProgressCount = computed(() => displayProgress.value.total);
const readingSubQuestionProgress = computed(() => getReadingSubQuestionProgress(questions.value, currentIndex.value));
const canGoPrevious = computed(() => canGoToPreviousQuestion(currentIndex.value));
const currentUnitProgress = computed(() => getUnitQueueProgress(questions.value, currentIndex.value));
const stats = computed(() => practiceRunStats(questions.value, quizSessionRecords.value, reviewedShortAnswers.value));
const currentOfficialAnswerParts = computed(() => officialAnswerSpeechParts(currentQuestion.value, getOfficialAnswer(currentQuestion.value)));
const currentUserAnswerSummary = computed(() => {
  const question = currentQuestion.value;
  if (!question) return '-';
  const values = question.type === 'fill' ? fillUserAnswerValues(question) : selectedAnswers.value;
  return answerKeySummary(question, values);
});
const practiceQuestionId = computed(() => String(route.query.questionId || route.query.qid || '').trim());
const practiceScope = computed(() => String(route.query.scope || '').trim());
const practiceOrder = computed(() => String(route.query.order || '').trim());
const isSubjectPractice = computed(() => practiceScope.value === 'subject');
const reviewPracticeMode = computed(() => {
  const mode = String(route.query.reviewMode || '').trim();
  if (mode === 'wrong' || mode === 'wrongs') return 'wrong';
  if (mode === 'favorite' || mode === 'favorites') return 'favorite';
  return '';
});
const perfectChapter = computed(() => isPerfectChapter(stats.value,
  !isSubjectPractice.value && !reviewPracticeMode.value && !practiceQuestionId.value && !retrying.value));
let chapterSound: ChapterSound;
const reviewPracticeSubjectId = computed(() => String(route.query.subjectId || '').trim());
const reviewPracticeLabel = computed(() => reviewPracticeMode.value === 'favorite' ? '收藏专项练习' : '错题专项练习');
const practiceReturnRoute = computed(() => {
  const from = String(route.query.from || '').trim();
  if (from === 'favorites') return { name: 'favorites' };
  if (from === 'wrongs') return { name: 'wrongs' };
  return null;
});
const quizTitle = computed(() => [bank.value?.subjectName, bank.value?.name, retrying.value && '本轮错题重练'].filter(Boolean).join(' · '));
const pendingAnswerUserKey = computed(() => auth.user?.id || auth.user?.email || auth.user?.username || '');
const practiceResumeKey = computed(() => {
  if (retrying.value) return '';
  const userKey = pendingAnswerUserKey.value || 'anonymous';
  if (practiceQuestionId.value) return buildPracticeResumeKey(userKey, ['practice', 'question', practiceQuestionId.value]);
  if (reviewPracticeMode.value) {
    return buildPracticeResumeKey(userKey, [
      'practice',
      'review',
      reviewPracticeMode.value,
      reviewPracticeSubjectId.value || 'all'
    ]);
  }

  if (isSubjectPractice.value) {
    return buildPracticeResumeKey(userKey, [
      'practice',
      'subject',
      route.query.subjectId || route.params.bankId || '',
      practiceOrder.value || 'sequence'
    ]);
  }

  return buildPracticeResumeKey(userKey, ['practice', 'bank', route.params.bankId || '']);
});

const remotePracticeResumeSaver = createRemotePracticeResumeSaveController({
  read: () => {
    const key = practiceResumeKey.value;
    const snapshot = readPracticeResume(key);
    return key && snapshot ? { key, snapshot } : null;
  },
  onSaved: (sent, savedSnapshot) => {
    const currentSnapshot = readPracticeResume(sent.key);
    if (currentSnapshot && savedSnapshot && practiceResumeUpdatedAt(currentSnapshot) <= practiceResumeUpdatedAt(sent.snapshot)) {
      writePracticeResumeSnapshot(sent.key, savedSnapshot);
    }
  }
});

const preferences = computed(() => auth.user?.preferences || {
  autoShowExplanation: true,
  autoAddWrong: true,
  autoAdvanceOnCorrect: true,
  answerHaptics: true,
  questionFontSize: 'standard',
  showQuestionOverview: true
});
const showQuestionOverviewFeature = computed(() => preferences.value.showQuestionOverview);
const autoAdvanceOnCorrectFeature = computed(() => advanceDelay.value > 0);
const showAnswerDetail = computed(() => submitted.value && (preferences.value.autoShowExplanation || explanationRevealed.value));
const questionFontClass = computed(() => `is-font-${preferences.value.questionFontSize || 'standard'}`);
const shouldRenderQuizOverview = computed(() => (
  questions.value.length > 0
  && showQuestionOverviewFeature.value
  && (!isCompactPracticeViewport.value || quizOverviewOpen.value)
));

function updatePracticeViewportMode() {
  if (typeof window === 'undefined') return;
  isCompactPracticeViewport.value = Boolean(practiceViewportMediaQuery?.matches);
  if (!isCompactPracticeViewport.value) quizOverviewOpen.value = false;
}

function setupPracticeViewportQuery() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  practiceViewportMediaQuery = window.matchMedia(COMPACT_PRACTICE_VIEWPORT_QUERY);
  updatePracticeViewportMode();
  if (typeof practiceViewportMediaQuery.addEventListener === 'function') {
    practiceViewportMediaQuery.addEventListener('change', updatePracticeViewportMode);
  } else {
    practiceViewportMediaQuery.addListener(updatePracticeViewportMode);
  }
}

function teardownPracticeViewportQuery() {
  if (!practiceViewportMediaQuery) return;
  if (typeof practiceViewportMediaQuery.removeEventListener === 'function') {
    practiceViewportMediaQuery.removeEventListener('change', updatePracticeViewportMode);
  } else {
    practiceViewportMediaQuery.removeListener(updatePracticeViewportMode);
  }
  practiceViewportMediaQuery = null;
}

useVisualViewportHeight(quizMainRef);

onMounted(async () => {
  setupPracticeViewportQuery();
  document.addEventListener('visibilitychange', handleVisibilityChange);
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handlePracticePageHide);
    window.addEventListener('beforeunload', handlePracticeBeforeUnload);
    window.addEventListener('online', handlePendingAnswerOnline);
  }
  await loadPractice();
});

async function loadPractice() {
  loading.value = true;
  loadFailed.value = false;
  try {
    if (reviewPracticeMode.value) {
      await loadReviewPracticeQuestions();
    } else {
      await loadBankPracticeQuestions();
    }
    if (disposed) return;
    await restoreSavedPracticeResume();
    resetQuestionTimer();
  } catch (e) {
    loadFailed.value = true;
    showToast({ type: 'fail', message: e instanceof Error ? e.message : '题目加载失败' });
    practiceResumeReady = true;
  } finally {
    loading.value = false;
    void syncPendingAnswers('mount', { resetAuthFailures: true });
  }
}

onBeforeUnmount(() => {
  disposed = true;
  chapterSound?.stop();
  resolveLeave?.(false);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  if (typeof window !== 'undefined') {
    window.removeEventListener('pagehide', handlePracticePageHide);
    window.removeEventListener('beforeunload', handlePracticeBeforeUnload);
    window.removeEventListener('online', handlePendingAnswerOnline);
  }
  clearCorrectAnswerAutoAdvanceTimer();
  clearPendingAnswerRetryTimer();
  resolvePendingPracticeResumeChoice('continue');

  flushRemotePracticeResumeSync();
  teardownPracticeViewportQuery();
});

function confirmLeave() {
  clearCorrectAnswerAutoAdvanceTimer();
  if (bypassExit || showSummary.value || !practiceResumeReady) return true;
  if (sessionSubmitting.value || exitIntent.value || finishing.value) return false;
  if (!stats.value.answered && !draftCount.value) return true;
  exitIntent.value = 'leave';
  pauseQuestionTimer();
  return new Promise<boolean>(resolve => { resolveLeave = resolve; });
}

onBeforeRouteLeave(confirmLeave);
onBeforeRouteUpdate(confirmLeave);

watch(() => currentQuestion.value?.id, (id, previous) => {
  clearCorrectAnswerAutoAdvanceTimer();
  if (previous && !quizSessionRecords.value[previous]) {
    pauseQuestionTimer();
    elapsedBeforeSwitch.set(previous, questionActiveElapsedMs.value);
  }
  restoreQuestionState();
  resetQuestionTimer();
  questionActiveElapsedMs.value = elapsedBeforeSwitch.get(id) || 0;
  resetQuestionScrollPosition();
}, { immediate: true });

watch(() => displayProgress.value.group?.key, () => { passageExpanded.value = true; });

watch(() => [currentIndex.value, currentQuestion.value?.id, questions.value.length, practiceResumeKey.value], () => {
  persistCurrentPracticeResume();
});

watch(() => pendingAnswerUserKey.value, () => {
  const userKey = pendingAnswerUserKey.value;
  if (userKey) resetAuthFailedPendingAnswers(userKey);
});

watch(advanceDelay, clearCorrectAnswerAutoAdvanceTimer);

async function loadBankPracticeQuestions() {
  if (isSubjectPractice.value) {
    const subjectId = String(route.query.subjectId || route.params.bankId || '').trim();
    const data = await api.get<{ bank: any; questions: any[] }>(`/subjects/${subjectId}/questions`);
    bank.value = {
      ...data.bank,
      name: practiceOrder.value === 'random' ? '全部单元随机练习' : '全部单元顺序练习'
    };
    questions.value = preparePracticeQuestions(data.questions || []);
    return;
  }

  const data = await api.get<{ bank: any; questions: any[] }>(`/banks/${route.params.bankId}/questions`);
  bank.value = data.bank;
  questions.value = resolvePracticeQuestions(data.questions || []);
}

async function loadReviewPracticeQuestions() {
  const endpoint = reviewPracticeMode.value === 'favorite' ? '/practice/favorites' : '/practice/wrongs';
  const rows = await api.get<any[]>(endpoint);
  const scopedRows = filterReviewPracticeQuestions(rows || []);
  bank.value = buildReviewPracticeBank(scopedRows);
  questions.value = resolvePracticeQuestions(scopedRows);
}

function filterReviewPracticeQuestions(rows: any[]) {
  const subjectId = reviewPracticeSubjectId.value;
  if (!subjectId) return rows;
  return rows.filter((question) => String(question.subjectId || '') === subjectId);
}

function buildReviewPracticeBank(rows: any[]) {
  const first = rows[0] || {};
  return {
    id: String(route.params.bankId || ''),
    subjectId: first.subjectId || reviewPracticeSubjectId.value || undefined,
    subjectName: first.subjectName || undefined,
    name: reviewPracticeLabel.value
  };
}

function resetQuestionTimer() {
  questionActiveElapsedMs.value = 0;
  questionVisibleStartedAt.value = Date.now();
}

function pauseQuestionTimer() {
  const startedAt = questionVisibleStartedAt.value;
  if (!startedAt) return;
  questionActiveElapsedMs.value += Math.max(Date.now() - startedAt, 0);
  questionVisibleStartedAt.value = 0;
}

function resumeQuestionTimer() {
  if (questionVisibleStartedAt.value) return;
  questionVisibleStartedAt.value = Date.now();
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    clearCorrectAnswerAutoAdvanceTimer();
    pauseQuestionTimer();
    submitCurrentPracticeSessionKeepalive();
    void flushRemotePracticeResumeSync({ keepalive: true });
  } else {
    if (!exitIntent.value && !showSummary.value) resumeQuestionTimer();
    void syncPendingAnswers('visible', { resetAuthFailures: true });
  }
}

function handlePracticePageHide() {
  pauseQuestionTimer();
  submitCurrentPracticeSessionKeepalive();
  flushRemotePracticeResumeSync({ keepalive: true });
}

function handlePracticeBeforeUnload() {
  pauseQuestionTimer();
  submitCurrentPracticeSessionKeepalive();
  persistCurrentPracticeResume();
}

function currentQuestionDurationSeconds() {
  const visibleElapsed = questionVisibleStartedAt.value ? Math.max(Date.now() - questionVisibleStartedAt.value, 0) : 0;
  const seconds = Math.round((questionActiveElapsedMs.value + visibleElapsed) / 1000);
  return Math.max(0, Math.min(seconds, MAX_RECORDED_ANSWER_SECONDS));
}

function preparePracticeQuestions(rows: any[]) {
  const resolved = resolvePracticeQuestions(rows);
  if (practiceQuestionId.value || practiceOrder.value !== 'random') return resolved;
  const savedOrder = applySavedPracticeQuestionOrder(practiceResumeKey.value, resolved);
  if (savedOrder) return savedOrder;
  return shuffleQuestions(resolved);
}

function shuffleQuestions(rows: any[]) {
  const result = [...rows];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function resolvePracticeQuestions(rows: any[]) {
  const targetId = practiceQuestionId.value;
  if (!targetId) return rows;

  const matched = rows.find((question) => String(question.id) === targetId);
  if (!matched) {
    showToast({ type: 'fail', message: '未找到指定题目，已打开完整题库' });
    return rows;
  }

  currentIndex.value = 0;
  return [matched];
}

function isAutoAnsweredPracticeQuestion(question: any) {
  return question?.type === 'python';
}

async function requestPracticeResumeRestoreChoice() {
  showPracticeResumeChoiceDialog.value = true;
  loading.value = false;
  await nextTick();
  return new Promise<PracticeResumeRestoreChoice>((resolve) => {
    pendingPracticeResumeChoiceResolve = resolve;
  });
}

function choosePracticeResumeRestore(choice: PracticeResumeRestoreChoice) {
  if (choice === 'clear') loading.value = true;
  resolvePendingPracticeResumeChoice(choice);
}

function resolvePendingPracticeResumeChoice(choice: PracticeResumeRestoreChoice) {
  const resolve = pendingPracticeResumeChoiceResolve;
  pendingPracticeResumeChoiceResolve = null;
  showPracticeResumeChoiceDialog.value = false;
  if (resolve) resolve(choice);
}

async function restoreSavedPracticeResume() {
  const key = practiceResumeKey.value;
  if (!key) {
    ensurePracticeSessionId();
    practiceResumeReady = true;
    restoreQuestionState();
    return;
  }

  const localSnapshot = readPracticeResume(key);
  const remoteSnapshot = await loadRemotePracticeResumeSnapshot(key);
  if (disposed) return;
  const selectedSnapshot = newerPracticeResume(localSnapshot, remoteSnapshot);
  practiceSessionId.value = selectedSnapshot?.practiceSessionId || practiceSessionId.value || createPracticeSessionId();
  sessionSubmitted.value = Boolean(selectedSnapshot?.submitted);

  if (selectedSnapshot) {
    writePracticeResumeSnapshot(key, selectedSnapshot);
    const orderedQuestions = applyPracticeResumeSnapshotQuestionOrder(selectedSnapshot, questions.value);
    if (orderedQuestions) questions.value = orderedQuestions;
  }

  quizSessionRecords.value = practiceResumeSessionRecordsFromSnapshot(selectedSnapshot, questions.value);
  reviewedShortAnswers.value = practiceResumeShortAnswersFromSnapshot(selectedSnapshot, questions.value);

  drafts.value = readDrafts(key, practiceSessionId.value, questions.value, quizSessionRecords.value, reviewedShortAnswers.value);
  if (selectedSnapshot?.submitted && isPracticeResumeSnapshotComplete(selectedSnapshot, questions.value, isAutoAnsweredPracticeQuestion)) {
    quizSessionRecords.value = {};
    reviewedShortAnswers.value = {};
    currentIndex.value = 0;
    practiceResumeReady = true;
    restoreQuestionState();
    await clearCurrentPracticeResume();
    practiceSessionId.value = createPracticeSessionId();
    sessionSubmitted.value = false;
    return;
  }

  const savedIndex = resolvePracticeResumeRestoreIndex(selectedSnapshot, questions.value, isAutoAnsweredPracticeQuestion);
  let shouldPersistAfterRestore = true;

  if (draftCount.value || shouldAskToRestorePracticeResume(selectedSnapshot, questions.value, savedIndex)) {
    resumePosition.value = (savedIndex ?? 0) + 1;
    const choice = await requestPracticeResumeRestoreChoice();
    if (disposed) return;
    if (choice === 'continue') {
      if (savedIndex !== null) currentIndex.value = savedIndex;
      enqueueResumedPendingAnswers();
    } else {
      currentIndex.value = 0;
      await clearCurrentPracticeResume();
      quizSessionRecords.value = {};
      reviewedShortAnswers.value = {};
      practiceSessionId.value = createPracticeSessionId();
      sessionSubmitted.value = false;
      shouldPersistAfterRestore = false;
      showToast('已清除上次进度');
    }
  } else if (savedIndex !== null) {
    currentIndex.value = savedIndex;
    enqueueResumedPendingAnswers();
  }

  practiceResumeReady = true;
  restoreQuestionState();
  ensurePracticeSessionId();
  if (shouldPersistAfterRestore) persistCurrentPracticeResume();
}

function persistCurrentPracticeResume() {
  if (!practiceResumeReady || !practiceResumeKey.value || showSummary.value || disposed) return;
  if (!draftCount.value && !shouldSavePracticeResumeSnapshot(currentIndex.value, quizSessionRecords.value, reviewedShortAnswers.value)) return;
  const snapshot = savePracticeResume(practiceResumeKey.value, questions.value, currentIndex.value, quizSessionRecords.value, {
    practiceSessionId: ensurePracticeSessionId(),
    scope: practiceSessionScope(),
    reviewedShortAnswers: reviewedShortAnswers.value,
    submitted: sessionSubmitted.value
  });
  if (snapshot) scheduleRemotePracticeResumeSync();
}

async function clearCurrentPracticeResume() {
  const key = practiceResumeKey.value;
  drafts.value = {};
  writeDrafts(key, practiceSessionId.value, drafts.value);
  remotePracticeResumeSaver.cancel();
  clearPracticeResume(key);
  try {
    await clearRemotePracticeResume(key);
  } catch {
    // 本地清理已完成；远程删除失败时，下次完成练习会再次尝试覆盖/清理。
  }
}

async function loadRemotePracticeResumeSnapshot(key: string) {
  try {
    return await fetchRemotePracticeResume(key);
  } catch {
    return null;
  }
}

function scheduleRemotePracticeResumeSync() {
  if (!practiceResumeReady || !practiceResumeKey.value) return;
  remotePracticeResumeSaver.schedule();
}

function flushRemotePracticeResumeSync(options: { keepalive?: boolean } = {}) {
  return remotePracticeResumeSaver.flush(options.keepalive ? { keepalive: true } : {});
}

function enqueueResumedPendingAnswers() {
  const userKey = pendingAnswerUserKey.value;
  if (!userKey) return;

  Object.entries(quizSessionRecords.value).forEach(([questionId, record]) => {
    if (!record.clientAnswerId || record.syncStatus === 'synced') return;
    enqueuePendingAnswer(userKey, {
      clientAnswerId: record.clientAnswerId,
      questionId,
      practiceSessionId: ensurePracticeSessionId(),
      sessionKey: practiceResumeKey.value || undefined,
      questionIndex: questions.value.findIndex((question) => String(question.id) === questionId),
      scope: practiceSessionScope(),
      selectedAnswer: record.userAnswer,
      isCorrect: record.correct,
      answer: record.answer,
      explanation: record.explanation,
      answeredAt: new Date().toISOString(),
      retryCount: 0,
      lastTriedAt: '',
      status: 'pending',
      durationSeconds: record.durationSeconds || 0
    });
  });
}

function normalizeStringArray(value: unknown) {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
}

function fillBlankDefinitions(question: any): FillBlankDefinition[] {
  if (question?.type !== 'fill') return [];
  const blanks = Array.isArray(question.fillBlanks) ? question.fillBlanks : [];
  if (blanks.length) {
    return blanks
      .map((blank: any, index: number) => ({
        id: String(blank?.id || `blank-${index + 1}`),
        label: String(blank?.label || index + 1),
        prompt: String(blank?.prompt || ''),
        answer: normalizeStringArray(blank?.answer)
      }))
      .filter((blank: any) => blank.answer.length > 0);
  }
  const answerValues = normalizeStringArray(question.answer);
  return answerValues.length ? [{ id: 'blank-1', label: '1', prompt: '', answer: answerValues }] : [];
}

function fillBlankLabel(blank: FillBlankDefinition | undefined, index: number) {
  const label = String(blank?.label || index + 1).trim();
  return /^\d+$/.test(label) ? `第 ${label} 空` : label;
}

function fillInputId(index: number) {
  return `fillAnswer-${index + 1}`;
}

function fillUserAnswerValues(question: any): string[] {
  if (question?.type !== 'fill') return [];
  const blanks = fillBlankDefinitions(question);
  if (blanks.length > 1) return blanks.map((_blank: FillBlankDefinition, index: number) => String(fillAnswers.value[index] || ''));
  return [String(textAnswer.value || '')];
}

function fillAnswerGroupsForCheck(question: any): string[] | string[][] {
  const blanks = fillBlankDefinitions(question);
  if (blanks.length > 1) return blanks.map((blank: FillBlankDefinition) => blank.answer);
  return blanks[0]?.answer || normalizeStringArray(question?.answer);
}

function fillOfficialAnswerValues(question: any): string[] {
  const blanks = fillBlankDefinitions(question);
  if (blanks.length > 1) return blanks.map((blank: FillBlankDefinition) => blank.answer.join(' / '));
  return blanks[0]?.answer || normalizeStringArray(question?.answer);
}

function getOfficialAnswer(question: any): string[] {
  const source = answer.value.length
    ? answer.value
    : question?.type === 'fill'
      ? fillOfficialAnswerValues(question)
      : Array.isArray(question?.answer)
        ? question.answer
        : [];
  const values = source.map((item: unknown) => String(item));
  if (!question || question.type === 'fill' || question.type === 'python') return values;
  return normalizeAnswer(values);
}

function answerKeySummary(question: any, values: string[]) {
  if (!question || !values.length) return '-';
  const normalizedValues = values.map((item) => String(item || '').trim()).filter(Boolean);
  if (!normalizedValues.length) return '-';
  if (question.type === 'fill') {
    const blanks = fillBlankDefinitions(question);
    if (blanks.length > 1 && blanks.length === values.length) {
      return blanks
        .map((blank: any, index: number) => `${fillBlankLabel(blank, index)}：${String(values[index] || '').trim() || '-'}`)
        .join('；');
    }
    return normalizedValues.join(' / ');
  }

  const options = normalizeOptions(question.options || []);
  return normalizedValues
    .map((item) => {
      const option = options.find((candidate) => {
        if (question.type === 'judge') return judgeAnswerKey(candidate.key) === judgeAnswerKey(item) || judgeAnswerKey(candidate.keyLabel) === judgeAnswerKey(item);
        return candidate.key === item || candidate.keyLabel === item;
      });
      if (option) return optionKeyDisplay(option, question.type);
      if (question.type === 'judge') return judgeAnswerKey(item);
      return item;
    })
    .join('、');
}

function officialAnswerSpeechParts(question: any, official: string[]): AnswerSpeechPart[] {
  let speechItems: SpeechItem[] = [];
  if (question?.type === 'fill') {
    // The bank may have been edited since grading. Only read aloud a matching answer.
    const current = fillOfficialAnswerValues(question);
    if (current.length === official.length && current.every((value, i) => value === official[i])) {
      speechItems = speechItemsForQuestion(question);
    }
    const blanks = fillBlankDefinitions(question);
    if (blanks.length > 1 && blanks.length === official.length) {
      return blanks.map((blank: FillBlankDefinition, index: number) => {
        const label = fillBlankLabel(blank, index);
        const matchedSpeech = speechItems.find((item) => item.key === blank.id || item.label === label)
          || (speechItems.length === blanks.length ? speechItems[index] : null);
        return {
          key: blank.id || `blank-${index + 1}`,
          prefix: `${label}：`,
          value: String(official[index] || '-').trim() || '-',
          speechItems: matchedSpeech ? [matchedSpeech] : []
        };
      });
    }
  }

  return [{
    key: 'answer',
    prefix: '',
    value: answerKeySummary(question, official),
    speechItems
  }];
}

function restoreQuestionState() {
  const question = currentQuestion.value;
  followFeedback = false;
  answerTip.value = '';
  explanationRevealed.value = false;
  const record = question && quizSessionRecords.value[question.id];
  if (!record && question) answerSubmitLocks.delete(String(question.id));
  const values: string[] = record?.userAnswer ?? drafts.value[question?.id]?.values ?? [];
  const textInput = question?.type === 'fill' || question?.type === 'short';
  selectedAnswers.value = textInput ? [] : [...values];
  textAnswer.value = textInput ? values[0] || '' : '';
  fillAnswers.value = question?.type === 'fill' ? [...values] : [];
  submitted.value = Boolean(record);
  lastResult.value = record ? { correct: record.correct } : null;
  answer.value = [...(record?.answer || [])];
  explanation.value = record?.explanation || '';
}

function updateDraft(values: string[]) {
  const { id, type } = currentQuestion.value;
  if (submitted.value || (type !== 'multiple' && type !== 'fill' && !needsReference.value)) return;
  const firstDraft = !draftCount.value;
  if (values.some(value => value.trim())) drafts.value[id] = { type, values: [...values] };
  else delete drafts.value[id];
  if (firstDraft && draftCount.value) persistCurrentPracticeResume();
  writeDrafts(practiceResumeKey.value, ensurePracticeSessionId(), drafts.value);
}

function updateFillDraft(event: Event) {
  if ((event as InputEvent).isComposing) return;
  answerTip.value = '';
  updateDraft(fillUserAnswerValues(currentQuestion.value));
}

function confirmOption(key: string) {
  answerTip.value = '';
  if (!currentQuestion.value || submitted.value) return;
  if (isMultipleQuestion.value) {
    selectedAnswers.value = selectedAnswers.value.includes(key)
      ? selectedAnswers.value.filter(item => item !== key)
      : [...selectedAnswers.value, key];
    answerHaptics(preferences.value.answerHaptics, 'select');
    updateDraft(selectedAnswers.value);
    return;
  }
  recordCurrentChoice(key);
}

function recordCurrentChoice(key: string) {
  selectedAnswers.value = [key];
  submitAnswer();
}

function handleFillEnter(index: number) {
  if (!isMultiFillQuestion.value) {
    void submitAnswer();
    return;
  }
  const nextIndex = index + 1;
  if (nextIndex < currentFillBlanks.value.length) {
    document.getElementById(fillInputId(nextIndex))?.focus({ preventScroll: true });
    return;
  }
  void submitAnswer();
}

function handlePrimaryQuizAction() {
  if (needsReference.value) {
    answerHaptics(preferences.value.answerHaptics, 'select');
    const id = currentQuestion.value.id;
    reviewedShortAnswers.value = { ...reviewedShortAnswers.value, [id]: textAnswer.value };
    clearDraft(id);
    sessionSubmitted.value = false;
    persistCurrentPracticeResume();
    return;
  }
  if (needsManualConfirm.value) {
    void submitAnswer();
    return;
  }
  nextQuestion();
}

function createClientAnswerId(questionId: string) {
  const randomId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${questionId}:${randomId}`.slice(0, 120);
}

function createPracticeSessionId() {
  const randomId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `ps:${randomId}`.slice(0, 191);
}

function ensurePracticeSessionId() {
  if (!practiceSessionId.value) practiceSessionId.value = createPracticeSessionId();
  return practiceSessionId.value;
}

function practiceSessionScope() {
  if (reviewPracticeMode.value) return `review:${reviewPracticeMode.value}:${reviewPracticeSubjectId.value || 'all'}`;
  if (isSubjectPractice.value) return `subject:${route.query.subjectId || route.params.bankId || ''}:${practiceOrder.value || 'sequence'}`;
  return `bank:${route.params.bankId || ''}`;
}

function setPracticeRecord(questionId: string, record: PracticeSessionRecord) {
  quizSessionRecords.value[questionId] = record;
  persistCurrentPracticeResume();
}

function applyAnswerResult(
  question: any,
  userAnswer: string[],
  result: { correct: boolean; answer: string[]; explanation: string },
  clientAnswerId: string,
  syncStatus: PracticeSessionRecord['syncStatus'],
  durationSeconds: number
) {
  const normalizedAnswer = result.answer.map((item) => String(item));
  const explanationText = result.explanation || question.explanation || '';
  const record = {
    correct: result.correct,
    userAnswer: userAnswer.map((item) => String(item)),
    answer: normalizedAnswer,
    explanation: explanationText,
    durationSeconds,
    clientAnswerId,
    syncStatus
  };

  setPracticeRecord(question.id, record);

  if (currentQuestion.value?.id === question.id) {
    selectedAnswers.value = question.type === 'fill' ? [] : [...record.userAnswer];
    textAnswer.value = question.type === 'fill' ? record.userAnswer[0] || '' : textAnswer.value;
    fillAnswers.value = question.type === 'fill' ? [...record.userAnswer] : [];
    answer.value = [...record.answer];
    explanation.value = record.explanation;
    submitted.value = true;
    lastResult.value = { correct: record.correct };
  }
}

function clearPendingAnswerRetryTimer() {
  if (!pendingAnswerRetryTimer) return;
  clearTimeout(pendingAnswerRetryTimer);
  pendingAnswerRetryTimer = null;
}

function schedulePendingAnswerRetry(options: { minDelayMs?: number } = {}) {
  clearPendingAnswerRetryTimer();
  const userKey = pendingAnswerUserKey.value;
  if (!userKey) return;
  if (summarizePendingAnswerQueue(userKey).authFailed > 0) return;
  const delay = nextPendingRetryDelayMs(userKey);
  if (delay === null) return;
  pendingAnswerRetryTimer = setTimeout(() => {
    pendingAnswerRetryTimer = null;
    void syncPendingAnswers('timer');
  }, Math.min(Math.max(delay, options.minDelayMs ?? 250), 60000));
}

function handlePendingAnswerOnline() {
  void syncPendingAnswers('online');
}

function clearCorrectAnswerAutoAdvanceTimer() {
  advancePending.value = false;
  if (!correctAnswerAutoAdvanceTimer) return;
  clearTimeout(correctAnswerAutoAdvanceTimer);
  correctAnswerAutoAdvanceTimer = null;
}

function scheduleCorrectAnswerAutoAdvance(question: any) {
  clearCorrectAnswerAutoAdvanceTimer();
  if (!question) return;
  if (!canAutoAdvanceAfterCorrectAnswer({
    autoAdvanceOnCorrect: autoAdvanceOnCorrectFeature.value,
    currentIndex: currentIndex.value,
    questionCount: questions.value.length
  })) return;

  const expectedQuestionId = String(question.id);
  const expectedIndex = currentIndex.value;
  advancePending.value = true;
  correctAnswerAutoAdvanceTimer = setTimeout(() => {
    advancePending.value = false;
    correctAnswerAutoAdvanceTimer = null;
    if (!autoAdvanceOnCorrectFeature.value) return;
    if (currentIndex.value !== expectedIndex) return;
    if (String(currentQuestion.value?.id || '') !== expectedQuestionId) return;
    if (!submitted.value || !lastResult.value?.correct) return;
    nextQuestion();
  }, advanceDelay.value * 1000);
}

function pendingAnswerErrorStatus(error: unknown) {
  return error instanceof ApiError ? error.status : 0;
}

function pendingAnswerErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return 'sync failed';
}

function markPracticeRecordSyncStatus(record: PendingAnswerRecord, syncStatus: PracticeSessionRecord['syncStatus']) {
  const practiceRecord = quizSessionRecords.value[record.questionId];
  if (practiceRecord?.clientAnswerId !== record.clientAnswerId) return;
  setPracticeRecord(record.questionId, { ...practiceRecord, syncStatus });
}

function applySyncedPendingAnswer(record: PendingAnswerRecord, data: PendingAnswerSyncResult) {
  // A delayed response from a previous run must not answer the same question in a new run.
  if (quizSessionRecords.value[record.questionId]?.clientAnswerId !== record.clientAnswerId) return;
  if (data.queued) processingResults.value = true;
  const question = questions.value.find((item) => String(item.id) === String(record.questionId));
  if (!question) {
    markPracticeRecordSyncStatus(record, 'synced');
    return;
  }
  applyAnswerResult(question, record.selectedAnswer, {
    correct: data.correct,
    answer: data.answer?.length ? data.answer : record.answer || [],
    explanation: data.explanation || record.explanation || question.explanation || ''
  }, record.clientAnswerId, 'synced', record.durationSeconds || 0);
}

function enqueueCurrentAnswer(
  question: any,
  userAnswer: string[],
  clientAnswerId: string,
  isCorrect: boolean,
  durationSeconds: number,
  officialAnswer: string[],
  explanationText: string
) {
  const userKey = pendingAnswerUserKey.value;
  if (!userKey) return;

  enqueuePendingAnswer(userKey, {
    clientAnswerId,
    questionId: String(question.id),
    practiceSessionId: ensurePracticeSessionId(),
    sessionKey: practiceResumeKey.value || undefined,
    questionIndex: currentIndex.value,
    scope: practiceSessionScope(),
    selectedAnswer: userAnswer.map((item) => String(item)),
    isCorrect,
    answer: officialAnswer.map((item) => String(item)),
    explanation: explanationText,
    answeredAt: new Date().toISOString(),
    retryCount: 0,
    lastTriedAt: '',
    status: 'pending',
    durationSeconds
  });
}

function markPendingAnswerAsSyncing(userKey: string, record: PendingAnswerRecord) {
  return updatePendingAnswer(userKey, record.clientAnswerId, (current) => ({
    ...current,
    status: 'syncing',
    retryCount: current.retryCount + 1,
    lastTriedAt: new Date().toISOString(),
    lastError: undefined,
    lastStatusCode: undefined
  }));
}

function markPendingAnswerSyncError(userKey: string, record: PendingAnswerRecord, error: unknown): PendingAnswerRecord['status'] {
  const status = pendingAnswerErrorStatus(error);
  const nextStatus: PendingAnswerRecord['status'] = status === 401 || status === 403
    ? 'auth_failed'
    : 'failed';
  updatePendingAnswer(userKey, record.clientAnswerId, {
    status: nextStatus,
    lastError: pendingAnswerErrorMessage(error),
    lastStatusCode: status || undefined
  });
  markPracticeRecordSyncStatus(record, 'failed');
  return nextStatus;
}

function pendingAnswerFallbackResult(record: PendingAnswerRecord): PendingAnswerSyncResult {
  return {
    clientAnswerId: record.clientAnswerId,
    correct: record.isCorrect,
    answer: record.answer || [],
    explanation: record.explanation || '',
    queued: true,
    recorded: false
  };
}

function removeConvertedQuestions(records: PendingAnswerRecord[]) {
  const changed = new Set(records.filter(record =>
    quizSessionRecords.value[record.questionId]?.clientAnswerId === record.clientAnswerId
  ).map(record => record.questionId));
  if (!changed.size) return;
  const previous = currentQuestion.value;
  for (const id of changed) delete quizSessionRecords.value[id];
  questions.value = questions.value.filter(question => !changed.has(question.id));
  const index = questions.value.indexOf(previous);
  currentIndex.value = index >= 0 ? index : Math.max(0, Math.min(currentIndex.value, questions.value.length - 1));
  persistCurrentPracticeResume();
  showToast('部分题目已改为免判分题型，本轮已跳过。');
}

async function syncPendingAnswerBatch(
  userKey: string,
  records: PendingAnswerRecord[],
  options: { practiceSessionId?: string; clientSubmissionId?: string } = {}
): Promise<PendingAnswerSyncStatus> {
  const uniqueRecords = dedupePendingAnswerRecords(records);
  if (!uniqueRecords.length) return 'synced' as const;
  const uniqueClientAnswerIds = new Set(uniqueRecords.map((record) => record.clientAnswerId));
  records.forEach((record) => {
    if (!uniqueClientAnswerIds.has(record.clientAnswerId)) removePendingAnswer(userKey, record.clientAnswerId);
  });

  try {
    await syncPendingAnswerSessions(userKey, uniqueRecords, {
      ...options,
      scopeType: 'practice',
      scopeId: practiceSessionScope(),
      onUngraded: removeConvertedQuestions,
      onAccepted: (acceptedRecords, data) => {
        const resultByClientAnswerId = new Map((data.results || []).map((item) => [item.clientAnswerId || '', item]));
        acceptedRecords.forEach((record) => {
          applySyncedPendingAnswer(record, resultByClientAnswerId.get(record.clientAnswerId) || pendingAnswerFallbackResult(record));
        });
      }
    });
    return 'synced' as const;
  } catch (error) {
    let nextStatus: PendingAnswerRecord['status'] = 'failed';
    const remainingIds = new Set(readPendingAnswerQueue(userKey).map((record) => record.clientAnswerId));
    uniqueRecords.filter((record) => remainingIds.has(record.clientAnswerId)).forEach((record) => {
      nextStatus = markPendingAnswerSyncError(userKey, record, error);
    });
    return nextStatus;
  }
}

async function syncPendingAnswers(_reason: string, options: { resetAuthFailures?: boolean } = {}) {
  const userKey = pendingAnswerUserKey.value;
  if (!userKey) return;
  if (options.resetAuthFailures) resetAuthFailedPendingAnswers(userKey);
  if (pendingAnswerSyncRunning) {
    schedulePendingAnswerRetry();
    return;
  }

  const dueRecords = selectDuePendingAnswers(userKey)
    .sort((left, right) => Date.parse(left.answeredAt || '') - Date.parse(right.answeredAt || ''))
    .slice(0, PENDING_ANSWER_SYNC_BATCH_SIZE);
  const uniqueDueRecords = dedupePendingAnswerRecords(dueRecords);
  const uniqueDueClientAnswerIds = new Set(uniqueDueRecords.map((record) => record.clientAnswerId));
  dueRecords.forEach((record) => {
    if (!uniqueDueClientAnswerIds.has(record.clientAnswerId)) removePendingAnswer(userKey, record.clientAnswerId);
  });
  if (!uniqueDueRecords.length) {
    schedulePendingAnswerRetry();
    return;
  }

  pendingAnswerSyncRunning = true;
  clearPendingAnswerRetryTimer();

  try {
    const batchRecords: PendingAnswerRecord[] = [];
    for (const record of uniqueDueRecords) {
      if (pendingAnswerUserKey.value !== userKey) break;
      const tryingRecord = markPendingAnswerAsSyncing(userKey, record);
      if (!tryingRecord) continue;
      batchRecords.push(tryingRecord);
    }

    if (batchRecords.length && pendingAnswerUserKey.value === userKey) {
      for (const group of groupPendingAnswerRecordsByPracticeSession(batchRecords)) {
        const batchStatus = await syncPendingAnswerBatch(userKey, group.records, {
          practiceSessionId: group.practiceSessionId,
          clientSubmissionId: createPendingAnswerClientSubmissionId(group.practiceSessionId)
        });
        if (batchStatus === 'auth_failed') return;
      }
    }
  } finally {
    pendingAnswerSyncRunning = false;
    schedulePendingAnswerRetry();
  }
}

function currentPracticeSessionPendingRecords() {
  const userKey = pendingAnswerUserKey.value;
  const sessionId = ensurePracticeSessionId();
  if (!userKey || !sessionId) return [];
  return dedupePendingAnswerRecords(selectPendingAnswersByPracticeSession(userKey, sessionId))
    .filter((record) => record.status !== 'invalid');
}

function submitCurrentPracticeSessionKeepalive() {
  const records = currentPracticeSessionPendingRecords();
  if (!records.length) return false;
  const now = Date.now();
  if (now - lastKeepaliveSessionSubmitAt < 1000) return false;
  lastKeepaliveSessionSubmitAt = now;
  return postPendingAnswerSessionKeepalive(records, {
    practiceSessionId: ensurePracticeSessionId(),
    clientSubmissionId: createClientSubmissionId(),
    scopeType: 'practice',
    scopeId: practiceSessionScope()
  });
}

function createClientSubmissionId() {
  return createPendingAnswerClientSubmissionId(ensurePracticeSessionId());
}

async function submitCurrentPracticeSession() {
  const userKey = pendingAnswerUserKey.value;
  if (!userKey) {
    exitError.value = '请先登录后再提交';
    return false;
  }
  if (sessionSubmitting.value) return false;

  const records = currentPracticeSessionPendingRecords();
  if (!records.length) {
    sessionSubmitted.value = true;
    persistCurrentPracticeResume();
    return true;
  }

  sessionSubmitting.value = true;
  try {
    const status = await syncPendingAnswerBatch(userKey, records, {
      practiceSessionId: ensurePracticeSessionId(),
      clientSubmissionId: createClientSubmissionId()
    });
    if (status !== 'synced') {
      exitError.value = '提交失败，答案已暂存在本机，请稍后重试';
      return false;
    }
    sessionSubmitted.value = true;
    persistCurrentPracticeResume();
    return true;
  } catch {
    exitError.value = '提交失败，答案已暂存在本机，请稍后重试';
    return false;
  } finally {
    sessionSubmitting.value = false;
  }
}

function clearDraft(questionId: string) {
  if (!drafts.value[questionId]) return;
  delete drafts.value[questionId];
  writeDrafts(practiceResumeKey.value, practiceSessionId.value, drafts.value);
}

function submitAnswer() {
  const question = currentQuestion.value;
  if (!question || submitted.value || isShortQuestion.value) return;
  const userAnswer = (question.type === 'fill' ? fillUserAnswerValues(question) : selectedAnswers.value).map((item) => String(item));
  const answeredValues = userAnswer.map((item) => String(item).trim());
  if (!answeredValues.some(Boolean) || (question.type === 'fill' && !answeredValues.every(Boolean))) {
    answerTip.value = '请选择或填写答案';
    return;
  }
  const questionId = String(question.id || '');
  if (!questionId || answerSubmitLocks.has(questionId)) return;
  answerSubmitLocks.add(questionId);

  const officialAnswer = getOfficialAnswer(question);
  const answerForCheck = question.type === 'fill' ? fillAnswerGroupsForCheck(question) : officialAnswer;
  const clientAnswerId = createClientAnswerId(questionId);
  const durationSeconds = currentQuestionDurationSeconds();
  const correct = question.type === 'fill'
    ? isFillAnswerCorrect(userAnswer, answerForCheck)
    : isAnswerCorrect(userAnswer, officialAnswer);
  answerHaptics(preferences.value.answerHaptics, correct ? 'correct' : 'wrong');
  clearDraft(questionId);
  sessionSubmitted.value = false;
  applyAnswerResult(question, userAnswer, {
    correct,
    answer: officialAnswer,
    explanation: question.explanation || ''
  }, clientAnswerId, 'pending', durationSeconds);

  enqueueCurrentAnswer(question, userAnswer, clientAnswerId, correct, durationSeconds, officialAnswer, question.explanation || '');
  followFeedback = isCompactPracticeViewport.value;
  void bringFeedbackIntoView();
  if (correct && autoAdvanceOnCorrectFeature.value) scheduleCorrectAnswerAutoAdvance(question);
  else clearCorrectAnswerAutoAdvanceTimer();
}

async function bringFeedbackIntoView() {
  await nextTick();
  const main = quizMainRef.value;
  const feedback = feedbackRef.value;
  if (!followFeedback || !main || !feedback || !isCompactPracticeViewport.value) return;
  if (!showAnswerDetail.value || !explanation.value || feedback.querySelector('.qx-explanation-text')) {
    followFeedback = false;
  }
  const viewport = main.getBoundingClientRect();
  const rect = feedback.getBoundingClientRect();
  if (rect.bottom <= viewport.bottom) return;
  main.scrollBy({ top: Math.min(rect.top - viewport.top - 12, rect.bottom - viewport.bottom + 16),
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

function revealExplanation() {
  clearCorrectAnswerAutoAdvanceTimer();
  followFeedback = isCompactPracticeViewport.value;
  explanationRevealed.value = true;
  void bringFeedbackIntoView();
}

function setFavoriteSubmitting(questionId: string, submitting: boolean) {
  const next = { ...favoriteSubmittingByQuestionId.value };
  if (submitting) next[questionId] = true;
  else delete next[questionId];
  favoriteSubmittingByQuestionId.value = next;
}

async function toggleFavorite() {
  const question = currentQuestion.value;
  const questionId = String(question?.id || '');
  if (!question || !questionId || favoriteSubmittingByQuestionId.value[questionId]) return;

  const previousFavorite = Boolean(question.favorite);
  const nextFavorite = !previousFavorite;
  question.favorite = nextFavorite;
  setFavoriteSubmitting(questionId, true);

  try {
    const data = await api.post<{ favorite: boolean }>(`/practice/favorites/${questionId}/toggle`, { favorite: nextFavorite });
    question.favorite = data.favorite;
    showToast(data.favorite ? '已收藏' : '已取消收藏');
  } catch (e) {
    question.favorite = previousFavorite;
    showToast({ type: 'fail', message: e instanceof Error ? e.message : '收藏失败' });
  } finally {
    setFavoriteSubmitting(questionId, false);
  }
}

function prevQuestion() {
  clearCorrectAnswerAutoAdvanceTimer();
  if (canGoPrevious.value) currentIndex.value -= 1;
}

function nextQuestion() {
  clearCorrectAnswerAutoAdvanceTimer();
  if (currentIndex.value >= questions.value.length - 1) {
    finishQuiz();
    return;
  }
  currentIndex.value += 1;
}

function jumpToQuestion(index: number) {
  if (index < 0 || index >= questions.value.length) return;
  clearCorrectAnswerAutoAdvanceTimer();
  currentIndex.value = index;
  quizOverviewOpen.value = false;
}

function resetQuestionScrollPosition() {
  void nextTick(() => {
    quizMainRef.value?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  });
}

function handleTouchStart(event: TouchEvent) {
  const touch = event.changedTouches[0];
  if (!touch) return;
  touchStartX.value = touch.clientX;
  touchStartY.value = touch.clientY;
  touchStartTime.value = Date.now();
  touchStartInHorizontalScroller.value = isHorizontalScrollGestureTarget(event.target);
}

function handleTouchEnd(event: TouchEvent) {
  const touch = event.changedTouches[0];
  if (!touch) return;
  const dx = touch.clientX - touchStartX.value;
  const dy = touch.clientY - touchStartY.value;
  const duration = Date.now() - touchStartTime.value;
  const isHorizontalSwipe = Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.25 && duration < 700;
  if (!isHorizontalSwipe) return;
  if (touchStartInHorizontalScroller.value) return;
  if (dx < 0) nextQuestion();
  else prevQuestion();
}

function isHorizontalScrollGestureTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, img, table')) return true;
  const scrollTarget = target.closest('.qx-code-pre, .qx-code-card pre, .qx-math-block');
  if (!(scrollTarget instanceof HTMLElement)) return false;
  return scrollTarget.scrollWidth > scrollTarget.clientWidth + 1;
}

function openOverview() {
  clearCorrectAnswerAutoAdvanceTimer();
  quizOverviewOpen.value = true;
}

function returnToLibrary() {
  const subjectId = bank.value?.subjectId;
  void router.push(practiceReturnRoute.value || { name: 'library', query: subjectId ? { subjectId } : {} });
}

async function finishQuiz() {
  clearCorrectAnswerAutoAdvanceTimer();
  if (!stats.value.total) {
    loading.value = true;
    practiceResumeReady = false;
    await clearCurrentPracticeResume();
    returnToLibrary();
    return;
  }
  pauseQuestionTimer();
  exitIntent.value = 'finish';
}

function dismissExit() {
  if (sessionSubmitting.value || finishing.value) return;
  exitIntent.value = null;
  exitError.value = '';
  resolveLeave?.(false);
  resolveLeave = null;
  resumeQuestionTimer();
}

function locateUnanswered() {
  dismissExit();
  const first = stats.value.unanswered[0];
  if (first !== undefined) jumpToQuestion(first);
}

async function saveAndLeave() {
  if (finishing.value) return;
  finishing.value = true;
  persistCurrentPracticeResume();
  const key = practiceResumeKey.value;
  const stored = readPracticeResume(key);
  if (stored?.practiceSessionId !== practiceSessionId.value || stored?.currentIndex !== currentIndex.value
    || Object.keys(stored.sessionRecords || {}).length + Object.keys(stored.reviewedShortAnswers || {}).length !== stats.value.answered
    || !writeDrafts(key, practiceSessionId.value, drafts.value)) {
    exitError.value = '本机暂存失败，请检查浏览器存储空间或提交答案。';
    finishing.value = false;
    return;
  }
  await flushRemotePracticeResumeSync();
  exitIntent.value = null;
  finishing.value = false;
  bypassExit = true;
  if (resolveLeave) {
    resolveLeave(true);
    resolveLeave = null;
  } else returnToLibrary();
}

async function completePractice() {
  if (finishing.value || sessionSubmitting.value) return;
  finishing.value = true;
  exitError.value = '';
  try {
    if (perfectChapter.value && !resolveLeave) chapterSound = prepareChapterSound();
    if (!await submitCurrentPracticeSession()) return;
    if (shouldClearPracticeResumeOnExit(questions.value.length, stats.value.unanswered.length)) {
      await clearCurrentPracticeResume();
    } else {
      await flushRemotePracticeResumeSync();
    }
    exitIntent.value = null;
    if (resolveLeave) {
      resolveLeave(true);
      resolveLeave = null;
    } else {
      showSummary.value = true;
      if (perfectChapter.value && !disposed) answerHaptics(preferences.value.answerHaptics, 'perfect');
    }
  } finally {
    if (!showSummary.value || !perfectChapter.value) chapterSound?.stop();
    finishing.value = false;
  }
}

function resumeUnanswered(index: number) {
  if (!stats.value.unanswered.includes(index)) return;
  showSummary.value = false;
  sessionSubmitted.value = false;
  jumpToQuestion(index);
  resumeQuestionTimer();
}

function retryMistakes() {
  const mistakes = stats.value.mistakes.map(index => questions.value[index]);
  if (!mistakes.length) return;
  // Keep the original bank's unfinished session intact during a targeted retry.
  retrying.value = true;
  practiceSessionId.value = createPracticeSessionId();
  quizSessionRecords.value = {};
  reviewedShortAnswers.value = {};
  drafts.value = {};
  processingResults.value = false;
  sessionSubmitted.value = false;
  answerSubmitLocks.clear();
  elapsedBeforeSwitch.clear();
  currentIndex.value = 0;
  questions.value = mistakes;
  showSummary.value = false;
  restoreQuestionState();
  resetQuestionTimer();
}

</script>
