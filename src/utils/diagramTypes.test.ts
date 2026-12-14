import test from 'node:test';
import assert from 'node:assert/strict';
import { describeDiagram, getDiagramDocumentationUrl } from './diagramTypes';

test('describeDiagram resolves aliases to canonical diagram ids', () => {
  assert.equal(describeDiagram('flowchart-v2')?.id, 'flowchart');
  assert.equal(describeDiagram('graph')?.id, 'flowchart');
  assert.equal(describeDiagram('stateDiagram')?.id, 'state');
  assert.equal(describeDiagram('xychart')?.configSection, 'xyChart');
});

test('getDiagramDocumentationUrl returns mode-specific docs links', () => {
  assert.equal(
    getDiagramDocumentationUrl('flowchart-v2', 'code'),
    'https://mermaid.js.org/syntax/flowchart.html'
  );
  assert.equal(
    getDiagramDocumentationUrl('flowchart-v2', 'config'),
    'https://mermaid.js.org/syntax/flowchart.html#configuration'
  );
  assert.equal(
    getDiagramDocumentationUrl(undefined, 'code'),
    'https://mermaid.js.org/intro/'
  );
});
