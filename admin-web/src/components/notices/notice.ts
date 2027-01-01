export type Notice = {
  id: string;
  title: string;
  summary: string;
  content: string[];
  categoryLabel: string;
  category: string;
  publisher: string;
  isPublished: boolean;
  isPinned: boolean;
  pinned?: boolean;
  readCount: number;
  publishedAt: string;
  updatedAt: string;
};

export type NoticeList = {
  rows: Notice[];
  categoryOptions: string[];
  summary: { total: number; publishedCount: number; totalReadCount: number };
  meta: { page: number; pageSize: number; total: number; pages: number };
};

export function noticeDraft(row?: Notice) {
  return {
    title: row?.title ?? '',
    categoryLabel: row?.categoryLabel || row?.category || '公告',
    summary: row?.summary ?? '',
    content: row?.content.join('\n') ?? '',
    isPinned: Boolean(row?.isPinned || row?.pinned)
  };
}

type Draft = ReturnType<typeof noticeDraft>;

export function noticeIssue(draft: Draft) {
  if (!draft.title.trim()) return { field: 'title', text: '请输入公告标题' };
  if (!draft.categoryLabel.trim()) return { field: 'categoryLabel', text: '请输入公告标签' };
  if (!draft.summary.trim()) return { field: 'summary', text: '请填写公告摘要' };
  if (!draft.content.trim()) return { field: 'content', text: '请填写公告正文' };
}

// The server publishes immediately. Pass the original publication timestamp on
// edits (including pin changes), and let the server set it on new notices.
export function noticePayload(draft: Draft, original?: Notice) {
  return {
    title: draft.title.trim(),
    categoryLabel: draft.categoryLabel.trim(),
    summary: draft.summary.trim(),
    content: draft.content,
    isPublished: true,
    isPinned: draft.isPinned,
    publisher: original?.publisher || 'QandA 管理员',
    publishedAt: original?.publishedAt || ''
  };
}
