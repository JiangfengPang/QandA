import assert from 'node:assert/strict';
import test from 'node:test';
import { subjectCoverStyle } from '../src/utils/subjectCover';

test('the same subject keeps its artwork when the admin changes the colour', () => {
  const custom = subjectCoverStyle('course-100', 'rgba(16, 170, 94, 0.8)');
  const edited = subjectCoverStyle('course-100', ' #287ECC ');
  assert.equal(custom['--cover-tint'], 'rgba(16, 170, 94, 0.8)');
  assert.deepEqual(edited, { ...custom, '--cover-tint': '#287ECC' });
});

test('new subjects receive a stable fallback even without a usable colour', () => {
  const covers = new Set<string>();
  for (let i = 1; i <= 100; i++) {
    const id = 'new-course-' + i;
    const cover = subjectCoverStyle(id, null);
    assert.deepEqual(cover, subjectCoverStyle(id, 'unknown'));
    assert.equal(cover['--cover-tint'], undefined);
    assert.ok(['0%', '25%', '50%', '75%', '100%'].includes(cover['--cover-x']));
    covers.add(JSON.stringify(cover));
  }
  assert.ok(covers.size > 5);
});
