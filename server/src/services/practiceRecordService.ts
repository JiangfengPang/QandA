import { invalidateAdminActivityCaches } from './adminAnalyticsService.js';
import { invalidatePracticeReviewSummaryCache } from './practiceStatsService.js';
import { acquireActivityAggregationLock } from './activityAggregationService.js';
import { prisma } from '../db/prisma.js';
import { formatQuestion } from './questionService.js';
import { isAnswerCorrect, isFillAnswerCorrect, normalizeAnswer } from '../utils/answer.js';
import { HttpError } from '../utils/http.js';
import {
  UNGRADED_QUESTION_TYPES,
  assertPracticeSelectedAnswerAllowed,
  normalizeAnswerForObjectiveType,
  normalizeSelectedForPracticeStorage
} from '../utils/answerNormalization.js';

export { assertPracticeSelectedAnswerAllowed, normalizeSelectedForPracticeStorage };

function questionInclude(userId: string) {
  return {
    bank: { include: { subject: true } },
    options: { orderBy: { sortOrder: 'asc' as const } },
    favorites: { where: { userId } },
    wrongs: { where: { userId } },
    answers: { where: { userId }, orderBy: { createdAt: 'desc' as const }, take: 1 }
  };
}

async function scopedQuestionIds(subjectId: string) {
  const rows = await prisma.question.findMany({
    where: { isActive: true, bank: { subjectId, isActive: true, subject: { isActive: true } } },
    select: { id: true }
  });
  return rows.map((item) => item.id);
}

function normalizeClientAnswerId(value?: string) {
  const text = String(value || '').trim();
  return text || undefined;
}

function normalizeAnswerArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  if (value === null || value === undefined) return [];
  return [String(value).trim()].filter(Boolean);
}

function fillAnswerDisplayArray(answer: unknown): string[] {
  if (Array.isArray(answer) && answer.some((item) => Array.isArray(item))) {
    return answer
      .map((item) => normalizeAnswerArray(item).join(' / '))
      .filter(Boolean);
  }
  return normalizeAnswerArray(answer);
}

export type PracticeQueueLease = { kind: 'answer' | 'session'; id: string; lockedAt: Date };

export class UngradedQuestionError extends HttpError {
  constructor(readonly questionIds: string[], type: string) {
    super(type === 'short' ? '简答题只供对照参考答案，无需判分' : '文档无需判分', 400, 'UNGRADED_QUESTION');
  }
}

// Reject a mixed batch before any writes. The worker also checks the current
// question type at submission time in case an editor changed it after enqueue.
export async function assertGradedBatch(items: { questionId: string }[]) {
  const ids = [...new Set(items.map(item => item.questionId.trim()))];
  const ungraded = await prisma.question.findMany({
    where: { id: { in: ids }, type: { in: UNGRADED_QUESTION_TYPES } },
    select: { id: true, type: true }
  });
  if (ungraded.length) throw new UngradedQuestionError(ungraded.map(question => question.id), ungraded[0].type);
}

