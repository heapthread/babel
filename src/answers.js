import { connected, submit, listAnswers, explain, PAGE } from './api.js';
import { openPuzzles } from './date.js';
import { MIN_DIFFERENT } from './similarity.js';
import { t, applyStatic, mountSwitch } from './i18n.js';
import { CONTACT_EMAIL } from './config.js';

const $ = (id) => document.querySelector(id);
const status = $('#status');
const count = $('#count');
const list = $('#answers');
const more = $('#more');
let shown = 0; // answers on the page
let total = null;
let oldest = null; // smallest id shown: the next page starts below it
let state = 'loading'; // loading | none | ok | error | nodb
let last = null;

$('#run').addEventListener('click', async () => {
  const text = $('#check').value.trim();
  if (!connected) { status.textContent = t('noDbConnected'); return; }
  if (!text) return;
  status.textContent = t('checking');
  try { last = await submit(text, openPuzzles()[0], true); status.textContent = explain(last); } catch { status.textContent = t('serverNo'); }
});

function row(r) {
  const li = document.createElement('li');
  const meta = document.createElement('small');
  meta.dataset.id = r.id;
  meta.dataset.day = r.puzzle_date;
  meta.textContent = t('answerMeta', { id: r.id, day: r.puzzle_date });
  const text = document.createElement('p');
  text.dir = 'ltr';
  text.textContent = r.text;
  const report = document.createElement('a');
  report.className = 'report';
  report.dataset.id = r.id;
  report.dataset.day = r.puzzle_date;
  label(report);
  li.append(meta, text, report);
  return li;
}

// A mailto link per answer: the notice reaches the contact in the legal notice (DSA Art. 16).
function label(a) {
  const v = { id: a.dataset.id, day: a.dataset.day };
  a.textContent = t('report');
  a.setAttribute('aria-label', t('reportLabel', v));
  a.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('reportSubject', v))}&body=${encodeURIComponent(t('reportBody', v))}`;
}

function drawCount() {
  count.textContent = {
    loading: t('loading'), none: t('noAnswers'), nodb: t('noDbShort'), error: t('loadFailed'),
    ok: total !== null && total > shown ? t('countShown', { shown, total }) : t('countAll', { total: total ?? shown }),
  }[state];
  more.hidden = !(state === 'ok' && (total === null ? shown % PAGE === 0 : total > shown));
}

async function load() {
  if (!connected) { state = 'nodb'; drawCount(); return; }
  more.disabled = true;
  try {
    const page = await listAnswers(oldest);
    if (page.total !== null) total = page.total;
    if (page.rows.length) { list.append(...page.rows.map(row)); shown += page.rows.length; oldest = page.rows.at(-1).id; }
    state = shown ? 'ok' : 'none';
    if (page.rows.length < PAGE) total = shown; // the last page: everything is on the page
  } catch { state = shown ? 'ok' : 'error'; if (shown) status.textContent = t('loadFailed'); }
  more.disabled = false;
  drawCount();
}
more.addEventListener('click', load);

function relabel() {
  applyStatic();
  $('#spoiler').textContent = t('spoiler', { n: MIN_DIFFERENT });
  for (const m of list.querySelectorAll('small')) m.textContent = t('answerMeta', { id: m.dataset.id, day: m.dataset.day });
  for (const a of list.querySelectorAll('a.report')) label(a);
  if (last) status.textContent = explain(last);
  drawCount();
}
mountSwitch($('#lang'), relabel);
relabel();
load();
