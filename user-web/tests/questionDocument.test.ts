import assert from 'node:assert/strict';
import test from 'node:test';
import { documentMarkdown, questionTypeBadge, questionTypeText } from '../src/utils/question';

test('legacy Python labels appear as Markdown documents across question labels and badges', () => {
  assert.equal(questionTypeText('python'), 'Markdown 文档');
  for (const typeLabel of [undefined, null, '', '  ', 'Python题', 'Python 题', ' Markdown 文档 ']) {
    const item = { type: 'python', typeLabel };
    assert.equal(questionTypeText(item), 'Markdown 文档');
    assert.equal(questionTypeBadge(item), 'Markdown 文档');
  }
  assert.equal(questionTypeBadge({ type: 'python', typeLabel: 'Python 语法速查' }), 'Python 语法速查');
  assert.equal(questionTypeBadge({ type: 'single' }), '单选题');
  assert.equal(questionTypeBadge({ type: 'reading' }), '阅读理解题');
});

test('document markdown keeps leading code indentation, line breaks and image paths', () => {
  const text = '    print(1)\n\n![插图](/uploads/markdown/lesson.png)\n\n第一行  \n第二行\n';
  assert.equal(documentMarkdown({ answer: [text] }), text);
  assert.equal(documentMarkdown({ answer: [text, '附录'] }), text + '\n\n附录');
  assert.equal(documentMarkdown({ answer: [], pythonAnswer: text }), text);
  assert.equal(documentMarkdown(null), '');
});
