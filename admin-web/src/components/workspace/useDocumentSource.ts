import { onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue';
import { EditorState, Transaction } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, keymap, lineNumbers, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { blockChange, documentChange, type DocumentCommand } from './documentCommands';
import { uploadImage, validateImage } from './documentImages';

class ShortenedPath extends WidgetType {
  toDOM() {
    const mark = document.createElement('span');
    mark.textContent = '…';
    mark.title = '将光标移到这一行可查看完整图片地址';
    return mark;
  }
  ignoreEvent() { return false; }
}

// Only abbreviate the hash on screen. Selection, copy and saving use the full source.
const ellipsis = Decoration.replace({ widget: new ShortenedPath() });
const shortImagePaths = EditorView.decorations.compute(['doc', 'selection'], state => {
  const { from, to } = state.selection.main;
  const ranges = [];
  const paths = /!\[(?:\\.|[^\]\\\n])*\]\(\/uploads\/markdown\/([a-f0-9]{64})\.(?:png|jpg|webp|gif)\)/g;
  for (const match of state.doc.toString().matchAll(paths)) {
    const line = state.doc.lineAt(match.index);
    if (to >= line.from && from <= line.to) continue;
    const hash = match.index + match[0].lastIndexOf(match[1]);
    ranges.push(ellipsis.range(hash + 6, hash + 60));
  }
  return Decoration.set(ranges);
});

export type Tool = DocumentCommand | 'undo' | 'redo' | 'search';
export function useDocumentSource(host: Ref<HTMLElement | null>, body: Ref<string>, locked: () => boolean) {
  const canUndo = shallowRef(false);
  const canRedo = shallowRef(false);
  const progress = shallowRef('');
  const error = shallowRef('');
  const line = shallowRef(1);
  const controller = new AbortController();
  let view: EditorView | undefined;
  let anchor: number | undefined;

  function run(tool: Tool) {
    if (!view || locked()) return;
    view.focus();
    if (tool === 'undo') undo(view);
    else if (tool === 'redo') redo(view);
    else if (tool === 'search') openSearchPanel(view);
    else view.dispatch(documentChange(view.state, tool));
  }

  function focus() {
    view?.requestMeasure();
    view?.focus();
  }

  function scrollFraction() {
    if (!view) return 0;
    const el = view.scrollDOM;
    return el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
  }

  function insertExample() {
    if (!view || body.value || locked()) return;
    const text = [
      '## 学习目标', '', '用一段话概括本节的**核心概念**。', '',
      '## 重点笔记', '', '1. 第一个要点', '2. 第二个要点', '',
      '> 在这里记下容易混淆的细节。', '', '## 示例', '', '```', '在这里输入代码', '```', ''
    ].join('\n');
    view.dispatch({ changes: { from: 0, insert: text }, selection: { anchor: 3, head: 7 } });
    focus();
  }

  async function insertImages(files: File[], point?: { x: number; y: number }) {
    if (!view || locked() || !files.length || progress.value) return;
    error.value = '';
    try {
      files.forEach(validateImage);
      focus();
      // Track the original insertion point through edits while the server is receiving bytes.
      anchor = (point && view.posAtCoords(point)) ?? view.state.selection.main.head;
      const blocks: string[] = [];
      for (const file of files) {
        progress.value = '图片上传中 ' + (blocks.length + 1) + ' / ' + files.length;
        blocks.push(await uploadImage(file, controller.signal));
      }
      if (controller.signal.aborted) return;
      const change = blockChange(view.state, anchor, anchor, blocks.join('\n\n'));
      if (view.state.selection.main.head !== anchor) {
        // Do not steal the caret from someone who kept typing elsewhere.
        delete change.selection;
        change.scrollIntoView = false;
      }
      view.dispatch(change);
    } catch (cause) {
      if (!controller.signal.aborted) error.value = cause instanceof Error ? cause.message : '图片上传失败，请重试';
    } finally {
      progress.value = '';
      anchor = undefined;
    }
  }

  onMounted(() => {
    if (!host.value) return;
    view = new EditorView({
      parent: host.value,
      doc: body.value,
      extensions: [
        EditorView.contentAttributes.of({ id: 'qe-markdown', 'aria-label': '文档正文', spellcheck: 'false' }),
        EditorView.lineWrapping,
        shortImagePaths,
        placeholder('开始编写 Markdown，或在这里粘贴图片…'),
        lineNumbers(),
        history(),
        markdown(),
        syntaxHighlighting(defaultHighlightStyle),
        search({ top: true }),
        EditorState.phrases.of({
          Find: '查找', Replace: '替换为', next: '下一处', previous: '上一处', all: '全选',
          'match case': '区分大小写', regexp: '正则', 'by word': '全词', replace: '替换',
          'replace all': '全部替换', close: '关闭查找'
        }),
        keymap.of([
          { key: 'Mod-b', run: () => { run('bold'); return true; } },
          { key: 'Mod-i', run: () => { run('italic'); return true; } },
          { key: 'Mod-k', run: () => { run('link'); return true; } },
          ...searchKeymap, ...historyKeymap, ...defaultKeymap
        ]),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            if (anchor !== undefined) anchor = update.changes.mapPos(anchor, -1);
            body.value = update.state.doc.toString();
          }
          if (update.docChanged || update.selectionSet) {
            line.value = update.state.doc.lineAt(update.state.selection.main.head).number;
            canUndo.value = undoDepth(update.state) > 0;
            canRedo.value = redoDepth(update.state) > 0;
          }
        })
      ]
    });
  });

  watch(body, value => {
    if (!view || value === view.state.doc.toString()) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
      annotations: Transaction.addToHistory.of(false)
    });
  });

  onBeforeUnmount(() => {
    controller.abort();
    view?.destroy();
    view = undefined;
  });

  return { canUndo, canRedo, line, progress, error, run, focus, insertExample, insertImages, scrollFraction };
}
