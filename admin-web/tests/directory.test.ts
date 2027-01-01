import assert from 'node:assert/strict';
import test from 'node:test';
import { directoryOrder, filterDirectory } from '../src/components/workspace/directory';
import type { SubjectNode } from '../src/components/workspace/types';

const tree: SubjectNode[] = [{
  id: 's1', name: '大学英语', bankCount: 2, isActive: true,
  banks: [
    { id: 'a', name: 'Unit 1', subjectId: 's1', questionCount: 11, isActive: true },
    { id: 'b', name: 'Unit 2', subjectId: 's1', questionCount: 0, isActive: false }
  ]
}, {
  id: 's2', name: '大学语文', bankCount: 0, isActive: false, banks: []
}];

test('directory search shows all banks of a matching subject and keeps empty matches', () => {
  assert.deepEqual(filterDirectory(tree, '  '), tree);
  assert.deepEqual(filterDirectory(tree, '大学'), tree);
  assert.deepEqual(filterDirectory(tree, '英语'), [tree[0]]);
  assert.deepEqual(filterDirectory(tree, '语文'), [tree[1]]);
});

test('bank search preserves its parent and leaves the original order intact', () => {
  const result = filterDirectory(tree, '  UNIT 2 ');
  assert.deepEqual(result, [{ ...tree[0], banks: [tree[0].banks[1]] }]);
  assert.equal(tree[0].banks.length, 2);
  assert.deepEqual(filterDirectory(tree, 'UNIT 3'), []);
});

test('moving a subject or bank preserves every sibling including disabled rows', () => {
  assert.deepEqual(directoryOrder(tree, 's2', 's1'), ['s2', 's1']);
  const banks = [...tree[0].banks, { id: 'c' }];
  assert.deepEqual(directoryOrder(banks, 'a', 'c'), ['b', 'c', 'a']);
  assert.deepEqual(directoryOrder(banks, 'c', 'a'), ['c', 'a', 'b']);
  assert.deepEqual(banks.map(item => item.id), ['a', 'b', 'c']);
});

test('moving to self or an unavailable sibling does not submit an order', () => {
  assert.equal(directoryOrder(tree, 's1', 's1'), undefined);
  assert.equal(directoryOrder(tree, 's1', 'b'), undefined);
  assert.equal(directoryOrder(tree, 's3', 's2'), undefined);
});
