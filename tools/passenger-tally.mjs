import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const checks = [
  'distinctFixes',
  'roadDirection',
  'ambiguity',
  'roadChange',
  'trafficAhead',
  'sectionEnd',
  'expiry',
];
export function tally(sheet) {
  if (
    !sheet ||
    Array.isArray(sheet) ||
    typeof sheet !== 'object' ||
    Object.keys(sheet).some((k) => !checks.includes(k))
  )
    throw Error('Expected aggregate counts only');
  const pending = [],
    investigate = [],
    reviewed = [];
  for (const key of checks) {
    const counts = sheet[key];
    if (counts === undefined || counts === null) {
      pending.push(key);
      continue;
    }
    if (
      !Array.isArray(counts) ||
      counts.length !== 4 ||
      !counts.every((n) => Number.isSafeInteger(n) && n >= 0)
    )
      throw Error('Expected four nonnegative integer counts per check');
    const [correct, incorrect, abstained, unverifiable] = counts;
    if (incorrect || abstained) investigate.push(key);
    if (!correct && !incorrect && !abstained) pending.push(key);
    else reviewed.push({ key, correct, incorrect, abstained, unverifiable });
  }
  return { pending, investigate, reviewed };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sheet = process.argv[2]
    ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
    : Object.fromEntries(checks.map((k) => [k, null]));
  console.log(JSON.stringify(process.argv[2] ? tally(sheet) : sheet, null, 2));
}
