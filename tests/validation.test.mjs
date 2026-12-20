import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, coverage } from '../src/validation.mjs';
const row = {
  corridor: 'mumbai-road',
  observedAt: 1000,
  updates: { gps: 997 },
  directions: [{ dir: 1, pairs: 2, reason: 'possible-queue', span: [2000, 2100] }],
  events: {},
  intervals: {},
  exclusions: {},
};
const ref = {
  corridor: row.corridor,
  dir: 1,
  at: 1000,
  onset: 990,
  m: 1650,
  label: 'queue',
  source: 'official',
  url: 'https://test.invalid/report',
  notes: 'unit test only',
  independent: true,
};
test('repeats count once, labels are never guessed and exclusions stay separate', () => {
  const a = evaluate([row, row]);
  assert.equal(a.monitored, 1);
  assert.equal(a.unlabelled, 1);
  assert.equal(a.recall, null);
  assert.equal(a.precision, null);
  assert.equal(coverage([row, row])[0].headers, 1);
  assert.equal(evaluate([row], [ref], [ref]).monitored, 0);
  assert.equal(evaluate([row], [ref, ref]).conflicts, 1);
  assert.throws(() => evaluate([row], [{ ...ref, independent: false }]));
});
test('matching enforces time, direction and span bounds', () => {
  for (const change of [{ at: 1121 }, { dir: -1 }, { m: 1549 }])
    assert.equal(evaluate([row], [{ ...ref, ...change }]).truePositive, 0);
  const a = evaluate([row, row], [{ ...ref, at: 1120, m: 1550 }]);
  assert.equal(a.truePositive, 1);
  assert.deepEqual(a.delaySeconds, [10]);
  assert.equal(evaluate([row], [{ ...ref, label: 'negative' }]).falseAlarmRate, 1);
});
test('labelled abstention is a miss while missing comparisons remain unevaluable', () => {
  const withheld = { ...row, directions: [{ dir: 1, pairs: 1, reason: 'near-control' }] };
  assert.equal(evaluate([withheld], [ref]).miss, 1);
  assert.equal(evaluate([{ ...withheld, updates: { gps: null } }], [ref]).unmatched, 1);
});
