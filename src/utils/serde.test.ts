import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../types/diagram';
import { deserializeState, formatJSON, serializeState } from './serde';

test('serializeState and deserializeState round-trip pako state cleanly', () => {
  const input = {
    ...defaultState,
    code: 'sequenceDiagram\n  Alice->>Bob: Xin chao!',
    mermaid: formatJSON({ theme: 'forest' }),
    rough: true,
    grid: false
  };
  const encoded = serializeState(input, 'pako');
  assert.ok(encoded.startsWith('pako:'));

  const decoded = deserializeState(`#${encoded}`);
  assert.equal(decoded.code, input.code);
  assert.equal(decoded.mermaid, input.mermaid);
  assert.equal(decoded.rough, true);
  assert.equal(decoded.grid, false);
});

test('serializeState and deserializeState support legacy base64 format', () => {
  const encoded = serializeState(defaultState, 'base64');
  assert.ok(encoded.startsWith('base64:'));

  const decoded = deserializeState(encoded);
  assert.equal(decoded.code, defaultState.code);

  const withoutPrefix = encoded.replace(/^base64:/, '');
  const decodedLegacy = deserializeState(withoutPrefix);
  assert.equal(decodedLegacy.code, defaultState.code);
});

test('deserializeState throws on unknown serde prefix', () => {
  assert.throws(() => deserializeState('unknown:abc123'), /Unknown serde type/);
});
