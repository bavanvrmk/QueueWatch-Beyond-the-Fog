import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

function run(tool, ...args) {
  const path = fileURLToPath(new URL(`../tools/${tool}.mjs`, import.meta.url));
  return JSON.parse(
    execFileSync(process.execPath, [path, ...args], { encoding: 'utf8', stdio: 'pipe' }),
  );
}

function inputs(t, contents) {
  const dir = mkdtempSync(join(tmpdir(), 'queuewatch-field-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const observations = join(dir, 'observations.ndjson');
  const empty = join(dir, 'empty.json');
  writeFileSync(observations, contents);
  writeFileSync(empty, '[]');
  return { observations, empty };
}

for (const contents of ['', ' \r\n\t\n']) {
  const kind = contents ? 'whitespace-only' : 'empty';
  test(`${kind} trip creates no blind review windows`, (t) => {
    const { observations, empty } = inputs(t, contents);
    assert.deepEqual(run('review-windows', observations, empty), []);
  });
  test(`${kind} trip supplies no coverage or performance estimates`, (t) => {
    const { observations, empty } = inputs(t, contents);
    const { coverage, evaluation } = run('score', observations, empty, empty);
    assert.deepEqual(coverage, []);
    assert.equal(evaluation.monitored, 0);
    assert.equal(evaluation.precision, null);
    assert.equal(evaluation.recall, null);
    assert.equal(evaluation.falseAlarmRate, null);
    assert.deepEqual(evaluation.delaySeconds, []);
  });
}

test('both readers reject a truncated nonblank record', (t) => {
  const { observations, empty } = inputs(t, '\n{\n');
  const parseFailure = (error) => error.status === 1 && error.stderr.includes('SyntaxError');
  assert.throws(() => run('review-windows', observations, empty), parseFailure);
  assert.throws(() => run('score', observations), parseFailure);
});

test('a fresh passenger worksheet leaves every check pending', (t) => {
  const { empty } = inputs(t, '');
  const sheet = run('passenger-tally');
  assert.equal(Object.keys(sheet).length, 7);
  assert.ok(Object.values(sheet).every((value) => value === null));
  writeFileSync(empty, JSON.stringify(sheet));
  assert.deepEqual(run('passenger-tally', empty), {
    pending: Object.keys(sheet),
    investigate: [],
    reviewed: [],
  });
});
