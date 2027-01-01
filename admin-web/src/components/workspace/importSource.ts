import { maxImportBytes, parseBankJson, validateBankFile } from '../../../../server/src/skills/qanda-import/scripts/format';
import example from '../../../../server/src/skills/qanda-import/references/example.json';
import { questionTypes } from './types';

export type ImportCounts = { questionCount: number; createdCount: number; updatedCount: number };
export type ImportPreview = ImportCounts & {
  version: string;
  subjectId: string | null;
  bankId: string | null;
  subjectName: string;
  bankName: string;
};
export type ImportResult = ImportCounts & { subject: { id: string }; bank: { id: string } };

export { maxImportBytes };
export const importExample = JSON.stringify(example, null, 2);

export function assertImportSize(body: Record<string, unknown>) {
  if (new TextEncoder().encode(JSON.stringify(body)).length > maxImportBytes) {
    throw new Error('本次导入超过 5 MB，请把题目分成多个文件后分别导入。');
  }
}

export function prepareImport(text: string, subjectId: string, bankId: string) {
  const payload = parseBankJson(text);
  const file = validateBankFile(payload, { subjectId, bankId }, true);
  // Both requests must use the original payload so preview and confirmation match.
  const body = { payload, subjectId: subjectId || undefined, bankId: bankId || undefined };
  assertImportSize(body);

  const examples = file.questions.slice(0, 3).map(row => {
    const type = row.type === 'markdown' ? 'python' : row.type;
    const title = type === 'python' ? row.question || row.title || row.stem || row.content || ''
      : row.type === 'reading' ? row.readingQuestion : row.question;
    return { type: questionTypes[type], title: title.slice(0, 160) };
  });
  return { body, subjectName: file.subject?.name || '', bankName: file.unit?.name || '', examples };
}
