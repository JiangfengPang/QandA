#!/usr/bin/env node
// Run with Node.js 22.18+ (native TypeScript support). No packages or database required.
import { readFileSync } from 'node:fs';
import { decodeBankJson, maxImportBytes, validateBankFile } from './format.ts';

const args = process.argv.slice(2);
const selected = args.includes('--selected-bank');
const requireExplanations = args.includes('--require-explanations');
const files = args.filter(arg => arg !== '--selected-bank' && arg !== '--require-explanations');
if (!files.length) {
  console.error('用法  node scripts/validate.mjs [--selected-bank] [--require-explanations] 文件.json […]');
  process.exitCode = 2;
}

// Catch obvious placeholders and exact answer echoes. Factual review is still needed.
function compact(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\u200b。.,、:;!]/gu, '');
}

function answerForms(q) {
  if (q.type === 'short') return [q.answer];
  if (q.type === 'fill') {
    const values = q.blanks.flatMap(blank => blank.answer);
    return [...values, values.join(''), q.blanks.map(blank => blank.answer[0]).join('')];
  }
  if (q.type === 'judge') {
    return q.answer[0] === 'A' ? ['A', '对', '正确', 'true', '√'] : ['B', '错', '错误', 'false', '×'];
  }
  const chosen = q.options.filter(option => q.answer.includes(option.key));
  return [q.answer.join(''), q.answer.join('/'), chosen.map(o => o.text).join(''), chosen.map(o => o.key + o.text).join('')];
}

function needsExplanation(q) {
  const text = compact(q.explanation ?? '').replace(/^(?:答案解析|解析)/u, '');
  if (!text || /^(?:暂?无(?:答案解析|解析|讲解)?|ai(?:讲解|解析)|待(?:补充|确认|完善)|略|见答案|同上|todo|-+)$/u.test(text)) return true;
  const bare = text.replace(/^(?:(?:正确|参考|标准)?答案[是为]?|故选|选)(?:选项)?/u, '');
  return !bare || answerForms(q).some(value => [bare, text].includes(compact(value)));
}

for (const path of files) {
  try {
    if (!/\.json$/i.test(path)) throw new Error('仅校验 .json 题库文件。');
    const input = decodeBankJson(readFileSync(path));
    const target = selected ? { subjectId: 'selected', bankId: 'selected' } : {};
    const file = validateBankFile(input, target);
    // Reserve space for the target IDs and preview receipt sent by the admin UI.
    if (Buffer.byteLength(JSON.stringify(file)) + 4096 > maxImportBytes) {
      throw new Error('文件接近 5 MB，需为确认信息预留空间，请分卷。');
    }
    const counts = {};
    let explanations = 0;
    const incomplete = [];
    for (const [index, q] of file.questions.entries()) {
      counts[q.type] = (counts[q.type] ?? 0) + 1;
      if (q.explanation?.trim()) explanations++;
      if (requireExplanations && needsExplanation(q)) incomplete.push(index + 1);
    }
    if (incomplete.length) {
      throw new Error('第 ' + incomplete.join('、') + ' 题缺少有效解析，须补充依据或推导，不能只写占位符或答案。');
    }
    console.log(JSON.stringify({
      file: path, valid: true, questions: file.questions.length, counts, explanations,
      destination: selected ? '请在工作台选择已有科目和题库' : [file.subject.name, file.unit.name]
    }));
  } catch (error) {
    console.error(path + ' 校验失败，' + error.message);
    process.exitCode = 1;
  }
}
