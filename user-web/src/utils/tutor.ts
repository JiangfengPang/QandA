import { requestResponse } from '../api/request';

export type Mode = 'hint' | 'explain' | 'example' | 'mistake' | 'ask';
export type Turn = { id?: number; createdAt?: string; ask: string; reply: string; mode: Mode; stopped?: boolean; error?: string };

export async function streamTutor(input: { questionId: string; mode: Mode; text: string; selected?: string },
  signal: AbortSignal, append: (text: string) => void, revoke: () => void) {
  const response = await requestResponse('/practice/tutor', {
    method: 'POST', signal, body: JSON.stringify({ ...input, selected: input.selected?.slice(0, 2000) })
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (data?.code === 'TUTOR_DISABLED') revoke();
    throw new Error(data?.message || '暂时无法讲解，请稍后重试');
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('浏览器无法读取讲解，请更新浏览器');
  let buffer = '';
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new Error('讲解中断了，请重试');
      const lines = (buffer + decoder.decode(value, { stream: true })).split('\n');
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line) continue;
        const part = JSON.parse(line);
        if (part.done) return { id: Number(part.id), createdAt: String(part.createdAt) };
        if (part.error) throw new Error('讲解未完成，请重试或换个问法');
        if (part.text) append(part.text);
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}
