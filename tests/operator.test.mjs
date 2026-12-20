import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publish, operatorView, combinedScreen } from '../src/pilot.mjs';
import { snapshotFixture, observed as at } from './operator-fixture.mjs';

test('control ambiguity and coverage gaps take precedence in the combined view', () => {
  const screens = ['near-control', 'unmapped', 'possible-queue', 'shared-drop', 'insufficient'];
  for (const [index, screen] of screens.entries()) {
    for (const other of screens.slice(index)) {
      assert.equal(combinedScreen([{ screen: other }, { screen }]), screen);
      assert.equal(combinedScreen([{ screen }, { screen: other }]), screen);
    }
  }
});

test('AWS reader retains aggregate directions only, separating newly observed and ongoing drops', () => {
  const raw = snapshotFixture();
  raw.tracks = ['private'];
  raw.evidence.directions[0].group.ids = ['private'];
  raw.evidence.directions[1].vehicle = 'private';
  const row = publish(raw, at);
  assert.deepEqual(publish(row, at), row);
  assert.ok(!JSON.stringify(row).includes('private'));
  assert.equal(row.evidence.coarse, 1);
  const view = operatorView(row, 1);
  assert.equal(view.state, 'near-control');
  assert.equal(view.coarse, 2);
  assert.ok(view.group.stop && view.group.signal);
  assert.equal(operatorView(row).group.start, 7364);
  assert.equal(operatorView(row, -1).active, 0);
  assert.equal(operatorView(row, -1).group, null);
  assert.equal(row.queueTail, null);
});

test('evidence expires before the row and never gives an inferred direction for legacy responses', () => {
  const raw = snapshotFixture();
  assert.equal(operatorView(publish(raw, at + 10)).state, 'no-history');
  assert.equal(publish(raw, at + 60), null);
  delete raw.evidence.directions;
  const row = publish(raw, at);
  assert.equal(operatorView(row).state, 'legacy');
  assert.equal(operatorView(row).rapid, null);
  assert.equal(operatorView(row, 1).state, 'no-history');
  assert.equal(
    operatorView(publish({ ...row, medianKph: null, speedCount: 0 }, at)).state,
    'position-only',
  );
});

test('malformed or contradictory group fields cannot reach the operator view', () => {
  for (const patch of [
    { dir: -1 },
    { count: 3 },
    { start: -1 },
    { end: 8000 },
    { duration: -1 },
    { latest: at + 1 },
    { latest: at - 72 },
    { stop: false, signal: false },
    { upstream: 'yes' },
  ]) {
    const raw = snapshotFixture();
    Object.assign(raw.evidence.directions[0].group, patch);
    assert.equal(publish(raw, at).evidence, undefined);
  }
  const raw = snapshotFixture();
  raw.evidence.active++;
  assert.equal(publish(raw, at).evidence, undefined);
  raw.evidence.active--;
  raw.evidence.screen = 'possible-queue';
  assert.equal(publish(raw, at).evidence, undefined);
  assert.equal(publish({ ...raw, corridor: 'delhi' }, at), null);
});
