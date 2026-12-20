import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tally } from '../tools/passenger-tally.mjs';
test('unverified observations are not successful field checks', () => {
  const result = tally({
    distinctFixes: null,
    roadDirection: [0, 0, 0, 2],
    roadChange: [2, 1, 0, 0],
    ambiguity: [1, 0, 0, 0],
    expiry: [1, 0, 1, 0],
  });
  assert.deepEqual(result.investigate, ['roadChange', 'expiry']);
  assert.deepEqual(result.pending, [
    'distinctFixes',
    'roadDirection',
    'trafficAhead',
    'sectionEnd',
  ]);
  assert.equal(result.reviewed.length, 3);
});
test('passenger sheets reject identifiers and malformed counts', () => {
  for (const bad of [
    { trace: [] },
    { expiry: [1, 2, -1, 0] },
    { expiry: [0, 0, 0, 'name'] },
    { expiry: [1] },
    null,
  ])
    assert.throws(() => tally(bad));
});
