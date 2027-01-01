// Shared by the admin preview, server and offline Skill. Keep this module dependency-free.
export const maxImportBytes = 5 * 1024 * 1024;
export const maxShortAnswerLength = 5000;
export type ImportTarget = { subjectId?: string; bankId?: string };
type Name = { id?: string; name: string; description?: string };
type Option = { key: string; text: string };
type Blank = {
  id?: string; label?: string; prompt?: string; answer: string[];
  pronunciation?: { text: string; lang: string; phonetic?: string };
};
type Common = {
  id?: string; typeLabel?: string; question: string; score?: number; tags?: string[];
  difficulty?: string; explanation?: string;
};
type Reading = { passageId: string; readingQuestion: string; readingPassage: string };
export type ImportQuestion = Common & Partial<Reading> & {
  // Only the separate document editor uses these title fields.
  title?: string; stem?: string; content?: string;
} & (
  | { type: 'single' | 'multiple'; options: Option[]; answer: string[] }
  | { type: 'reading'; options: Option[]; answer: string[] } & Reading
  | { type: 'judge'; answer: string[] }
  | { type: 'fill'; blanks: Blank[] }
  | { type: 'short'; answer: string }
  | { type: 'python'; answer: string | string[] }
  | { type: 'markdown'; answer: string | string[] }
);
export type BankFile = {
  version?: 1; source?: string; subject?: Name & { color?: string }; unit?: Name;
  questions: ImportQuestion[];
};

type Row = Record<string, unknown>;
function object(value: unknown, name: string): asserts value is Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(name + ' 必须是对象。');
}

function fields(row: Row, allowed: string[], name: string) {
  const extra = Object.keys(row).find(key => !allowed.includes(key));
  if (extra === undefined) return;
  const hint = name === '选项' ? '必须使用 { "key": "A", "text": "..." }。'
    : '允许的字段为 ' + allowed.join('、') + '。';
  throw new Error(name + ' 不支持字段 ' + extra + '。' + hint);
}

const encoder = new TextEncoder();
export function decodeBankJson(bytes: Uint8Array): unknown {
  if (bytes.length > maxImportBytes) throw new Error('文件超过 5 MB，请分成多个文件。');
  let source: string;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('题库文件必须使用有效的 UTF-8 编码。');
  }
  return parseBankJson(source);
}

function text(value: unknown, name: string, limit = Infinity, allowEmpty = false): asserts value is string {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) {
    throw new Error(name + (allowEmpty ? ' 必须是字符串。' : ' 必须是非空字符串。'));
  }
  if (value.length > limit) throw new Error(name + ' 不能超过 ' + limit + ' 个字符。');
}

// MySQL TEXT is limited by bytes. Chinese characters and emoji take multiple bytes.
function dbText(value: unknown, name: string, allowEmpty = false): asserts value is string {
  text(value, name, Infinity, allowEmpty);
  if (encoder.encode(value).length > 65535) throw new Error(name + ' 超出 65535 字节存储上限。');
}
function token(value: unknown, name: string, limit: number): asserts value is string {
  text(value, name, limit);
  if (value !== value.trim()) throw new Error(name + ' 不能包含首尾空白。');
}

export function parseBankJson(source: string): unknown {
  if (encoder.encode(source).length > maxImportBytes) throw new Error('文件超过 5 MB，请分成多个文件。');
  const json = source.replace(/^\uFEFF/, '');
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (cause) {
    const line = cause instanceof Error && cause.message.match(/line (\d+) column (\d+)/);
    const where = line ? '第 ' + line[1] + ' 行第 ' + line[2] + ' 列附近' : '';
    throw new Error('JSON ' + where + '格式有误，请检查引号、逗号和括号。');
  }
  // JSON.parse silently takes the last duplicate field, which can change a grade.
  const objects: Set<string>[] = [];
  for (const match of json.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}]/g)) {
    if (match[0] === '{') objects.push(new Set());
    else if (match[0] === '}') objects.pop();
    else if (match[1]) {
      const key = JSON.parse(match[0].slice(0, -match[1].length));
      const keys = objects[objects.length - 1];
      if (keys.has(key)) {
        const line = json.slice(0, match.index).split('\n').length;
        throw new Error('JSON 第 ' + line + ' 行字段 ' + key + ' 重复。');
      }
      keys.add(key);
    }
  }
  return data;
}

function destination(row: unknown, name: 'subject' | 'unit') {
  object(row, name);
  const subject = name === 'subject';
  fields(row, subject ? ['id', 'name', 'description', 'color'] : ['id', 'name', 'description'], name);
  token(row.name, name + '.name', subject ? 120 : 180);
  if (row.id !== undefined) token(row.id, name + '.id', subject ? 80 : 100);
  if (row.description !== undefined) dbText(row.description, name + '.description', true);
  if (row.color !== undefined) token(row.color, 'subject.color', 32);
}

