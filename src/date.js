/** One shared "today" for browser and server: the calendar date in Berlin. */
export function gameDate(instant = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(instant).map((p) => [p.type, Number(p.value)]));
  return new Date(parts.year, parts.month - 1, parts.day, 12);
}

/** 'YYYY-MM-DD' of a calendar date made by gameDate(). Names a daily puzzle. */
export const dateKey = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()]
  .map((n) => String(n).padStart(2, '0')).join('-');

export const keyToDate = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** Puzzles that may still be claimed: today's, and yesterday's for late finishers. */
export function openPuzzles(instant = new Date()) {
  const today = gameDate(instant);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12);
  return [dateKey(today), dateKey(yesterday)];
}
