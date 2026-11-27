// Prints {script: [assigned code points]} for the game's 34 writing systems (input for check-fonts.py).
import { SCRIPTS } from '../src/scripts.js';
const out = {};
for (const s of SCRIPTS) {
  const re = new RegExp(`^\\p{Script=${s}}$`, 'u');
  out[s] = [];
  for (let c = 0; c <= 0x10ffff; c++) if (re.test(String.fromCodePoint(c))) out[s].push(c);
}
console.log(JSON.stringify(out));
