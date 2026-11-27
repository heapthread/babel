// Reuse check. An answer is identified by WHICH options it chose, so reordering,
// padding or renaming nothing can disguise a copy.

/** A new answer must differ from every used one in at least this many choice rules. */
export const MIN_DIFFERENT = 10;

/** { ruleId: [indexes of the options present in the text] } */
export const picks = (text, rules) => Object.fromEntries(rules
  .filter((r) => r.options)
  .map((r) => [r.id, r.options.flatMap((o, i) => (o.present(text) ? [i] : []))]));

/** Rules where `a` shares no option with `b`. A rule `a` has not answered counts too. */
export const differences = (a, b) => Object.keys(a)
  .filter((id) => !a[id].some((i) => b[id]?.includes(i))).length;

/** Closest used answer below MIN_DIFFERENT, or null. rows: [{id, picks}] */
export function findClosest(mine, rows) {
  let hit = null;
  for (const row of rows) {
    const d = differences(mine, row.picks);
    if (d < (hit ? hit.different : MIN_DIFFERENT)) hit = { id: row.id, different: d };
  }
  return hit;
}
