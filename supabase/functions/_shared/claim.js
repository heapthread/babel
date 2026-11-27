// Server-side judgement. Runs in the Edge Function and in tests.
import { evaluate, normalize } from './engine.js';
import { rulesFor } from './rules.js';
import { picks, findClosest } from './similarity.js';
import { openPuzzles, keyToDate } from './date.js';

export const MAX_INPUT = 1000;

/**
 * db: { all(day): Promise<[{id, picks}]>, insert(day, text, picks, seenMaxId): Promise<id|null> }
 * `insert` returns null if another answer for that day arrived since `all()` was read.
 */
export async function claim(body, db, instant = new Date()) {
  const { text, day, dryRun = false } = body ?? {};
  if (typeof text !== 'string' || !text || text.length > MAX_INPUT) return { ok: false, reason: 'invalid' };
  if (!openPuzzles(instant).includes(day)) return { ok: false, reason: 'expired' };
  const t = normalize(text);
  const rules = rulesFor(keyToDate(day));

  if (!dryRun) {
    const state = evaluate(t, rules.length, keyToDate(day), rules);
    if (!state.won) {
      return { ok: false, reason: 'rules', failed: state.results.filter((r) => !r.ok).map((r) => r.id) };
    }
  }

  const mine = picks(t, rules);
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = await db.all(day);
    const hit = findClosest(mine, rows);
    if (hit) return { ok: false, reason: 'reused', ...hit };
    if (dryRun) return { ok: true };
    const id = await db.insert(day, t, mine, rows.reduce((max, r) => Math.max(max, r.id), 0));
    if (id !== null) return { ok: true, id };
  }
  return { ok: false, reason: 'busy' };
}
