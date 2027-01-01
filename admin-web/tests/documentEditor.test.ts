import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { blockChange, documentChange, type DocumentCommand } from '../src/components/workspace/documentCommands';
import { imageMarkdown, validateImage } from '../src/components/workspace/documentImages';
import { prepareImport } from '../src/components/workspace/importSource';
import { questionDraft, questionPayload } from '../src/components/workspace/questionDraft';
import { questionLabel, type QuestionRow } from '../src/components/workspace/types';

function selection(doc: string, anchor = 0, head = doc.length) {
  return EditorState.create({ doc, selection: { anchor, head } });
}

function apply(state: EditorState, command: DocumentCommand) {
  return state.update(documentChange(state, command)).state;
}

test('toolbar formatting can be undone by applying the same mark to the selection again', () => {
  const initial = selection('甲乙丙', 1, 2);
  for (const [command, mark] of [['bold', '**'], ['italic', '*'], ['math', '$'], ['inline', '`']] as const) {
    const formatted = apply(initial, command);
    assert.equal(formatted.doc.toString(), '甲' + mark + '乙' + mark + '丙');
    assert.equal(apply(formatted, command).doc.toString(), initial.doc.toString());
  }
  const link = apply(initial, 'link');
  const { from, to } = link.selection.main;
  assert.equal(link.sliceDoc(from, to), 'https://');
});

test('line tools preserve text and leave a trailing unselected line alone', () => {
  const initial = selection('甲\n乙\n丙', 0, 4);
  const list = apply(initial, 'number');
  assert.equal(list.doc.toString(), '1. 甲\n2. 乙\n丙');
  assert.equal(apply(list, 'number').doc.toString(), initial.doc.toString());
  assert.equal(apply(list, 'bullet').doc.toString(), '- 甲\n- 乙\n丙');
  const heading = apply(selection('## 标题', 0, 0), 'heading');
  assert.equal(heading.doc.toString(), '标题');
  assert.equal(heading.selection.main.head, 0);
});

test('inserting an image separates paragraphs and retains both sides of the cursor', () => {
  const state = selection('前文后文', 2, 2);
  const block = imageMarkdown('图[1]_示例.png', '/uploads/markdown/picture.png');
  assert.equal(block, '![图\\[1\\]\\_示例](/uploads/markdown/picture.png)');
  const result = state.update(blockChange(state, 2, 2, block)).state;
  assert.equal(result.doc.toString(), '前文\n\n' + block + '\n\n后文');
  assert.equal(result.sliceDoc(result.selection.main.head), '后文');
  assert.equal(imageMarkdown('.png', '/a.png'), '![插图](/a.png)');
});

test('image validation enforces the same formats and size boundary as the upload endpoint', () => {
  const file = (type: string, size: number) => ({ type, size } as File);
  for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/gif']) {
    assert.doesNotThrow(() => validateImage(file(type, 5 * 1024 * 1024)));
  }
  assert.throws(() => validateImage(file('image/svg+xml', 1)), /PNG/);
  assert.throws(() => validateImage(file('image/jpeg', 0)), /为空/);
  assert.throws(() => validateImage(file('image/png', 5 * 1024 * 1024 + 1)), /5 MB/);
});

test('editing an old document retains all blocks, indentation, trailing lines and custom labels', () => {
  const row: QuestionRow = {
    id: 'q', bankId: 'b', bank: { id: 'b', name: '文章', subjectId: 's', subject: { name: '语文' } },
    type: 'python', typeLabel: 'Python 题', stem: '读书笔记', score: 0, options: [], isActive: true,
    answerJson: ['    print(1)', ' ', '## 总结\n\n![图](/uploads/markdown/image.png)\n']
  };
  assert.equal(questionLabel(row), 'Markdown 文档');
  const draft = questionDraft(row);
  assert.equal(draft.typeLabel, '');
  assert.equal(draft.markdown, '    print(1)\n\n## 总结\n\n![图](/uploads/markdown/image.png)\n');
  draft.typeLabel = '复习材料';
  const data = questionPayload(draft, 'b', row);
  assert.ok('answer' in data);
  assert.equal(data.typeLabel, '复习材料');
  assert.deepEqual(data.answer, [draft.markdown]);
  assert.equal(row.answerJson.length, 3);
  draft.markdown = ' \n ';
  assert.throws(() => questionPayload(draft, 'b'), { field: 'markdown' });
  draft.markdown = '文'.repeat(100000);
  assert.doesNotThrow(() => questionPayload(draft, 'b'));
  draft.markdown += '字';
  assert.throws(() => questionPayload(draft, 'b'), { field: 'markdown' });
});

test('old and new import discriminators share one document label and keep the original content', () => {
  for (const type of ['python', 'markdown']) {
    const item = { type, title: '学习文档', answer: ['    内容\n'] };
    const payload = { questions: [item] };
    const preview = prepareImport(JSON.stringify(payload), 's', 'b');
    assert.deepEqual(preview.examples, [{ type: 'Markdown 文档', title: '学习文档' }]);
    assert.deepEqual(preview.body.payload, payload);
  }
});