function answers(value: unknown, name: string): string[] {
  if (!Array.isArray(value) || !value.length || value.length > 20) {
    throw new Error(name + ' 必须使用 answer 数组，包含 1 至 20 个字符串。');
  }
  value.forEach((item, i) => token(item, name + '[' + i + ']', 5000));
  if (new Set(value).size !== value.length) throw new Error(name + ' 不能包含重复项。');
  return value;
}

function checkFill(blanks: unknown) {
  if (!Array.isArray(blanks) || !blanks.length || blanks.length > 20) {
    throw new Error('填空题须提供 blanks 数组，包含 1 至 20 个空。');
  }
  const ids = new Set<string>();
  blanks.forEach((blank, i) => {
    const name = 'blanks[' + i + ']';
    object(blank, name);
    fields(blank, ['id', 'label', 'prompt', 'answer', 'pronunciation'], name);
    const id = blank.id === undefined ? 'blank-' + (i + 1) : blank.id;
    token(id, name + '.id', 120);
    if (ids.has(id)) throw new Error(name + '.id 重复。');
    ids.add(id);
    if (blank.label !== undefined) text(blank.label, name + '.label');
    if (blank.prompt !== undefined) text(blank.prompt, name + '.prompt', Infinity, true);
    const group = answers(blank.answer, name + '.answer');
    if (blanks.length > 1 && group.join(' / ').length > 5000) {
      throw new Error(name + ' 的可接受答案合并后不能超过 5000 个字符。');
    }
    const speech = blank.pronunciation;
    if (speech !== undefined) {
      object(speech, name + '.pronunciation');
      fields(speech, ['text', 'lang', 'phonetic'], name + '.pronunciation');
      text(speech.text, name + '.pronunciation.text');
      token(speech.lang, name + '.pronunciation.lang', 35);
      if (speech.phonetic !== undefined) text(speech.phonetic, name + '.pronunciation.phonetic');
    }
  });
}

function checkChoice(row: Row) {
  const answer = answers(row.answer, 'answer');
  if (row.type === 'judge') {
    if (answer.length !== 1 || !['A', 'B'].includes(answer[0])) throw new Error('判断题 answer 只能是 ["A"] 或 ["B"]。');
    return;
  }
  // A student may select every option. The submission API accepts at most 20 selections.
  const maxOptions = row.type === 'multiple' ? 20 : 26;
  if (!Array.isArray(row.options) || row.options.length < 2 || row.options.length > maxOptions) {
    throw new Error('options 须包含 2 至 ' + maxOptions + ' 个选项。');
  }
  const keys = row.options.map((option, i) => {
    const name = 'options[' + i + ']';
    object(option, name);
    fields(option, ['key', 'text'], '选项');
    if (typeof option.key !== 'string' || !/^[A-Z]$/.test(option.key)) {
      throw new Error(name + '.key 必须是单个大写字母 A–Z。');
    }
    dbText(option.text, name + '.text');
    return option.key;
  });
  if (new Set(keys).size !== keys.length) throw new Error('选项 key 不能重复。');
  let previous = -1;
  for (const key of answer) {
    if (!/^[A-Z]$/.test(key)) throw new Error('每个答案项必须是一个独立选项标识，例如 ["A","C"]。');
    const index = keys.indexOf(key);
    if (index < 0) throw new Error('正确答案 ' + key + ' 没有对应选项。');
    if (index <= previous) throw new Error('answer 必须按选项顺序填写。');
    previous = index;
  }
  if (row.type === 'multiple') {
    if (answer.length < 2) throw new Error('多选题至少需要两个正确答案。');
  } else if (answer.length !== 1) {
    throw new Error('单选题只能设置一个正确答案。');
  }
}

const common = ['id', 'type', 'typeLabel', 'question', 'difficulty', 'score', 'tags', 'explanation'];
const choice = ['options', 'answer'];
const reading = [...choice, 'passageId', 'readingPassage', 'readingQuestion'];

export function importStem(row: Pick<ImportQuestion, 'question' | 'title' | 'stem' | 'content'>): string {
  return row.question || row.title || row.stem || row.content!;
}

