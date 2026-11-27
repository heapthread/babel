import { SUPABASE_URL, PUBLISHABLE_KEY } from './config.js';
import { MIN_DIFFERENT } from './similarity.js';
import { solve } from './abuse.js';
import { t } from './i18n.js';

export const connected = Boolean(SUPABASE_URL && PUBLISHABLE_KEY);
export const PAGE = 50; // answers per page on the used-answers page

async function raw(path, init = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json', ...init.headers },
  });
}
async function request(path, init) {
  const res = await raw(path, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** The claim function answers 403/429 with a JSON reason ('bot', 'rate', 'origin'): pass those on. */
async function call(body) {
  const res = await raw('/functions/v1/claim', { method: 'POST', body: JSON.stringify(body) });
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (data && typeof data.ok === 'boolean') return data;
  throw new Error(`HTTP ${res.status}`);
}

/** A real claim first solves a small proof-of-work puzzle bound to this text (src/abuse.js). */
export async function submit(text, day, dryRun = false) {
  if (dryRun) return call({ text, day, dryRun: true });
  const got = await call({ action: 'challenge' });
  if (!got.ok) return got;
  const counter = await solve(got.challenge, text);
  return call({ text, day, proof: { ...got.challenge, counter } });
}

/**
 * One page of visible answers, newest first. Pass the smallest id of the page before as `before`.
 * `total` is the number of visible answers (the database counts them).
 */
export async function listAnswers(before = null, limit = PAGE) {
  const cursor = before === null ? '' : `&id=lt.${Number(before)}`;
  const res = await raw(`/rest/v1/answers?select=id,puzzle_date,text,created_at&order=id.desc&limit=${limit}${cursor}`, { headers: { Prefer: 'count=exact' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = await res.json();
  const total = Number(res.headers.get('content-range')?.split('/')[1]);
  return { rows, total: Number.isFinite(total) ? total : null };
}

export function explain(result) {
  if (result.ok) return result.id ? t('won', { id: result.id }) : t('free');
  if (result.reason === 'reused') return t('reused', { id: result.id, different: result.different, need: MIN_DIFFERENT });
  const known = ['expired', 'rules', 'busy', 'invalid', 'server', 'rate', 'bot', 'origin'];
  return t(known.includes(result.reason) ? result.reason : 'unknown');
}
