type ResumeStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type PracticeResumeQuestion = {
  id?: unknown;
  type?: unknown;
};

export type PracticeResumeSessionRecord = {
  correct: boolean;
  userAnswer: string[];
  answer: string[];
  explanation: string;
  clientAnswerId?: string;
  durationSeconds?: number;
  syncStatus?: 'pending' | 'synced' | 'failed';
};

export type PracticeResumeSnapshot = {
  version: 1;
  practiceSessionId?: string;
  scope?: string;
  submitted?: boolean;
  currentIndex: number;
  questionId: string;
  questionIds: string[];
  sessionRecords?: Record<string, PracticeResumeSessionRecord>;
  reviewedShortAnswers?: Record<string, string>;
  updatedAt: string;
};

type ResumeMeta = Pick<PracticeResumeSnapshot, 'practiceSessionId' | 'scope' | 'submitted' | 'reviewedShortAnswers'>;

const STORAGE_PREFIX = 'qanda_practice_resume:';

function storageAvailable(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function encodeKeyPart(value: unknown) {
  const text = String(value ?? '').trim() || '_';
  return encodeURIComponent(text);
}

function questionId(question: PracticeResumeQuestion | null | undefined) {
  return String(question?.id ?? '').trim();
}

function questionIds(questions: PracticeResumeQuestion[]) {
  return questions.map(questionId).filter(Boolean);
}

function normalizeSessionRecord(record: PracticeResumeSessionRecord | null | undefined) {
  if (!record || typeof record.correct !== 'boolean') return null;
  return {
    correct: record.correct,
    userAnswer: Array.isArray(record.userAnswer) ? record.userAnswer.map((item) => String(item)) : [],
    answer: Array.isArray(record.answer) ? record.answer.map((item) => String(item)) : [],
    explanation: String(record.explanation || ''),
    ...(record.durationSeconds == null ? {} : { durationSeconds: Math.min(1800, Math.max(0, Math.round(Number(record.durationSeconds) || 0))) }),
    ...(record.clientAnswerId ? { clientAnswerId: String(record.clientAnswerId) } : {}),
    ...(record.syncStatus === 'pending' || record.syncStatus === 'synced' || record.syncStatus === 'failed'
      ? { syncStatus: record.syncStatus }
      : {})
  };
}

function normalizeSessionRecords(value: unknown, questions?: PracticeResumeQuestion[]) {
  const source = value && typeof value === 'object' ? value as Record<string, PracticeResumeSessionRecord> : {};
  const records: Record<string, PracticeResumeSessionRecord> = {};
  const gradedIds = questions && new Set(questionIds(questions.filter(q => q.type !== 'python' && q.type !== 'short')));

  for (const [id, record] of Object.entries(source)) {
    const questionKey = String(id || '').trim();
    const normalized = normalizeSessionRecord(record);
    if (!questionKey || !normalized) continue;
    if (gradedIds && !gradedIds.has(questionKey)) continue;
    records[questionKey] = normalized;
  }

  return records;
}

function normalizeReviewedShortAnswers(value: unknown, allowedIds?: Set<string>) {
  const notes: Record<string, string> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return notes;
  for (const [key, note] of Object.entries(value)) {
    const id = key.trim();
    if (!id || id.length > 191 || (allowedIds && !allowedIds.has(id))) continue;
    // An empty note means the learner viewed the reference answer without typing.
    if (typeof note === 'string' && note.length <= 5000) notes[id] = note;
  }
  return notes;
}

function parseSnapshot(value: string | null): PracticeResumeSnapshot | null {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as PracticeResumeSnapshot;
    if (parsed?.version !== 1) return null;
    if (!Number.isInteger(parsed.currentIndex)) return null;
    if (!String(parsed.questionId || '').trim()) return null;
    if (!Array.isArray(parsed.questionIds)) return null;
    const ids = parsed.questionIds.map((item) => String(item)).filter(Boolean);
    const reviewedShortAnswers = normalizeReviewedShortAnswers(parsed.reviewedShortAnswers, new Set(ids));
    return {
      version: 1,
      practiceSessionId: parsed.practiceSessionId ? String(parsed.practiceSessionId).slice(0, 191) : undefined,
      scope: parsed.scope ? String(parsed.scope).slice(0, 120) : undefined,
      submitted: Boolean(parsed.submitted),
      currentIndex: parsed.currentIndex,
      questionId: String(parsed.questionId),
      questionIds: ids,
      sessionRecords: normalizeSessionRecords(parsed.sessionRecords),
      ...(Object.keys(reviewedShortAnswers).length ? { reviewedShortAnswers } : {}),
      updatedAt: String(parsed.updatedAt || '')
    };
  } catch {
    return null;
  }
}