function checkQuestion(row: unknown, allowDocuments: boolean): asserts row is ImportQuestion {
  object(row, '题目');
  const type = row.type;
  const document = allowDocuments && (type === 'python' || type === 'markdown');
  if (document) {
    fields(row, [...common, 'title', 'stem', 'content', 'answer'], '文档');
    dbText(row.question || row.title || row.stem || row.content, '文档标题');
    const blocks = Array.isArray(row.answer) ? row.answer : [row.answer];
    if (!blocks.every(t => typeof t === 'string')) throw new Error('文档正文必须为字符串。');
    const body = blocks.filter(t => t.trim()).join('\n\n');
    text(body, '文档正文', 100000);
  } else {
    if (typeof type !== 'string' || !['single', 'multiple', 'judge', 'fill', 'short', 'reading'].includes(type)) {
      throw new Error('type 必须是 single、multiple、judge、fill、short 或 reading。');
    }
    const extra = type === 'fill' ? ['blanks'] : type === 'judge' || type === 'short' ? ['answer'] : type === 'reading' ? reading : choice;
    fields(row, [...common, ...extra], '题目');
    dbText(row.question, 'question');
    if (row.question.trim() !== row.question) throw new Error('question 不能包含首尾空白。');
    if (type === 'reading') {
      token(row.passageId, 'passageId', 120);
      if (row.passageId.replace(/\s+/g, ' ') !== row.passageId) throw new Error('passageId 不能含连续空格或换行。');
      text(row.readingPassage, 'readingPassage', 500000);
      token(row.readingQuestion, 'readingQuestion', 100000);
    }
    if (type === 'fill') checkFill(row.blanks);
    else if (type === 'short') text(typeof row.answer === 'string' ? row.answer.trim() : row.answer, '简答题参考答案 answer', maxShortAnswerLength);
    else checkChoice(row);
  }
  if (row.id !== undefined) token(row.id, 'id', 120);
  if (row.typeLabel !== undefined) text(row.typeLabel, 'typeLabel', 40);
  if (row.difficulty !== undefined) text(row.difficulty, 'difficulty', 30);
  if (row.explanation !== undefined) {
    text(row.explanation, 'explanation', 20000, true);
    dbText(row.explanation, 'explanation', true);
  }
  if (row.score !== undefined && (typeof row.score !== 'number' || !Number.isFinite(row.score) || row.score < 0 || row.score > 10000)) {
    throw new Error('score 必须是 0 到 10000 的数字。');
  }
  if (row.tags !== undefined) {
    if (!Array.isArray(row.tags) || row.tags.length > 50) throw new Error('tags 必须为不超过 50 项的数组。');
    row.tags.forEach((tag, i) => text(tag, 'tags[' + i + ']', 100));
  }
}

type Passage = { passageId: string; question: string; readingPassage: string; score?: number };
export function checkPassages(items: Iterable<Passage>) {
  const groups = new Map<string, { first: Passage; count: number }>();
  for (const item of items) {
    const id = item.passageId;
    const group = groups.get(id) ?? { first: item, count: 0 };
    const first = group.first;
    if (first.question !== item.question || first.readingPassage !== item.readingPassage || (first.score ?? 0) !== (item.score ?? 0)) {
      throw new Error('阅读组 ' + id + ' 的总题干、原文和每小题分值须一致，请核对 passageId。');
    }
    if (++group.count > 100) throw new Error('阅读组 ' + id + ' 最多 100 道小题。');
    groups.set(id, group);
  }
}

export function contentKey(type: string, stem: string, raw?: Partial<Reading> | null) {
  return type === 'reading' ? JSON.stringify([type, raw?.passageId, raw?.readingQuestion])
    : JSON.stringify([type === 'markdown' ? 'python' : type, stem]);
}

export function validateBankFile(input: unknown, target: ImportTarget = {}, allowDocuments = false): BankFile {
  object(input, '含 questions 数组的 JSON');
  fields(input, ['version', 'source', 'subject', 'unit', 'questions'], '题库文件');
  if (input.version !== undefined && input.version !== 1) throw new Error('version 必须为数字 1。');
  if (input.source !== undefined) text(input.source, 'source');
  if (!Array.isArray(input.questions) || !input.questions.length) throw new Error('文件里没有题目，请提供非空 questions 数组。');
  if (target.subjectId !== undefined && target.subjectId !== '') token(target.subjectId, '目标科目 ID', 191);
  if (target.bankId !== undefined && target.bankId !== '') token(target.bankId, '目标题库 ID', 191);
  if (target.bankId && !target.subjectId) throw new Error('选择题库时，请同时指定所属科目。');
  if (input.subject !== undefined) destination(input.subject, 'subject');
  else if (!target.subjectId) throw new Error('请选择目标科目，或填写 subject.name。');
  if (input.unit !== undefined) destination(input.unit, 'unit');
  else if (!target.bankId) throw new Error('请选择目标题库，或填写 unit.name。');

  const ids = new Set<string>();
  const content = new Map<string, boolean>();
  const passages: Passage[] = [];
  input.questions.forEach((row, index) => {
    try {
      checkQuestion(row, allowDocuments);
      const key = contentKey(row.type, importStem(row), row);
      if (row.id && ids.has(row.id)) throw new Error('题目 id 重复。');
      if (row.id) ids.add(row.id);
      if (content.has(key) && (!content.get(key) || !row.id)) {
        throw new Error('文件内有重复题目，请核对内容或为同题干的不同题目分别提供唯一 id。');
      }
      content.set(key, !!row.id);
      if (row.type === 'reading') passages.push(row);
    } catch (error) {
      throw new Error('第 ' + (index + 1) + ' 题，' + (error instanceof Error ? error.message : '格式错误。'));
    }
  });
  checkPassages(passages);
  return input as BankFile;
}
