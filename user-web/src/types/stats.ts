export type DailyTrend = {
  date: string;
  label: string;
  answerCount: number;
  correctCount: number;
  accuracy: number;
};


export type SubjectOverview = {
  notStarted: number;
  inProgress: number;
  completed: number;
};

export type RecentBank = {
  id: string;
  subjectId?: string;
  subjectName?: string;
  name: string;
  questionCount: number;
  lastAnsweredAt?: string;
};

export type SubjectStat = {
  id: string;
  name: string;
  color?: string | null;
  bankCount?: number;
  totalQuestionCount: number;
  gradedQuestionCount?: number;
  answerCount: number;
  correctCount: number;
  wrongCount?: number;
  accuracy: number;
  wrongQuestionCount: number;
  favoriteCount: number;
};

export type StatsPayload = {
  totalQuestionCount: number;
  gradedQuestionCount?: number;
  subjectCount: number;
  bankCount: number;
  answerCount: number;
  answerRecordCount: number;
  correctCount: number;
  wrongCount: number;
  accuracy: number;
  favoriteCount: number;
  wrongQuestionCount: number;
  pendingAnswerCount: number;
  queuedAnswerCount: number;
  syncing: boolean;
  totalDurationSeconds: number;
  dailyTrend: DailyTrend[];
  subjectStats: SubjectStat[];
  weakSubjects: SubjectStat[];
  subjectOverview: SubjectOverview;
  recentBank: RecentBank | null;
};

export type LearningAdvice = {
  type: 'danger' | 'warn' | 'blue' | 'ok';
  icon: string;
  title: string;
  desc: string;
};

export const defaultStatsPayload = (): StatsPayload => ({
  totalQuestionCount: 0,
  subjectCount: 0,
  bankCount: 0,
  answerCount: 0,
  answerRecordCount: 0,
  correctCount: 0,
  wrongCount: 0,
  accuracy: 0,
  favoriteCount: 0,
  wrongQuestionCount: 0,
  pendingAnswerCount: 0,
  queuedAnswerCount: 0,
  syncing: false,
  totalDurationSeconds: 0,
  dailyTrend: [],
  subjectStats: [],
  weakSubjects: [],
  subjectOverview: { notStarted: 0, inProgress: 0, completed: 0 },
  recentBank: null
});

type ProgressCounts = Pick<SubjectStat, 'totalQuestionCount' | 'gradedQuestionCount' | 'answerCount'> & {
  pendingAnswerCount?: number;
};

// Older API responses have only a catalog total. An explicit zero means that
// the content is available for study but none of it contributes to progress.
export function gradedTotal(stats: Pick<ProgressCounts, 'totalQuestionCount' | 'gradedQuestionCount'>) {
  return Math.max(0, Number(stats.gradedQuestionCount ?? stats.totalQuestionCount) || 0);
}

export function bankProgress(bank: { questionCount: number; gradedQuestionCount?: number; answeredCount: number }) {
  const graded = bank.gradedQuestionCount ?? bank.questionCount;
  return {
    graded,
    completed: graded > 0 && bank.answeredCount >= graded,
    unfinished: bank.answeredCount < graded
  };
}

export function answeredCountForDisplay(stats: ProgressCounts) {
  const total = gradedTotal(stats);
  const answered = Math.max(0, Number(stats.answerCount || 0));
  const pending = Math.max(0, Number(stats.pendingAnswerCount || 0));
  if (!total && stats.gradedQuestionCount == null) return answered + pending;
  return Math.min(total, answered + pending);
}

export function completionRateForDisplay(stats: ProgressCounts) {
  const total = gradedTotal(stats);
  if (!total) return 0;
  return Math.min(100, Math.round((answeredCountForDisplay(stats) / total) * 100));
}
