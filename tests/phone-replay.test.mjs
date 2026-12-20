import test from 'node:test';
import { execFileSync } from 'node:child_process';

test('Android offline frames and alert rules match the browser engine', () => {
  execFileSync(process.execPath, ['tools/phone-replay.mjs', '--check']);
});
