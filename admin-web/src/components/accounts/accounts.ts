export interface Account {
  id: string;
  nickname: string;
  email: string | null;
  isActive: boolean;
  nicknameViolation: boolean;
  createdAt: string;
}

export interface AdminAccount extends Account {
  username: string;
}

export interface Student extends Account {
  aiTutorEnabled?: boolean;
  lastActiveAt: string | null;
}

export interface StudentStats {
  answerCount: number;
  correctCount: number;
  accuracy: number;
  wrongCount: number;
  favoriteCount: number;
  durationSeconds: number;
  lastAnsweredAt: string | null;
}

export interface Summary {
  total: number;
  activeCount: number;
  inactiveCount: number;
  nicknameViolationCount: number;
  activeToday: number;
  activeSevenDays: number;
  inactiveThirtyDays: number;
}

export interface UserDetail {
  user: Student;
  stats: StudentStats;
  recentAnswers: Array<{
    id: string;
    subjectName: string;
    bankName: string;
    questionStem: string;
    isCorrect: boolean;
    durationSeconds: number;
    createdAt: string;
  }>;
}

export type StudentRow = Student & StudentStats;
export type SortBy = 'answerCount' | 'accuracy' | 'wrongCount' | 'favoriteCount' | 'lastActiveAt' | 'createdAt';
export type AccountAction = 'enable' | 'disable' | 'resetNickname';

export function sortStudents(rows: StudentRow[], by: SortBy | '', ascending: boolean) {
  if (!by) return rows;
  return [...rows].sort((a, b) => {
    const left = a[by];
    const right = b[by];
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    const diff = typeof left === 'string' ? left.localeCompare(String(right)) : left - Number(right);
    return ascending ? diff : -diff;
  });
}

export function studentFilters() {
  return { status: '', nicknameStatus: '', recentActive: '', dates: null as [string, string] | null };
}

export function userParams(filters: ReturnType<typeof studentFilters>) {
  const query = new URLSearchParams();
  const { status, nicknameStatus, recentActive, dates } = filters;
  if (status) query.set('status', status);
  if (nicknameStatus) query.set('nicknameStatus', nicknameStatus);
  if (recentActive) query.set('recentActive', recentActive);
  // Use the same calendar day as the registration timestamp shown in the table.
  if (dates?.[0] && dates[1]) {
    query.set('registeredStartAt', dates[0] + 'T00:00:00.000+08:00');
    query.set('registeredEndAt', dates[1] + 'T23:59:59.999+08:00');
  }
  return query;
}

export function relativeTime(value?: string | null) {
  if (!value) return '从未活跃';
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '—';
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (seconds < 60) return '刚刚';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`;
  return `${Math.floor(seconds / 86400)} 天前`;
}

export function formatDuration(seconds: number) {
  const value = Math.max(0, Number(seconds || 0));
  if (value < 60) return `${value} 秒`;
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  return hours ? `${hours} 小时 ${minutes} 分` : `${minutes} 分钟`;
}