export function practiceResumeUpdatedAt(snapshot: PracticeResumeSnapshot | null | undefined) {
  const timestamp = Date.parse(String(snapshot?.updatedAt || ''));
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function newerPracticeResume(
  left: PracticeResumeSnapshot | null | undefined,
  right: PracticeResumeSnapshot | null | undefined
) {
  if (!left) return right || null;
  if (!right) return left;
  return practiceResumeUpdatedAt(right) > practiceResumeUpdatedAt(left) ? right : left;
}

export function buildPracticeResumeKey(userKey: unknown, parts: unknown[]) {
  return `${STORAGE_PREFIX}${[userKey || 'anonymous', ...parts].map(encodeKeyPart).join(':')}`;
}

export function readPracticeResume(key: string, storage: ResumeStorage | null = storageAvailable()) {
  if (!key || !storage) return null;
  return parseSnapshot(storage.getItem(key));
}

export function savePracticeResume(
  key: string,
  questions: PracticeResumeQuestion[],
  currentIndex: number,
  sessionRecords?: Record<string, PracticeResumeSessionRecord>,
  metaOrStorage: ResumeMeta | ResumeStorage | null = {},
  storage?: ResumeStorage | null
) {
  const looksLikeStorage = metaOrStorage
    && typeof (metaOrStorage as ResumeStorage).getItem === 'function'
    && typeof (metaOrStorage as ResumeStorage).setItem === 'function';
  const meta = looksLikeStorage ? {} : (metaOrStorage || {}) as ResumeMeta;
  const targetStorage = looksLikeStorage ? metaOrStorage as ResumeStorage : storage ?? storageAvailable();
  if (!key || !targetStorage || !questions.length) return null;

  const safeIndex = Math.max(0, Math.min(currentIndex, questions.length - 1));
  const currentQuestionId = questionId(questions[safeIndex]);
  if (!currentQuestionId) return null;

  const ids = questionIds(questions);
  const reviewedShortAnswers = practiceResumeShortAnswersFromSnapshot(meta, questions);

  const snapshot: PracticeResumeSnapshot = {
    version: 1,
    practiceSessionId: meta.practiceSessionId ? String(meta.practiceSessionId).slice(0, 191) : undefined,
    scope: meta.scope ? String(meta.scope).slice(0, 120) : undefined,
    submitted: Boolean(meta.submitted),
    currentIndex: safeIndex,
    questionId: currentQuestionId,
    questionIds: ids,
    sessionRecords: normalizeSessionRecords(sessionRecords, questions),
    ...(Object.keys(reviewedShortAnswers).length ? { reviewedShortAnswers } : {}),
    updatedAt: new Date().toISOString()
  };

  try {
    targetStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Practice must keep working even when localStorage is full or disabled.
  }

  return snapshot;
}

export function writePracticeResumeSnapshot(
  key: string,
  snapshot: PracticeResumeSnapshot | null,
  storage: ResumeStorage | null = storageAvailable()
) {
  if (!key || !snapshot || !storage) return;
  try {
    storage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Ignore storage errors.
  }
}

export function clearPracticeResume(key: string, storage: ResumeStorage | null = storageAvailable()) {
  if (!key || !storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

export function clearPracticeResumesForUser(
  userKey: string,
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'> | null = storageAvailable()
) {
  if (!userKey?.trim() || !storage) return false;
  const prefix = buildPracticeResumeKey(userKey, []) + ':';
  const keys: string[] = [];
  try {
    // A removal can reorder storage indexes. Collect snapshots and orphaned drafts first.
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(prefix)) keys.push(key);
    }
  } catch {
    return false;
  }
  let cleared = true;
  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      cleared = false;
    }
  }
  return cleared;
}

export function shouldClearPracticeResumeOnExit(questionCount: number, unansweredQuestionCount: number) {
  return questionCount > 0 && unansweredQuestionCount <= 0;
}

export function resolvePracticeResumeIndex(
  key: string,
  questions: PracticeResumeQuestion[],
  storage: ResumeStorage | null = storageAvailable()
) {
  const snapshot = readPracticeResume(key, storage);
  return resolvePracticeResumeSnapshotIndex(snapshot, questions);
}

export function resolvePracticeResumeSnapshotIndex(
  snapshot: PracticeResumeSnapshot | null,
  questions: PracticeResumeQuestion[]
) {
  if (!snapshot || !questions.length) return null;

  const byId = new Map<string, number>();
  questions.forEach((question, index) => {
    const id = questionId(question);
    if (id && !byId.has(id)) byId.set(id, index);
  });

  const matchedIndex = byId.get(snapshot.questionId);
  if (typeof matchedIndex === 'number') return matchedIndex;

  if (snapshot.currentIndex >= 0 && snapshot.currentIndex < questions.length) {
    return snapshot.currentIndex;
  }

  return null;
}

