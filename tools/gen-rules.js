import { writeFileSync } from 'node:fs';
import { rulesFor } from '../src/rules.js';
import { keyToDate } from '../src/date.js';

const day = process.argv[2] ?? '2026-11-27';
const acts = ['Warm-up', 'Alphabets', 'Nerd territory', 'Strangulation', 'World tour', 'Diacritic hell', 'Final squeeze', 'Chaos'];
let out = `# Rules: sample puzzle of ${day} (generated from src/rules.js, do not edit)

Options and numbers change every day. Other day: \`npm run rules -- YYYY-MM-DD\`.

[!] = can break earlier answers
`;
let act = 0;
const rules = rulesFor(keyToDate(day));
rules.forEach((rule, i) => {
  if (rule.act !== act) { act = rule.act; out += `\n## Act ${act}: ${acts[act - 1]}\n\n`; }
  out += `${i + 1}. ${rule.breaker ? '[!] ' : ''}${rule.text} \`${rule.id}\`\n`;
});
out += '\nAct 8 depends on what happens in the page (src/chaos.js). The server only checks the audio word of rule 78.\n';
writeFileSync(new URL('../docs/RULES.md', import.meta.url), out);
