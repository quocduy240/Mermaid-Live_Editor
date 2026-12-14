import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractErrorLineText,
  extractErrorMarkers,
  findMostRelevantLineNumber,
  replaceLineNumberInErrorMessage
} from './errorHandling';

test('extractErrorLineText parses line numbers from Mermaid parse errors', () => {
  assert.equal(
    extractErrorLineText('Error: Parse error on line 4: Unexpected token'),
    'line 4'
  );
  assert.equal(extractErrorLineText('Generic syntax error'), '');
});

test('findMostRelevantLineNumber clamps within code line count', () => {
  const code = 'flowchart TD\nA --> B\nB --> C';
  assert.equal(findMostRelevantLineNumber('Parse error on line 2', code), 2);
  assert.equal(findMostRelevantLineNumber('Parse error on line 99', code), 3);
  assert.equal(findMostRelevantLineNumber('No line info', code), 1);
});

test('replaceLineNumberInErrorMessage updates line reference cleanly', () => {
  assert.equal(
    replaceLineNumberInErrorMessage('Parse error on line 2: bad token', 5),
    'Parse error on line 5: bad token'
  );
});

test('extractErrorMarkers uses hash loc when available', () => {
  const code = 'flowchart TD\nA --> ???';
  const result = extractErrorMarkers(
    {
      str: 'Lexical error on line 2.',
      hash: { loc: { first_line: 2, last_line: 2, first_column: 5, last_column: 8 } }
    },
    code
  );
  assert.equal(result.markers.length, 1);
  assert.equal(result.markers[0].startLineNumber, 2);
  assert.equal(result.markers[0].startColumn, 6);
  assert.equal(result.markers[0].endColumn, 9);
});
