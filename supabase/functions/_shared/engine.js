import { rulesFor } from './rules.js';

export const normalize = (t) => t.normalize('NFC');

/** Rules reveal one at a time. A revealed rule stays revealed. */
export function evaluate(text, revealed = 1, date = new Date(), rules = rulesFor(date), ctx = undefined) {
  const t = normalize(text);
  let n = Math.min(Math.max(revealed, 1), rules.length);
  // While a writing system is banned (rule 76) every other rule pauses: it counts as met.
  const banned = ctx?.ban?.state === 'active';
  const run = (rule) => (banned && rule.id !== 'ban'
    ? { ...rule, ok: true, paused: true }
    : { ...rule, ok: t !== '' && rule.check(t, ctx) });
  const results = rules.slice(0, n).map(run);
  while (n < rules.length && results.every((x) => x.ok)) results.push(run(rules[n++]));
  return { results, revealed: n, won: n === rules.length && results.every((x) => x.ok) };
}
