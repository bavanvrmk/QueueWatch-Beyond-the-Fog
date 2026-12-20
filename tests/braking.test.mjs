import test from 'node:test';
import assert from 'node:assert/strict';
import { createDetector } from '../src/braking.mjs';

const fix = (key, at, kph, m = 1000, dir = 1) => ({ key, at, m, dir: kph === 0 ? 0 : dir, kph });
function run(options) {
  const update = createDetector(options);
  return (time, observations, id = 'mumbai-road') =>
    update(id, observations && { time, observations }, time);
}

test('elapsed bands, inclusive loss thresholds, configurable values and stopped heading', () => {
  for (const [dt, band] of [
    [3, 'short'],
    [4, 'rapid'],
    [30, 'rapid'],
    [31, 'coarse'],
    [75, 'coarse'],
    [76, 'long'],
  ]) {
    const poll = run();
    poll(100, [fix('a', 100, 25), fix('b', 100, 35), fix('c', 100, 24)]);
    const report = poll(100 + dt, [
      fix('a', 100 + dt, 5),
      fix('b', 100 + dt, 15),
      fix('c', 100 + dt, 0),
    ]);
    assert.equal(report.intervals[band], 3);
    assert.equal(report.activeBuses, ['short', 'long'].includes(band) ? 0 : 2);
  }
  const poll = run({ loss: 31 });
  poll(100, [fix('a', 100, 30)]);
  assert.equal(poll(110, [fix('a', 110, 0)]).activeBuses, 0);
});

test('repeats never extend evidence, conflicts and lost continuity clear votes', () => {
  for (const change of [
    null,
    [],
    [fix('bus', 120, 25)],
    [fix('bus', 120, null)],
    [fix('bus', 120, 10, 1000, -1)],
    [fix('bus', 120, 10, 2200)],
    [fix('bus', 120, 10, 900)],
    [fix('bus', 110, 10)],
  ]) {
    const poll = run();
    poll(100, [fix('bus', 100, 30)]);
    const stop = fix('bus', 110, 0);
    assert.equal(poll(110, [stop]).activeBuses, 1);
    const repeated = poll(111, [stop, fix('bus', 105, 30)]);
    assert.equal(repeated.activeBuses, 1);
    assert.deepEqual(repeated.exclusions, { duplicate: 1, reversed: 1 });
    assert.equal(repeated.events.rapid, 0);
    assert.equal(poll(change?.length === 0 ? 186 : 120, change).activeBuses, 0);
  }
  const poll = run();
  poll(100, [fix('bus', 100, 30)]);
  assert.equal(poll(110, [fix('bus', 110, 0)], 'medchal').activeBuses, 0);
});

test('a rejected match interrupts continuity', () => {
  const update = createDetector();
  const poll = (time, observations, rejected) =>
    update('road', { time, observations, rejected }, time);
  poll(100, [fix('a', 100, 35)]);
  assert.equal(poll(110, [fix('a', 110, 5)]).activeBuses, 1);
  assert.equal(poll(115, [], [{ key: 'a', at: 110 }]).activeBuses, 0);
  assert.equal(poll(120, [fix('a', 120, 5)]).activeBuses, 0);
});

test('five-minute rotation cannot link observations on either side', () => {
  const update = createDetector();
  update('road', { time: 399, observations: [fix('a', 399, 35)] }, 399, 400);
  const report = update('road', { time: 410, observations: [fix('a', 410, 5)] }, 410, 700);
  assert.equal(report.activeBuses, 0);
});

test('replaying a fix after an off-road or conflicting observation cannot restore continuity', () => {
  const update = createDetector();
  const poll = (time, observations, rejected) =>
    update('road', { time, observations, rejected }, time);
  poll(100, [fix('a', 100, 35)]);
  poll(110, [], [{ key: 'a', at: 110 }]);
  poll(111, [fix('a', 100, 35)]);
  assert.equal(poll(120, [fix('a', 120, 0)]).activeBuses, 0);
});

test('an expired previous fix cannot be revived by a delayed update', () => {
  const poll = run();
  poll(100, [fix('a', 100, 35)]);
  assert.equal(poll(221, [fix('a', 170, 5)]).activeBuses, 0);
});

test('slow reports travelling a kilometre in a minute break persistence', () => {
  const poll = run();
  poll(100, [fix('a', 100, 35)]);
  poll(110, [fix('a', 110, 0)]);
  const report = poll(170, [fix('a', 170, 0, 2000)]);
  assert.equal(report.activeBuses, 0);
  assert.equal(report.exclusions.displacement, 1);
});

test('repeated small forward jumps cannot accumulate into false persistence', () => {
  const poll = run();
  poll(100, [fix('a', 100, 35)]);
  poll(110, [fix('a', 110, 0)]);
  poll(115, [fix('a', 115, 0, 1050)]);
  assert.equal(poll(120, [fix('a', 120, 0, 1100)]).activeBuses, 0);
});

test('out-of-range speeds cannot trigger, sustain or seed drops in direct replays', () => {
  for (const bad of [-1, 198.1, NaN, Infinity]) {
    const poll = run();
    poll(100, [fix('a', 100, 35), fix('b', 100, 35)]);
    const first = poll(110, [fix('a', 110, bad), fix('b', 110, 5)]);
    assert.equal(first.events.rapid, 1);
    assert.equal(first.exclusions.invalidSpeed, 1);
    const second = poll(120, [fix('a', 120, 5), fix('b', 120, bad)]);
    assert.equal(second.events.rapid, 0);
    assert.equal(second.activeBuses, 0);
  }
  const poll = run();
  poll(100, [fix('a', 100, 198)]);
  assert.equal(poll(110, [fix('a', 110, 5)]).events.rapid, 1);
});
