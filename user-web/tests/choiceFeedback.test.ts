import assert from 'node:assert/strict';
import test from 'node:test';
import { choiceFeedback } from '../src/utils/choiceFeedback';

test('a partial answer distinguishes the selected correct choice from missing choices', () => {
  assert.deepEqual(choiceFeedback('multiple', ['A'], ['A', 'C', 'D']), {
    correct: ['A'], wrong: [], missed: ['C', 'D']
  });
});

test('extra and missing choices coexist and use the grading normalization', () => {
  assert.deepEqual(choiceFeedback('multiple', ['D', 'b', 'a', 'D'], ['ACD']), {
    correct: ['A', 'D'], wrong: ['B'], missed: ['C']
  });
});

test('judge aliases and reading answers support the same feedback states', () => {
  assert.deepEqual(choiceFeedback('judge', ['false'], ['错误']), {
    correct: ['B'], wrong: [], missed: []
  });
  assert.deepEqual(choiceFeedback('reading', ['C'], ['A']), {
    correct: [], wrong: ['C'], missed: ['A']
  });
});
