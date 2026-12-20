import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, coverage, reviewWindows } from '../src/validation.mjs';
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
  const withheld = { ...row, directions: [{ ...row.directions[0], reason: 'near-control' }] };
  assert.equal(evaluate([withheld], [ref]).miss, 1);
  assert.equal(evaluate([{ ...withheld, updates: { gps: null } }], [ref]).unmatched, 1);
});

test('unlocated and distant comparisons cannot establish misses or clear roads', () => {
  for (const reason of ['monitoring', 'near-control']) {
    for (const span of [null, undefined, [2101, 2200]]) {
      const poll = { ...row, directions: [{ ...row.directions[0], reason, span }] };
      for (const label of ['queue', 'negative']) {
        const score = evaluate([poll], [{ ...ref, label }]);
        assert.equal(score.unmatched, 1);
        assert.equal(score.miss + score.trueNegative + score.abstentions, 0);
        assert.equal(score.recall, null);
        assert.equal(score.falseAlarmRate, null);
      }
    }
  }
});

test('repeated headers cannot carry calibration evidence into another window', () => {
  const repeat = { ...row, observedAt: 1201 };
  const label = { ...ref, at: 1201 };
  const result = evaluate([repeat, row], [ref, label], [ref]);
  assert.equal(result.monitored, 0);
  assert.equal(result.excludedCalibration, 1);
  assert.equal(result.unmatched, 1);
  assert.throws(() => evaluate([row], [ref], [{ ...ref, at: undefined }]));
});

test('labelled contexts separate abstentions, monitoring and signed onset latency', () => {
  const scored = (reason, context) =>
    evaluate(
      [{ ...row, directions: [{ ...row.directions[0], reason }] }],
      [{ ...ref, context, label: 'negative' }],
    );
  assert.equal(scored('near-control', 'signal').byContext.signal.abstentions, 1);
  assert.equal(scored('monitoring', 'routine-stop').abstentions, 0);
  assert.equal(scored('possible-queue', 'signal').byContext.signal.falseAlarm, 1);
  assert.deepEqual(evaluate([row], [{ ...ref, at: 1010, onset: 1005 }]).delaySeconds, [-5]);
  assert.throws(() => scored('monitoring', 'unsupported'));
});

test('malformed spans cannot produce labelled matches or false alarms', () => {
  for (const span of [
    [2100, 2000],
    [2000, '2100'],
    [-1, 2100],
    [2000, Infinity],
    [2000, 2100, 2200],
  ]) {
    const malformed = { ...row, directions: [{ ...row.directions[0], span }] };
    for (const label of ['queue', 'negative']) {
      const score = evaluate([malformed], [{ ...ref, label, m: 2050 }]);
      assert.equal(score.unmatched, 1);
      assert.equal(score.truePositive + score.falseAlarm, 0);
    }
  }
});

test('invalid onset and malformed review links cannot supply independent evidence', () => {
  for (const change of [
    { onset: -1 },
    { url: 'https://?missing-host' },
    { url: 'https://site.invalid/a b' },
  ]) {
    assert.throws(() => evaluate([row], [{ ...ref, ...change }]), /Invalid independent review/);
  }
});

test('synthetic scoring rehearsal separates calibration, queues, routine stops and signals', () => {
  const cases = [
    ['queue', 'queue', 'possible-queue'], // excluded calibration
    ['queue', 'queue', 'possible-queue'],
    ['spillback', 'queue', 'near-control'],
    ['routine-stop', 'negative', 'monitoring'],
    ['signal', 'negative', 'possible-queue'],
  ];
  const rows = cases.map(([, , reason], i) => ({
    ...row,
    observedAt: 1000 + i * 300,
    updates: { gps: 997 + i * 300 },
    directions: [{ ...row.directions[0], reason }],
  }));
  const reviews = cases.map(([context, label], i) => ({
    ...ref,
    source: 'camera',
    context,
    label,
    at: rows[i].observedAt,
    onset: label === 'queue' ? rows[i].observedAt - 15 : null,
  }));
  const result = evaluate(rows, reviews, [reviews[0]]);
  assert.equal(result.excludedCalibration, 1);
  assert.equal(result.monitored, 4);
  assert.equal(result.byContext.queue.truePositive, 1);
  assert.equal(result.byContext.spillback.miss, 1);
  assert.equal(result.abstentions, 1);
  assert.equal(result.byContext['routine-stop'].trueNegative, 1);
  assert.equal(result.byContext.signal.falseAlarm, 1);
  assert.deepEqual(result.delaySeconds, [15]);
  assert.deepEqual([result.precision, result.recall, result.falseAlarmRate], [0.5, 0.5, 0.5]);
});

test('blind review includes outages and both directions without leaking predictions', () => {
  const blind = reviewWindows([row, row]);
  assert.deepEqual(blind, reviewWindows([{ corridor: row.corridor, observedAt: 999 }]));
  assert.deepEqual(
    blind.map((w) => w.dir),
    [1, -1],
  );
  assert.deepEqual(Object.keys(blind[0]), [
    'corridor',
    'road',
    'dir',
    'origin',
    'end',
    'startUTC',
    'endExclusiveUTC',
  ]);
  assert.equal(blind[0].startUTC, '1970-01-01T00:15:00.000Z');
  assert.equal(blind[0].endExclusiveUTC, '1970-01-01T00:20:00.000Z');
  assert.deepEqual(reviewWindows([row], [ref]), [blind[1]]);
  assert.equal(reviewWindows([row, { ...row, observedAt: 1200 }], [ref]).length, 3);
  assert.throws(() => reviewWindows([row], [{ ...ref, dir: 0 }]));
});

test('coverage excludes repeated comparisons and missing GPS headers', () => {
  const repeated = { ...row, observedAt: 1201 };
  const outage = { ...row, updates: { gps: null } };
  const [run] = coverage([repeated, row, outage]);
  assert.equal(run.polls, 3);
  assert.equal(run.outages, 1);
  assert.equal(run.pairs, 2);
  assert.equal(run.pairedDirectionPolls, 1);
});
