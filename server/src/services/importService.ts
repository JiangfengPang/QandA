import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { normalizeJudgeOptionsForStorage } from '../utils/judge.js';
import { markdownDocumentBody } from '../utils/answerNormalization.js';
import {
  checkPassages, contentKey, decodeBankJson, importStem, validateBankFile,
  type BankFile, type ImportQuestion, type ImportTarget
} from '../skills/qanda-import/scripts/format.js';

type DirectorySubject = NonNullable<BankFile['subject']> & {
  units?: Array<NonNullable<BankFile['unit']> & { file?: string }>;
};

function encodeLegacyFileName(fileName: string) {
  return Array.from(fileName).map((char) => {
    if (/^[A-Za-z0-9._-]$/.test(char)) return char;
    const code = char.codePointAt(0)?.toString(16) || '';
    return `#U${code.padStart(4, '0')}`;
  }).join('');
}

async function readJsonFile<T>(dir: string, fileName: string): Promise<T> {
  const candidates = [path.join(dir, fileName), path.join(dir, encodeLegacyFileName(fileName))];
  for (const candidate of candidates) {
    try {
      return decodeBankJson(await fs.readFile(candidate)) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  throw new Error(`找不到题库文件：${fileName}`);
}

function prepareQuestion(question: ImportQuestion, sortOrder: number) {
  const type = question.type === 'markdown' ? 'python' : question.type;
  const options = question.type === 'judge' ? normalizeJudgeOptionsForStorage()
    : 'options' in question ? question.options.map(({ key, text }) => ({ label: key, content: text })) : [];
  let answerJson: string[] | string[][];
  if (question.type === 'fill') {
    const groups = question.blanks.map(blank => blank.answer);
    answerJson = groups.length === 1 ? groups[0] : groups;
  } else if (question.type === 'short') {
    answerJson = [question.answer.trim()];
  } else if (question.type === 'markdown' || question.type === 'python') {
    answerJson = [markdownDocumentBody(question.answer)];
  } else {
    answerJson = question.answer;
  }
  const correct = new Set(answerJson.flat());
  const data = {
    legacyId: question.id ?? null,
    type,
    typeLabel: question.typeLabel ?? (type === 'reading' ? '阅读理解' : null),
    difficulty: question.difficulty ?? null,
    score: question.score ?? 0,
    stem: importStem(question),
    answerJson,
    tagsJson: question.tags ?? [],
    explanation: question.explanation || null,
    rawJson: question as Prisma.InputJsonObject,
    sortOrder
  };
  return { data, options: options.map((option, index) => ({
    ...option, isCorrect: correct.has(option.label), sortOrder: index
  })) };
}

type Db = Prisma.TransactionClient;

async function matchSubject(db: Db, file: BankFile, target: ImportTarget) {
  if (target.subjectId) {
    const subject = await db.subject.findUnique({ where: { id: target.subjectId } });
    if (!subject) throw new Error('所选科目已不存在，请重新选择。');
    return subject;
  }
  if (!file.subject?.name?.trim()) throw new Error('JSON 缺少 subject.name，请指定目标科目。');
  const legacyId = file.subject.id;
  const match = legacyId && await db.subject.findUnique({ where: { legacyId } });
  if (match) return match;
  const rows = await db.subject.findMany({ where: { name: file.subject.name.trim() }, take: 2 });
  if (rows.length > 1) throw new Error('存在多个同名科目，请手动选择。');
  return rows[0] ?? null;
}

async function matchBank(db: Db, subjectId: string | undefined, file: BankFile, target: ImportTarget) {
  if (target.bankId) {
    if (!target.subjectId) throw new Error('指定题库时，请同时指定所属科目。');
    const bank = await db.bank.findFirst({ where: { id: target.bankId, subjectId } });
    if (!bank) throw new Error('所选题库已删除或已移至其他科目，请重新选择。');
    return bank;
  }
  if (!file.unit?.name?.trim()) throw new Error('JSON 缺少 unit.name，请指定目标题库。');
  if (!subjectId) return null;
  const legacyId = file.unit.id;
  const match = legacyId && await db.bank.findFirst({ where: { subjectId, legacyId } });
  if (match) return match;
  const rows = await db.bank.findMany({ where: { subjectId, name: file.unit.name.trim() }, take: 2 });
  if (rows.length > 1) throw new Error('存在多个同名题库，请手动选择。');
  return rows[0] ?? null;
}

async function planImport(db: Db, input: unknown, target: ImportTarget) {
  const file = validateBankFile(input, target, true);
  const questions = file.questions.map(prepareQuestion);
  const subject = await matchSubject(db, file, target);
  const bank = await matchBank(db, subject?.id, file, target);
  const subjectName = target.subjectId ? subject!.name : file.subject!.name;
  const bankName = target.bankId ? bank!.name : file.unit!.name;

  const passages = file.questions.filter(q => q.type === 'reading');
  const existing = bank ? await db.question.findMany({
    where: { bankId: bank.id },
    select: { id: true, legacyId: true, type: true, typeLabel: true, stem: true, sortOrder: true,
      updatedAt: true, score: true, rawJson: passages.length > 0 }
  }) : [];
  const matches = new Map<string, typeof existing[number] | null>();
  for (const row of existing) {
    const keys = [contentKey(row.type, row.stem, row.rawJson as ImportQuestion | null)];
    if (row.legacyId) keys.push('id:' + row.legacyId);
    for (const key of keys) matches.set(key, matches.has(key) ? null : row);
  }

  let nextOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
  const updates = new Map<string, Date>();
  const items = questions.map(({ data, options }, index) => {
    const question = file.questions[index];
    const key = data.legacyId ? 'id:' + data.legacyId : contentKey(data.type, data.stem, question);
    const match = matches.get(key);
    const label = '第 ' + (index + 1) + ' 题，';
    if (match === null) throw new Error(label + '匹配到多道题，请指定唯一的 id。');
    if (match && match.type !== data.type) throw new Error(label + '该 id 已用于另一题型，请核对题目 id。');
    if (match && updates.has(match.id)) throw new Error(label + '与文件中的另一道题指向同一条记录。');
    if (match) updates.set(match.id, match.updatedAt);
    const typeLabel = data.type === 'python' && match && question.typeLabel === undefined
      ? match.typeLabel : data.typeLabel;
    return {
      id: match?.id,
      data: { ...data, typeLabel, legacyId: data.legacyId || match?.legacyId || null, sortOrder: match?.sortOrder ?? nextOrder++ },
      options
    };
  });

  // The reading editor saves one stem, passage and score for all siblings.
  // Validate the resulting group, allowing replacement of an entire passage.
  if (passages.length) {
    const touched = new Set(passages.map(q => q.passageId));
    const retained = existing.flatMap(row => {
      if (row.type !== 'reading' || updates.has(row.id)) return [];
      const raw = row.rawJson as { passageId?: string; readingPassage?: string } | null;
      if (!raw?.passageId || !touched.has(raw.passageId)) return [];
      return [{ passageId: raw.passageId, readingPassage: raw.readingPassage ?? '', question: row.stem, score: row.score }];
    });
    checkPassages([...passages, ...retained]);
  }
  // Bind the preview to its source, destination and matched rows in input order.
  // Editing an unrelated question should not invalidate this import.
  const version = createHash('sha256').update(JSON.stringify([
    file, target.subjectId, target.bankId,
    subject?.id, subject?.updatedAt, bank?.id, bank?.updatedAt,
    [...updates]
  ])).digest('hex');
  const preview = {
    version,
    subjectId: subject?.id ?? null, subjectName,
    bankId: bank?.id ?? null, bankName,
    questionCount: items.length, createdCount: items.length - updates.size, updatedCount: updates.size
  };
  return { file, subject, bank, preview, items };
}

export async function previewLegacyBankJson(input: unknown, target: ImportTarget = {}) {
  return (await planImport(prisma, input, target)).preview;
}

export async function importLegacyBankJson(input: unknown, target: ImportTarget = {}, expected?: unknown) {
  const changed = '题库内容或导入目标已变化，请重新预览后再导入。';
  return prisma.$transaction(async tx => {
    const plan = await planImport(tx, input, target);
    const { preview, file } = plan;
    if (expected !== undefined && (!expected || typeof expected !== 'object' ||
      Object.entries(preview).some(([key, value]) => (expected as Record<string, unknown>)[key] !== value))) {
      throw new Error(changed);
    }
    let subject = plan.subject;
    if (!target.subjectId) {
      const data = {
        name: preview.subjectName,
        legacyId: subject?.legacyId || file.subject?.id || null,
        description: file.subject?.description ?? subject?.description ?? '',
        color: file.subject?.color || subject?.color || '#5b8def'
      };
      if (subject) subject = await tx.subject.update({ where: { id: subject.id }, data });
      else {
        const last = await tx.subject.aggregate({ _max: { sortOrder: true } });
        subject = await tx.subject.create({ data: { ...data, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
      }
    }
    if (!subject) throw new Error('所选科目已不存在。');

    let bank = plan.bank;
    if (!target.bankId) {
      const data = {
        name: preview.bankName,
        legacyId: bank?.legacyId || file.unit?.id || null,
        description: file.unit?.description ?? bank?.description ?? ''
      };
      if (bank) bank = await tx.bank.update({ where: { id: bank.id }, data });
      else {
        const subjectId = subject.id;
        const last = await tx.bank.aggregate({ where: { subjectId }, _max: { sortOrder: true } });
        bank = await tx.bank.create({ data: { ...data, subjectId, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
      }
    }
    if (!bank) throw new Error('所选题库已不存在。');

    for (const item of plan.items) {
      const data = { ...item.data, bankId: bank.id };
      if (item.id) {
        await tx.question.update({ where: { id: item.id }, data: {
          ...data, options: { deleteMany: {}, create: item.options }
        } });
      } else {
        await tx.question.create({ data: { ...data, options: { create: item.options } } });
      }
    }
    return { subject, bank, questionCount: preview.questionCount, createdCount: preview.createdCount, updatedCount: preview.updatedCount };
  }, {
    timeout: 120_000,
    // Keep a competing write from slipping between the version check and update.
    isolationLevel: expected === undefined ? undefined : Prisma.TransactionIsolationLevel.Serializable
  }).catch(error => {
    if (expected !== undefined && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw new Error(changed);
    }
    throw error;
  });
}

export async function importLegacyDirectory(dir: string) {
  const index = await readJsonFile<{ subjects: DirectorySubject[] }>(dir, 'index.json');
  let subjectCount = 0;
  let bankCount = 0;
  let questionCount = 0;

  for (let sIndex = 0; sIndex < (index.subjects || []).length; sIndex += 1) {
    const item = index.subjects[sIndex];
    const subject = await prisma.subject.upsert({
      where: { legacyId: item.id || `subject-${item.name}` },
      update: { name: item.name, description: item.description || '', color: item.color || '#5b8def', sortOrder: sIndex, isActive: true },
      create: { legacyId: item.id || `subject-${item.name}`, name: item.name, description: item.description || '', color: item.color || '#5b8def', sortOrder: sIndex, isActive: true }
    });
    subjectCount += 1;

    for (let uIndex = 0; uIndex < (item.units || []).length; uIndex += 1) {
      const unit = item.units![uIndex];
      if (!unit.file) continue;
      const bankJson = await readJsonFile<BankFile>(dir, unit.file);
      const result = await importLegacyBankJson(bankJson, { subjectId: subject.id });
      await prisma.bank.update({ where: { id: result.bank.id }, data: { sortOrder: uIndex, sourceFile: unit.file } });
      bankCount += 1;
      questionCount += result.questionCount;
    }
  }

  return { subjectCount, bankCount, questionCount };
}
