import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../types/diagram';
import {
  addHistoryEntry,
  mergeImportedHistory,
  removeHistoryEntry,
  renameHistoryEntry
} from './history';

test('addHistoryEntry deduplicates identical consecutive states and enforces maxLength', () => {
  const first = addHistoryEntry([], defaultState, 'auto', 2);
  assert.equal(first.added, true);
  assert.equal(first.next.length, 1);

  const dup = addHistoryEntry(first.next, { ...defaultState, grid: false }, 'auto', 2);
  assert.equal(dup.added, false);

  const second = addHistoryEntry(
    first.next,
    { ...defaultState, code: 'sequenceDiagram\nA->>B: Hi' },
    'auto',
    2
  );
  assert.equal(second.added, true);
  assert.equal(second.next.length, 2);

  const third = addHistoryEntry(
    second.next,
    { ...defaultState, code: 'pie\n"A": 50' },
    'auto',
    2
  );
  assert.equal(third.added, true);
  assert.equal(third.next.length, 2);
  assert.equal(third.next[0].state.code, 'pie\n"A": 50');
});

test('renameHistoryEntry and removeHistoryEntry update target entry cleanly', () => {
  const { next } = addHistoryEntry([], defaultState, 'manual');
  const id = next[0].id;
  const renamed = renameHistoryEntry(next, id, '  Release Flow  ');
  assert.equal(renamed[0].name, 'Release Flow');

  const removed = removeHistoryEntry(renamed, id);
  assert.equal(removed.length, 0);
});

test('mergeImportedHistory skips invalid entries and duplicates', () => {
  const { next } = addHistoryEntry([], defaultState, 'manual');
  const incoming = [
    next[0],
    {
      id: 'imported-1',
      name: 'imported-chart',
      type: 'manual',
      time: Date.now() - 1000,
      state: { ...defaultState, code: 'pie\n"X": 1' }
    },
    { bad: true }
  ];

  const result = mergeImportedHistory(next, [], incoming);
  assert.equal(result.restored, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.invalid, 1);
  assert.equal(result.manual.length, 2);
});
