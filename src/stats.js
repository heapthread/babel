// Local stats. Kept in this browser only (localStorage), never sent anywhere.
const KEY = 'babel-stats-v1';
const KEEP = 400; // most recent days remembered

export const empty = () => ({ wins: 0, winDays: [], playDays: [], shortest: null, longest: null, bestRule: 0 });

const addDay = (list, day) => (list.includes(day) ? list : [...list, day].sort().slice(-KEEP));

/** Called whenever the player's progress changes. */
export function recordPlay(s, day, revealed) {
  return { ...s, playDays: addDay(s.playDays, day), bestRule: Math.max(s.bestRule, revealed) };
}

/** Called once the server accepted a win. One win per puzzle day counts. */
export function recordWin(s, day, length) {
  if (s.winDays.includes(day)) return s;
  return {
    ...s,
    wins: s.wins + 1,
    winDays: addDay(s.winDays, day),
    shortest: s.shortest === null ? length : Math.min(s.shortest, length),
    longest: s.longest === null ? length : Math.max(s.longest, length),
  };
}

const dayNumber = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86_400_000; };

/** Consecutive winning days. The current streak is still alive if the last win was today or yesterday. */
export function streaks(s, today) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of s.winDays) {
    run = prev !== null && dayNumber(d) - prev === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = dayNumber(d);
  }
  const alive = prev !== null && dayNumber(today) - prev <= 1;
  return { current: alive ? run : 0, best };
}

export function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && Array.isArray(raw.winDays) && Array.isArray(raw.playDays)) return { ...empty(), ...raw };
  } catch { /* none or unreadable */ }
  return empty();
}
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
