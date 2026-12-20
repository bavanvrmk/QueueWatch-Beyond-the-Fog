import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const read = (p) => readFileSync(p, 'utf8').replaceAll('\r\n', '\n');
export const endpoint = process.env.QUEUEWATCH_ENDPOINT ?? '';
if (
  endpoint &&
  !/^https:\/\/[a-z0-9]+\.execute-api\.ap-south-1\.amazonaws\.com\/v1\/corridors\/mumbai-road$/.test(
    endpoint,
  )
)
  throw Error('Invalid pilot endpoint');
for (const p of [
  'aws/pilot.mjs',
  'aws/worker.mjs',
  'aws/metrics.mjs',
  'aws/controls.mjs',
  'src/braking.mjs',
  'src/groups.mjs',
  'src/roads.mjs',
  'src/traffic.mjs',
  'src/pilot.mjs',
]) {
  mkdirSync('dist/pilot/' + p.split('/')[0], { recursive: true });
  copyFileSync(p, 'dist/pilot/' + p);
}
const js = ['src/roads.mjs', 'src/traffic.mjs', 'src/pilot.mjs', 'web/pilot.mjs']
  .map((p) =>
    read(p)
      .replace(/^import\s+[^;]+;/gm, '')
      .replace(/^export /gm, ''),
  )
  .join('\n');
if (/<\/script/i.test(js)) throw Error('Invalid module');
const html = read('web/pilot.html').replace(
  '/*APP*/',
  () => 'const endpoint=' + JSON.stringify(endpoint) + ';\n' + js,
);
writeFileSync('dist/pilot.html', html);
