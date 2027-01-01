import type { SubjectNode } from './types';

// A subject match exposes all its banks. A bank-only match keeps its parent for context.
export function filterDirectory(subjects: SubjectNode[], query: string) {
  const keyword = query.trim().toLowerCase();
  if (!keyword) return subjects;
  return subjects.flatMap(subject => {
    if (subject.name.toLowerCase().includes(keyword)) return [subject];
    const banks = subject.banks.filter(bank => bank.name.toLowerCase().includes(keyword));
    return banks.length ? [{ ...subject, banks }] : [];
  });
}

// The API requires the complete ordered list for a single parent, including disabled rows.
export function directoryOrder(items: { id: string }[], source: string, target: string) {
  const ids = items.map(item => item.id);
  const from = ids.indexOf(source);
  const to = ids.indexOf(target);
  if (from < 0 || to < 0 || from === to) return;
  ids.splice(from, 1);
  ids.splice(to, 0, source);
  return ids;
}
