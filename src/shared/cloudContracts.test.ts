import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SLUG_REGEX,
  SaveCloudDiagramSchema,
  sanitizeSlug,
  sanitizeSvgForStorage
} from './cloudContracts';

test('sanitizeSlug creates URL-safe lowercase slugs matching SLUG_REGEX', () => {
  const slug = sanitizeSlug('Payment Gateway Flow (v2)!');
  assert.ok(SLUG_REGEX.test(slug));
  assert.ok(slug.startsWith('payment-gateway-flow-v2-'));
});

test('SaveCloudDiagramSchema rejects empty title or invalid config JSON', () => {
  const badTitle = SaveCloudDiagramSchema.safeParse({
    title: '   ',
    code: 'flowchart TD\nA-->B',
    config: '{}',
    rough: false
  });
  assert.equal(badTitle.success, false);

  const badJson = SaveCloudDiagramSchema.safeParse({
    title: 'My Chart',
    code: 'flowchart TD\nA-->B',
    config: '{invalid',
    rough: false
  });
  assert.equal(badJson.success, false);
});

test('sanitizeSvgForStorage strips script tags and inline event handlers', () => {
  const dirty = '<svg onload="alert(1)"><script>alert(2)</script><rect width="10" height="10" /></svg>';
  const clean = sanitizeSvgForStorage(dirty);
  if (!clean) {
    assert.fail('Expected sanitized SVG string');
  }
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onload='), false);
  assert.ok(clean.includes('<rect width="10" height="10" />'));
});

test('sanitizeSvgForStorage rejects non-SVG payloads', () => {
  assert.equal(sanitizeSvgForStorage('<html><body>bad</body></html>'), null);
});
