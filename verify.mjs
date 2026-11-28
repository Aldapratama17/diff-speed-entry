// Differential tests deliberately include ambiguous histories, newline markers,
// context merging, CRs, and UTF-16 code units. The oracle stays outside git.
import { readFileSync } from 'node:fs';
import { run } from './solve.js';
import { run as reference } from './ref/solve.js';

function check(input, expected = reference(input)) {
  const actual = run(input);
  if (actual !== expected) {
    throw new Error(`Mismatch for ${JSON.stringify(input)}\nExpected: ${expected}\nActual: ${actual}`);
  }
}

const cases = JSON.parse(readFileSync('practice/input/cases.json', 'utf8'));
let expected;
try {
  expected = JSON.parse(readFileSync('practice/reference/answers.json', 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  expected = JSON.parse(readFileSync('practice/reference/expected.json', 'utf8')).cases.map(c => c.output);
}
if (expected.length !== cases.length) throw new Error('Practice answer count differs');
for (let i = 0; i < cases.length; i++) check(cases[i].input, expected[i]);
console.log(`${cases.length}/${cases.length} exact`);

const texts = [''];
for (let n = 1; n <= 6; n++) {
  for (let mask = 0; mask < 2 ** n; mask++) {
    let text = '';
    for (let j = 0; j < n; j++) text += (mask >> j & 1) ? 'a' : '\n';
    texts.push(text);
  }
}
for (const old of texts) for (const next of texts) check({ old, new: next });
console.log(`${texts.length ** 2} exhaustive pairs exact`);

let state = 73921;
function random(n) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state % n;
}
const tokens = ['a\n', 'b\n', 'c\n', '\n', 'a\r\n', '\r', '💡\n', '\ud800\n', '\u0000\n'];
for (let t = 0; t < 30000; t++) {
  let old = '';
  let next = '';
  for (let j = random(45); j > 0; j--) old += tokens[random(tokens.length)];
  for (let j = random(45); j > 0; j--) next += tokens[random(tokens.length)];
  if (random(2)) old = old.slice(0, -1);
  if (random(2)) next = next.slice(0, -1);
  check({ old, new: next });
}
console.log('30000 randomized pairs exact');
