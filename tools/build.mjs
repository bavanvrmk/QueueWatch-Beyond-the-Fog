import './build-india.mjs';
import { endpoint } from './build-pilot.mjs';
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs';
const file = (name) => read(name, 'utf8').replaceAll('\r\n', '\n');
const js = [
  'src/roads.mjs',
  'src/traffic.mjs',
  'src/pilot.mjs',
  'src/braking.mjs',
  'aws/controls.mjs',
  'src/groups.mjs',
  'src/session.mjs',
  'web/ui.mjs',
]
  .map((path) =>
    file(path)
      .replace(/^import\s+[^;]+;/gm, '')
      .replace(/^export /gm, ''),
  )
  .join('\n');
if (/<\/script/i.test(js)) throw new Error('Unexpected script terminator');
const html = file('web/index.html')
  .replace('/*STYLE*/', () => file('web/style.css'))
  .replace('/*SCRIPT*/', () => 'const endpoint=' + JSON.stringify(endpoint) + ';\n' + js);
mkdirSync('dist', { recursive: true });
write('dist/index.html', html);
mkdirSync('dist/offline', { recursive: true });
for (const name of ['manifest.json', 'nh65.json']) {
  write('dist/offline/' + name, read('docs/offline/' + name));
}
console.log('Built dist/index.html', endpoint ? '(AWS and direct)' : '(direct)');