function resumeProgress<T extends PracticeResumeQuestion>(
  snapshot: PracticeResumeSnapshot | null,
  questions: T[],
  isAutoAnswered: (question: T) => boolean
) {
  const records = practiceResumeSessionRecordsFromSnapshot(snapshot, questions);
  const reviewed = practiceResumeShortAnswersFromSnapshot(snapshot, questions);
  const index = questions.findIndex((question) => {
    if (isAutoAnswered(question)) return false;
    const id = questionId(question);
    return !Object.hasOwn(question.type === 'short' ? reviewed : records, id);
  });
  return {
    firstUnanswered: index >= 0 ? index : null,
    hasProgress: Object.keys(records).length > 0 || Object.keys(reviewed).length > 0
  };
}

export function resolvePracticeResumeFirstUnansweredIndex<T extends PracticeResumeQuestion>(
  snapshot: PracticeResumeSnapshot | null,
  questions: T[],
  isAutoAnswered: (question: T) => boolean = () => false
) {
  if (!snapshot || !questions.length) return null;
  return resumeProgress(snapshot, questions, isAutoAnswered).firstUnanswered;
}

export function resolvePracticeResumeRestoreIndex<T extends PracticeResumeQuestion>(
  snapshot: PracticeResumeSnapshot | null,
  questions: T[],
  isAutoAnswered: (question: T) => boolean = () => false
) {
  const { firstUnanswered, hasProgress } = resumeProgress(snapshot, questions, isAutoAnswered);
  const savedIndex = resolvePracticeResumeSnapshotIndex(snapshot, questions);
  return hasProgress ? firstUnanswered ?? savedIndex ?? 0 : savedIndex;
}

export function isPracticeResumeSnapshotComplete<T extends PracticeResumeQuestion>(
  snapshot: PracticeResumeSnapshot | null,
  questions: T[],
  isAutoAnswered: (question: T) => boolean = () => false
) {
  if (!snapshot || !questions.length) return false;
  return resolvePracticeResumeFirstUnansweredIndex(snapshot, questions, isAutoAnswered) === null;
}

export function shouldAskToRestorePracticeResume(
  snapshot: PracticeResumeSnapshot | null,
  questions: PracticeResumeQuestion[],
  resolvedIndex: number | null
) {
  if (!snapshot || !questions.length || resolvedIndex === null) return false;
  if (resolvedIndex > 0) return true;
  return resumeProgress(snapshot, questions, () => false).hasProgress;
}

export function shouldSavePracticeResumeSnapshot(
  currentIndex: number,
  sessionRecords?: Record<string, PracticeResumeSessionRecord>,
  reviewedShortAnswers?: Record<string, string>
) {
  if (currentIndex > 0) return true;
  return Object.keys(normalizeSessionRecords(sessionRecords)).length > 0
    || Object.keys(normalizeReviewedShortAnswers(reviewedShortAnswers)).length > 0;
}

export function readPracticeResumeSessionRecords(
  key: string,
  questions: PracticeResumeQuestion[],
  storage: ResumeStorage | null = storageAvailable()
) {
  const snapshot = readPracticeResume(key, storage);
  return practiceResumeSessionRecordsFromSnapshot(snapshot, questions);
}

export function practiceResumeSessionRecordsFromSnapshot(
  snapshot: PracticeResumeSnapshot | null,
  questions: PracticeResumeQuestion[]
) {
  if (!snapshot?.sessionRecords || !questions.length) return {};
  return normalizeSessionRecords(snapshot.sessionRecords, questions);
}

export function practiceResumeShortAnswersFromSnapshot(
  snapshot: Pick<PracticeResumeSnapshot, 'reviewedShortAnswers'> | null,
  questions: PracticeResumeQuestion[]
): Record<string, string> {
  if (!snapshot?.reviewedShortAnswers || !questions.length) return {};
  const ids = new Set(questionIds(questions.filter(question => question.type === 'short')));
  return normalizeReviewedShortAnswers(snapshot.reviewedShortAnswers, ids);
}

export function applySavedPracticeQuestionOrder<T extends PracticeResumeQuestion>(
  key: string,
  questions: T[],
  storage: ResumeStorage | null = storageAvailable()
) {
  const snapshot = readPracticeResume(key, storage);
  return applyPracticeResumeSnapshotQuestionOrder(snapshot, questions);
}

export function applyPracticeResumeSnapshotQuestionOrder<T extends PracticeResumeQuestion>(
  snapshot: PracticeResumeSnapshot | null,
  questions: T[]
) {
  if (!snapshot?.questionIds.length || !questions.length) return null;

  const remaining = new Map<string, T>();
  for (const question of questions) {
    const id = questionId(question);
    if (id && !remaining.has(id)) remaining.set(id, question);
  }

  const ordered: T[] = [];
  for (const id of snapshot.questionIds) {
    const matched = remaining.get(id);
    if (!matched) continue;
    ordered.push(matched);
    remaining.delete(id);
  }

  if (!ordered.length) return null;

  for (const question of questions) {
    const id = questionId(question);
    if (!id || !remaining.has(id)) continue;
    ordered.push(question);
    remaining.delete(id);
  }

  return ordered;
}