export async function submitPracticeAnswer(userId: string, questionId: string, selected: unknown, durationSeconds = 0, clientAnswerId?: string, lease?: PracticeQueueLease) {
  const safeClientAnswerId = normalizeClientAnswerId(clientAnswerId);
  const [question, user] = await Promise.all([
    prisma.question.findFirst({
      where: { id: questionId, isActive: true, bank: { isActive: true, subject: { isActive: true } } },
      include: { options: { select: { label: true } } }
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { autoAddWrong: true } })
  ]);
  if (!question) throw new HttpError('题目不存在或已停用', 404);

  if (UNGRADED_QUESTION_TYPES.includes(question.type)) throw new UngradedQuestionError([question.id], question.type);
  const selectedForStorage = normalizeSelectedForPracticeStorage(question.type, selected);
  if (['single', 'multiple', 'judge', 'reading'].includes(question.type)) {
    assertPracticeSelectedAnswerAllowed(question.type, selectedForStorage, question.options.map((option) => option.label));
  }
  const answerForCheck = question.type === 'judge' ? normalizeAnswerForObjectiveType(question.type, question.answerJson) : question.answerJson;
  const correct = question.type === 'fill'
    ? isFillAnswerCorrect(selectedForStorage, answerForCheck)
    : isAnswerCorrect(selectedForStorage, answerForCheck);
  let writeResult: { recorded: boolean; correct: boolean };
  try {
    writeResult = await prisma.$transaction(async (tx) => {
      if (lease) {
        // Lock the queue row until this answer commits. A cleared/expired job cannot recreate records.
        const rows = lease.kind === 'session'
          ? await tx.$queryRaw<Array<{ status: string; lockedAt: Date | null }>>`SELECT status, lockedAt FROM PracticeAnswerSubmissionQueue WHERE id = ${lease.id} FOR UPDATE`
          : await tx.$queryRaw<Array<{ status: string; lockedAt: Date | null }>>`SELECT status, lockedAt FROM PracticeAnswerQueueItem WHERE id = ${lease.id} FOR UPDATE`;
        if (rows[0]?.status !== 'processing' || rows[0]?.lockedAt?.getTime() !== lease.lockedAt.getTime()) {
          throw new HttpError('答案处理任务已更新或清除', 409);
        }
      }
      if (safeClientAnswerId) {
        const existing = await tx.userAnswer.findUnique({
          where: { userId_clientAnswerId: { userId, clientAnswerId: safeClientAnswerId } },
          select: { questionId: true, isCorrect: true }
        });
        if (existing) {
          if (existing.questionId !== question.id) {
            throw new HttpError('重复提交标识已用于其他题目', 409);
          }
          return { recorded: false, correct: existing.isCorrect };
        }
      }

      await tx.userAnswer.create({
        data: {
          userId,
          questionId: question.id,
          clientAnswerId: safeClientAnswerId,
          selectedJson: selectedForStorage,
          isCorrect: correct,
          durationSeconds: Math.max(0, Math.min(Math.floor(Number(durationSeconds) || 0), 30 * 60))
        }
      });

      if (!correct && (user?.autoAddWrong ?? true)) {
        await tx.wrongQuestion.upsert({
          where: { userId_questionId: { userId, questionId: question.id } },
          update: { wrongCount: { increment: 1 }, lastAnsweredAt: new Date() },
          create: { userId, questionId: question.id, wrongCount: 1 }
        });
      }

      return { recorded: true, correct };
    });
  } catch (error) {
    if (safeClientAnswerId && (error as { code?: string }).code === 'P2002') {
      const existing = await prisma.userAnswer.findUnique({
        where: { userId_clientAnswerId: { userId, clientAnswerId: safeClientAnswerId } },
        select: { questionId: true, isCorrect: true }
      });
      if (existing) {
        if (existing.questionId !== question.id) {
          throw new HttpError('重复提交标识已用于其他题目', 409);
        }
        writeResult = { recorded: false, correct: existing.isCorrect };
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }

  return {
    correct: writeResult.correct,
    answer: question.type === 'fill' ? fillAnswerDisplayArray(answerForCheck) : normalizeAnswer(answerForCheck),
    explanation: question.explanation,
    recorded: writeResult.recorded
  };
}

export async function toggleFavoriteQuestion(userId: string, questionId: string, desiredFavorite?: boolean) {
  const question = await prisma.question.findFirst({
    where: { id: questionId, isActive: true, bank: { isActive: true, subject: { isActive: true } } },
    select: { id: true }
  });
  if (!question) throw new HttpError('题目不存在或已停用', 404);

  function result(favorite: boolean) {
    invalidatePracticeReviewSummaryCache(userId);
    return { favorite };
  }

  if (desiredFavorite === true) {
    await prisma.userFavorite.upsert({
      where: { userId_questionId: { userId, questionId } },
      update: {},
      create: { userId, questionId }
    });
    return result(true);
  }

  if (desiredFavorite === false) {
    await prisma.userFavorite.deleteMany({ where: { userId, questionId } });
    return result(false);
  }

  const existed = await prisma.userFavorite.findUnique({
    where: { userId_questionId: { userId, questionId } },
    select: { id: true }
  });
  if (existed) {
    await prisma.userFavorite.deleteMany({ where: { userId, questionId } });
    return result(false);
  }

  try {
    await prisma.userFavorite.create({ data: { userId, questionId } });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return result(true);
    throw error;
  }
  return result(true);
}

export async function removeWrongQuestion(userId: string, questionId: string) {
  await prisma.wrongQuestion.deleteMany({ where: { userId, questionId } });
  invalidatePracticeReviewSummaryCache(userId);
  return { removed: true };
}

export async function clearWrongQuestions(userId: string, subjectId?: string) {
  const questionId = subjectId ? { in: await scopedQuestionIds(subjectId) } : undefined;
  await prisma.wrongQuestion.deleteMany({ where: { userId, questionId } });
  invalidatePracticeReviewSummaryCache(userId);
  return { cleared: true };
}

export async function removeFavoriteQuestion(userId: string, questionId: string) {
  await prisma.userFavorite.deleteMany({ where: { userId, questionId } });
  invalidatePracticeReviewSummaryCache(userId);
  return { removed: true };
}

export async function clearFavoriteQuestions(userId: string, subjectId?: string) {
  const questionId = subjectId ? { in: await scopedQuestionIds(subjectId) } : undefined;
  await prisma.userFavorite.deleteMany({ where: { userId, questionId } });
  invalidatePracticeReviewSummaryCache(userId);
  return { cleared: true };
}

export async function clearPracticeRecords(userId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.practiceAnswerSubmissionQueue.deleteMany({ where: { userId } });
    await tx.practiceAnswerQueueItem.deleteMany({ where: { userId } });
    await acquireActivityAggregationLock(tx);
    await tx.practiceSession.deleteMany({ where: { userId } });
    await tx.userPracticeSession.deleteMany({ where: { userId } });
    await tx.userAnswer.deleteMany({ where: { userId } });
    await tx.userDailyActivityStat.deleteMany({ where: { userId } });
    await tx.wrongQuestion.deleteMany({ where: { userId } });
    await tx.userFavorite.deleteMany({ where: { userId } });
  });
  invalidatePracticeReviewSummaryCache(userId);
  invalidateAdminActivityCaches();
  return { cleared: true };
}

export async function listFavoriteQuestions(userId: string) {
  const rows = await prisma.userFavorite.findMany({
    where: { userId, question: { isActive: true, bank: { isActive: true, subject: { isActive: true } } } },
    orderBy: { createdAt: 'desc' },
    include: { question: { include: questionInclude(userId) } }
  });
  return rows.map((row) => formatQuestion(row.question, userId));
}

export async function listWrongQuestions(userId: string) {
  const rows = await prisma.wrongQuestion.findMany({
    where: { userId, question: { type: { notIn: UNGRADED_QUESTION_TYPES }, isActive: true, bank: { isActive: true, subject: { isActive: true } } } },
    orderBy: { lastAnsweredAt: 'desc' },
    include: { question: { include: questionInclude(userId) } }
  });
  return rows.map((row) => formatQuestion(row.question, userId));
}
