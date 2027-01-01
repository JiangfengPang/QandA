import { EditorState, type TransactionSpec } from '@codemirror/state';

export type DocumentCommand = 'heading' | 'subheading' | 'bold' | 'italic' | 'inline' | 'link'
  | 'bullet' | 'number' | 'quote' | 'code' | 'table' | 'math';

const prefixes = {
  heading: '## ', subheading: '### ', bullet: '- ', number: '1. ', quote: '> '
};

function replace(from: number, to: number, insert: string, start = insert.length, end = start): TransactionSpec {
  return {
    changes: { from, to, insert },
    selection: { anchor: from + start, head: from + end },
    scrollIntoView: true,
    userEvent: 'input.markdown'
  };
}

function formatLines(state: EditorState, command: keyof typeof prefixes) {
  const { from, to } = state.selection.main;
  const first = state.doc.lineAt(from);
  const last = state.doc.lineAt(to > from && state.doc.lineAt(to).from === to ? to - 1 : to);
  const lines = state.sliceDoc(first.from, last.to).split('\n');
  const prefix = prefixes[command];
  const remove = lines.every(line => command === 'number' ? /^\d+\. /.test(line) : line.startsWith(prefix));
  const text = lines.map((line, i) => {
    if (remove) return command === 'number' ? line.replace(/^\d+\. /, '') : line.slice(prefix.length);
    if (command === 'quote') return prefix + line;
    const plain = line.replace(/^(?:#{1,6}|[-*+]|\d+\.) /, '');
    return (command === 'number' ? String(i + 1) + '. ' : prefix) + plain;
  }).join('\n');
  const cursor = Math.max(0, from - first.from + text.length - (last.to - first.from));
  return from === to ? replace(first.from, last.to, text, cursor)
    : replace(first.from, last.to, text, 0, text.length);
}

export function blockChange(state: EditorState, from: number, to: number, block: string, select?: string) {
  const before = state.sliceDoc(Math.max(0, from - 2), from);
  const after = state.sliceDoc(to, to + 2);
  const prefix = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const suffix = !after || after.startsWith('\n') ? '\n' : '\n\n';
  const text = prefix + block + suffix;
  if (!select) return replace(from, to, text);
  const start = text.indexOf(select);
  return replace(from, to, text, start, start + select.length);
}

export function documentChange(state: EditorState, command: DocumentCommand): TransactionSpec {
  if (command in prefixes) return formatLines(state, command as keyof typeof prefixes);
  const { from, to } = state.selection.main;
  const text = state.sliceDoc(from, to);
  if (command === 'code') {
    const fence = text.includes('```') ? '~~~~' : '```';
    const code = text || '在这里输入代码';
    return blockChange(state, from, to, [fence, code, fence].join('\n'), code);
  }
  if (command === 'table') {
    const cell = text || '项目';
    return blockChange(state, from, to, '| ' + cell + ' | 说明 |\n| --- | --- |\n| 内容 | 内容 |', cell);
  }
  if (command === 'link') {
    const label = text || '链接文字';
    const link = '[' + label + '](https://)';
    return text ? replace(from, to, link, label.length + 3, link.length - 1) : replace(from, to, link, 1, label.length + 1);
  }
  const [mark, hint] = command === 'bold' ? ['**', '粗体文字']
    : command === 'italic' ? ['*', '斜体文字'] : command === 'math' ? ['$', 'x^2'] : ['`', '代码'];
  const n = mark.length;
  if (from >= n && state.sliceDoc(from - n, from) === mark && state.sliceDoc(to, to + n) === mark) {
    return replace(from - n, to + n, text, 0, text.length);
  }
  const body = text || hint;
  return replace(from, to, mark + body + mark, n, n + body.length);
}
