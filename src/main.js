import { evaluate } from './engine.js';
import { length, rulesFor } from './rules.js';
import { openPuzzles, keyToDate } from './date.js';
import { seeded, sample } from './random.js';
import { guardInput } from './guard.js';
import { mountEditor } from './editor.js';
import { mountPicker } from './picker.js';
import { ruleKeys } from './rulekeys.js';
import { actName } from './acts.js';
import { connected, submit, explain } from './api.js';
import * as C from './chaos.js';
import { t, getLang, applyStatic, mountSwitch } from './i18n.js';
import * as S from './stats.js';
import { drawCard, shareText } from './share.js';

const KEY = 'babel-save-v1';
const COMPACT_AFTER = 15; // once more rules than this are revealed, passed rules take one line
const $ = (id) => document.querySelector(id);
const input = $('#input');
const notice = $('#notice');
const button = $('#claim');
const claimNote = $('#claim-note');
const status = $('#status');
let stats = S.load();
let cardBlob = null;
let winId = null; // id of the accepted answer, for the share card
let lastResult = null; // the last server answer, kept so a language switch can say it again
const editor = mountEditor(input);
let revealed = 1;
let claimed = '';
let timer;
let day = openPuzzles()[0];
// Each player sees options in a different order, so "take the first" does not collide.
let seed = String(Math.random());
let chaos = C.idle(); // state of the chaos act (rules 75-79), see src/chaos.js
let lastValue = ''; // the box as of the last accepted edit, to follow edits through the chaos state
let audioShown = false;
const retypeInput = $('#retype-input');

try {
  const save = JSON.parse(localStorage.getItem(KEY));
  if (save) {
    input.value = (save.text ?? '').normalize('NFC');
    seed = save.seed ?? seed;
    // Resume only while that puzzle can still be claimed.
    if (openPuzzles().includes(save.day)) {
      ({ day, revealed = 1, claimed = '' } = save);
      if (save.chaos) chaos = save.chaos;
      // Come back to a paused game, never to a fire that kept burning.
      if (C.running(chaos)) chaos = { ...chaos, paused: true };
    }
  }
} catch { /* storage unavailable: play without saving */ }

lastValue = input.value;

function showDay() {
  $('#day').textContent = t('puzzleOf', { d: day });
  $('#today').hidden = day === openPuzzles()[0];
}

/** Options in this player's order. */
const optionsOf = (rule) => sample(seeded(`${seed}:${day}:${rule.id}`), rule.options);
const plainText = (rule) => (rule.options
  ? `${rule.intro} ${optionsOf(rule).map((o) => o.label).join(', ')}`
  : rule.text);

/** Rule text as DOM. Each option sits in <bdi>, so Arabic or Hebrew cannot reorder its neighbours. */
function ruleNodes(rule) {
  if (!rule.options) return [rule.text];
  const out = [`${rule.intro} `];
  optionsOf(rule).forEach((o, i) => {
    if (i) out.push(' · ');
    const bdi = document.createElement('bdi');
    bdi.textContent = o.label;
    out.push(bdi);
    if (o.hint) {
      // The flag is decoration (aria-hidden); the text carries the meaning. Never the spelling.
      const hint = document.createElement('span');
      hint.className = 'opt-hint';
      if (o.hint.flag) {
        const flag = document.createElement('span');
        flag.setAttribute('aria-hidden', 'true');
        flag.textContent = `${o.hint.flag} `;
        hint.append(flag);
      }
      hint.append(`(${o.hint.text})`);
      out.push(' ', hint);
    }
  });
  return out;
}

// ---- Typing -----------------------------------------------------------------------------
// Must be attached before the render listener.
let noticeTimer;
const guard = guardInput(input, () => {
  notice.textContent = t('noPaste');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 5000);
});
const retypeGuard = guardInput(retypeInput, () => {
  notice.textContent = t('noPaste');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 5000);
});
let composing = false;
input.addEventListener('compositionstart', () => { composing = true; });

/** Rewrite the box as NFC. Never during an IME composition. Keeps the selection. */
function normalizeBox() {
  const raw = input.value;
  const nfc = raw.normalize('NFC');
  if (composing || nfc === raw) return;
  const { selectionStart: a, selectionEnd: b } = input;
  input.value = nfc;
  input.setSelectionRange(raw.slice(0, a).normalize('NFC').length, raw.slice(0, b).normalize('NFC').length);
  guard.accept();
}

/** Keys go to the retype box while it has the focus, otherwise to the main box. */
function edit(replace) {
  const el = document.activeElement === retypeInput ? retypeInput : input;
  const a = el.selectionStart;
  const b = el.selectionEnd;
  const { text, caret } = replace(el.value, a, b);
  el.value = text;
  el.setSelectionRange(caret, caret);
  if (el === input) { normalizeBox(); guard.accept(); } else retypeGuard.accept();
  el.dispatchEvent(new Event('input'));
}

/** Follow the last edit through the chaos state. Edits that touch the locked character are undone. */
function trackEdit() {
  const now = input.value;
  if (now === lastValue) return;
  const r = C.applyEdit(chaos, lastValue, now);
  if (r.violated) {
    const at = chaos.lock.at;
    input.value = lastValue;
    input.setSelectionRange(at + chaos.lock.char.length, at + chaos.lock.char.length);
    guard.accept();
    notice.textContent = t('lockedNotice');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.textContent = ''; }, 5000);
    return;
  }
  chaos = r.ctx;
  lastValue = now;
}

const picker = mountPicker($('#picker'), {
  insert: (c) => edit((v, a, b) => ({ text: v.slice(0, a) + c + v.slice(b), caret: a + c.length })),
  // Delete the selection, or the code point before the caret (not a "grapheme": see CLAUDE.md).
  erase: () => edit((v, a, b) => {
    if (a !== b) return { text: v.slice(0, a) + v.slice(b), caret: a };
    const before = [...v.slice(0, a)];
    before.pop();
    const head = before.join('');
    return { text: head + v.slice(a), caret: head.length };
  }),
});

// ---- Keys drawer ------------------------------------------------------------------------
const drawer = $('#drawer');
const keysToggle = $('#keys-toggle');
function setKeys(open) {
  drawer.hidden = !open;
  keysToggle.setAttribute('aria-expanded', String(open));
  keysToggle.textContent = t(open ? 'keysOpen' : 'keysClosed');
  document.body.style.paddingBottom = open ? `${drawer.offsetHeight}px` : '';
  // Bring the editor to the top, where it sticks, so the drawer never covers it.
  if (open) $('.bar').scrollIntoView({ block: 'start' });
}
keysToggle.addEventListener('click', () => setKeys(drawer.hidden));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !drawer.hidden) { setKeys(false); keysToggle.focus(); }
});

// ---- Rule list --------------------------------------------------------------------------
const announceBox = $('#announce');
const openRules = new Set(); // compact rules the player expanded
let drawn = null; // { revealed, sig }: what the list shows, null before the first draw
let seen = null; // Map rule id -> ok, for announcements
const pending = new Map(); // rule id -> message; the latest change per rule wins
let announceTimer;

function announceLater(messages) {
  for (const m of messages) {
    // A "revealed" message already tells the player the rule exists: do not replace it.
    if (!(pending.get(m.id)?.reveal && !m.reveal)) pending.set(m.id, m);
  }
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    const all = [...pending.values()].map((m) => m.text);
    pending.clear();
    const shown = all.slice(-4); // newest changes matter most
    const extra = all.length - shown.length;
    announceBox.textContent = [...(extra > 0 ? [t('sayEarlier', { n: extra })] : []), ...shown].join(' ');
  }, 700);
}

function keysButton(rule, n) {
  if (!ruleKeys(rule)) return null;
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = t('keys');
  b.setAttribute('aria-label', t('keysFor', { n }));
  b.addEventListener('click', () => { picker.showRule(rule, n); setKeys(true); });
  return b;
}

function ruleItem({ rule, n, ok }, marked, { compact, isNew }) {
  const paused = Boolean(rule.paused);
  const li = document.createElement('li');
  li.className = `rule ${ok ? 'ok' : 'bad'}${paused ? ' paused' : ''}${isNew ? ' new' : ''}${compact ? ' compact' : ''}`;
  li.id = `rule-${n}`;
  const text = document.createElement('span');
  text.className = compact ? 'oneline' : 'text';
  text.append(...ruleNodes(rule));
  const status = Object.assign(document.createElement('span'), { className: 'status', textContent: paused ? t('statusPaused') : ok ? t('statusPassed') : t('statusBroken') });
  const keys = keysButton(rule, n);

  if (compact) {
    const details = document.createElement('details');
    details.open = openRules.has(rule.id);
    details.addEventListener('toggle', () => (details.open ? openRules.add(rule.id) : openRules.delete(rule.id)));
    const summary = document.createElement('summary');
    summary.append(status, ` ${t('ruleN', { n })}${rule.breaker ? ' 💀' : ''}: `, text);
    const more = document.createElement('div');
    more.className = 'more';
    const full = document.createElement('p');
    full.append(...ruleNodes(rule));
    more.append(full);
    if (rule.breaker) more.append(Object.assign(document.createElement('p'), { className: 'tag', textContent: t('breakerLong') }));
    if (keys) more.append(keys);
    details.append(summary, more);
    li.append(details);
    return li;
  }

  // The big number is for the eye; the "Rule n" text stays for screen readers.
  const num = Object.assign(document.createElement('span'), { className: 'num', textContent: String(n) });
  num.setAttribute('aria-hidden', 'true');
  li.append(num);
  const entry = document.createElement('div');
  entry.className = 'entry';
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.append(status, Object.assign(document.createElement('span'), { className: 'rule-n', textContent: t('ruleN', { n }) }));
  if (rule.breaker) meta.append(Object.assign(document.createElement('span'), { className: 'tag', textContent: t('breakerShort') }));
  const body = document.createElement('p');
  body.append(text);
  entry.append(meta, body);
  const actions = document.createElement('div');
  actions.className = 'actions';
  if (keys) actions.append(keys);
  if (!ok && marked) actions.append(Object.assign(document.createElement('span'), { className: 'marked', textContent: marked === 1 ? t('marked1') : t('markedN', { n: marked }) }));
  if (actions.childNodes.length) entry.append(actions);
  li.append(entry);
  return li;
}

/** Group consecutive items of one act under an act header. */
function groups(items, firstNew) {
  const out = [];
  for (const item of items) {
    const act = item.rule.act;
    if (out.at(-1)?.act !== act) {
      const header = Object.assign(document.createElement('h3'), { className: 'act', textContent: t('actHead', { n: act, name: actName(act) }) });
      const ol = Object.assign(document.createElement('ol'), { className: 'rules' });
      out.push({ act, header, ol });
    }
    const g = out.at(-1);
    if (item.n >= firstNew) g.header.classList.add('new');
    g.ol.append(item.li);
  }
  return out.flatMap((g) => [g.header, g.ol]);
}

function drawRules(state, markCounts) {
  const firstNew = drawn ? drawn.revealed + 1 : Infinity;
  const compact = state.revealed > COMPACT_AFTER;
  const items = state.results.map((rule, i) => ({ rule, n: i + 1, ok: rule.ok }));
  const build = (list) => list.map((item) => ({
    ...item,
    li: ruleItem(item, markCounts[item.n - 1], { compact: compact && item.ok, isNew: item.n >= firstNew }),
  }));
  const broken = build(items.filter((x) => !x.ok).sort((a, b) => b.n - a.n)); // newest first
  const passed = build(items.filter((x) => x.ok));
  $('#broken').replaceChildren(...groups(broken, firstNew));
  $('#passed').replaceChildren(...groups(passed, firstNew));
  $('#broken-section').hidden = !broken.length;
  $('#passed-section').hidden = !passed.length;
  $('#broken-count').textContent = `(${broken.length})`;
  $('#passed-count').textContent = `(${passed.length})`;
}

/** Tell screen readers only what changed. */
function announceChanges(state) {
  const messages = [];
  state.results.forEach((rule, i) => {
    const was = seen?.get(rule.id);
    if (seen && was === undefined) {
      messages.push({ id: rule.id, reveal: true, text: t('sayRevealed', { n: i + 1, text: plainText(rule) }) + (rule.breaker ? t('breakerSay') : '') });
    } else if (seen && was !== rule.ok) {
      messages.push({ id: rule.id, text: t(rule.ok ? 'sayMet' : 'sayBroken', { n: i + 1 }) });
    }
  });
  seen = new Map(state.results.map((rule) => [rule.id, rule.ok]));
  if (messages.length) announceLater(messages);
}

function render() {
  const raw = input.value;
  const text = raw.normalize('NFC');
  const date = keyToDate(day);
  const rules = rulesFor(date);
  let state = evaluate(text, revealed, date, rules, chaos);
  if (kickChaos(state, rules, text)) state = evaluate(text, revealed, date, rules, chaos);
  revealed = state.revealed;

  // Marks are offsets into the NFC text, so only draw them while the box holds exactly that.
  const markCounts = state.results.map((rule) => (!rule.ok && rule.marks && raw === text ? rule.marks(text, chaos) : []));
  const clean = raw === text;
  const lock = chaos.lock.state === 'locked' ? [[chaos.lock.at, chaos.lock.at + chaos.lock.char.length]] : [];
  editor.update(markCounts.flat(), { fire: clean && chaos.fire.state === 'burning' ? chaos.fire.ranges : [], lock: clean ? lock : [] });
  drawChaos(rules, state);

  const current = rules[state.revealed - 1];
  $('#where').textContent = t('where', { n: state.revealed, total: rules.length, act: t('act', { n: current.act, name: actName(current.act) }), len: length(text) });
  // The scoreboard repeats #where for the eye; screen readers read #where.
  $('#sc-rule').textContent = String(state.revealed);
  $('#sc-total').textContent = String(rules.length);
  $('#sc-actno').textContent = t('actNo', { n: current.act });
  $('#sc-act').textContent = actName(current.act);
  $('#sc-len').textContent = String(length(text));
  const passedCount = state.results.filter((r) => r.ok).length;
  const bar = $('#progress');
  bar.max = rules.length;
  bar.value = passedCount;
  bar.title = t('progressTitle', { a: passedCount, b: rules.length });

  const sig = `${getLang()}|${day}|${seed}|${chaosSig()}|${state.results.map((r, i) => `${r.ok ? 1 : 0}${markCounts[i].length}`).join('')}`;
  if (!drawn || drawn.sig !== sig) {
    drawRules(state, markCounts.map((m) => m.length));
    announceChanges(state);
    drawn = { revealed: state.revealed, sig };
  }

  // The game is only won once the server has accepted the answer.
  const won = state.won && text === claimed;
  document.body.classList.toggle('won', won);
  button.hidden = !state.won || won;
  claimNote.hidden = button.hidden;
  button.disabled = !connected;
  if (state.won && !connected) status.textContent = t('noDb');
  showWin(won, rules.length, text);
  stats = S.recordPlay(stats, day, state.revealed);
  S.save(stats);
  try { localStorage.setItem(KEY, JSON.stringify({ text: raw, revealed, claimed, day, seed, chaos })); } catch { /* ignore */ }
  return { text, state };
}

// Late in the game, warn early if the text is already close to a used answer.
function scheduleCheck(text, state) {
  clearTimeout(timer);
  if (!connected || length(text) < 150 || text === claimed) return;
  timer = setTimeout(async () => {
    try {
      const result = await submit(text, day, true);
      if (input.value.normalize('NFC') !== text) return;
      status.textContent = result.ok && !state.won ? '' : explain(result);
    } catch { status.textContent = t('checkFailed'); }
  }, 2000);
}

input.addEventListener('input', (e) => {
  status.textContent = '';
  if (!e.isComposing) { normalizeBox(); trackEdit(); }
  const { text, state } = render();
  scheduleCheck(text, state);
});
input.addEventListener('compositionend', () => {
  composing = false;
  normalizeBox();
  trackEdit();
  const { text, state } = render();
  scheduleCheck(text, state);
});

button.addEventListener('click', async () => {
  const text = input.value.normalize('NFC');
  clearTimeout(timer);
  button.disabled = true;
  status.textContent = t('checking');
  try {
    const result = await submit(text, day);
    lastResult = result;
    if (result.ok) {
      claimed = text;
      stats = S.recordWin(stats, day, length(text));
      drawStats();
      winId = result.id ?? null;
    }
    render();
    status.textContent = explain(result);
  } catch {
    render();
    status.textContent = t('unreachable');
  }
});

function restart(newDay) {
  clearTimeout(timer);
  if (newDay) day = newDay;
  revealed = 1;
  claimed = '';
  chaos = C.idle();
  audioShown = false;
  retypeInput.value = '';
  drawn = null;
  seen = null;
  openRules.clear();
  status.textContent = '';
  notice.textContent = '';
  announceBox.textContent = '';
  clearTimeout(announceTimer);
  pending.clear();
  showDay();
}

$('#today').addEventListener('click', () => { restart(openPuzzles()[0]); render(); });

// Start over asks first, in the page, so it never steals focus while typing.
const resetBox = $('#reset-confirm');
const resetButton = $('#reset');
function askReset(open) {
  resetBox.hidden = !open;
  resetButton.setAttribute('aria-expanded', String(open));
}
resetButton.addEventListener('click', () => { askReset(true); $('#reset-no').focus(); });
$('#reset-no').addEventListener('click', () => { askReset(false); resetButton.focus(); });
$('#reset-yes').addEventListener('click', () => {
  askReset(false);
  input.value = '';
  lastValue = '';
  guard.accept();
  restart();
  render();
  announceBox.textContent = t('startedOver');
  input.focus();
});

// ---- Chaos act (rules 75-79) ------------------------------------------------------------
const say = (id, text) => announceLater([{ id: `chaos-${id}`, text }]);
const chaosSig = () => `${chaos.fire.state}${chaos.ban.state}${chaos.lock.state}${chaos.retype.state}${chaos.paused}`;
const seedFor = (name) => seeded(`${seed}:${day}:${name}`);
const countChars = (ranges) => ranges.reduce((n, [a, b]) => n + [...input.value.slice(a, b)].length, 0);

/** Start each chaos effect the moment its rule is revealed. Returns true when something started. */
function kickChaos(state, rules, text) {
  const before = chaos;
  if (state.revealed >= 75 && chaos.fire.state === 'idle') chaos = C.ignite(chaos, text, seedFor('fire'));
  if (state.revealed >= 76 && chaos.ban.state === 'idle') chaos = C.startBan(chaos, text, seedFor('ban'));
  if (state.revealed >= 77 && chaos.lock.state === 'idle') chaos = C.lockOne(chaos, text, seedFor('lock'));
  if (state.revealed >= 79 && chaos.retype.state === 'idle') chaos = C.startRetype(chaos, C.actOneWords(text, rules));
  return chaos !== before;
}

let chaosSeen = null;
function drawChaos(rules, state) {
  const on = C.started(chaos);
  $('#chaos').hidden = !on;
  $('#chaos-line').hidden = !on;
  if (!on) return;
  const { fire, ban, lock, retype, ash } = chaos;
  const secs = (ms) => Math.max(0, Math.ceil(ms / 1000));
  const parts = [];
  if (fire.state === 'burning') parts.push(t('fireBurning', { n: countChars(fire.ranges) }));
  if (ban.state === 'active') parts.push(t('banShort', { script: ban.script.replaceAll('_', ' '), s: secs(ban.left) }));
  if (retype.state === 'show') parts.push(t('memorise', { s: secs(retype.left) }));
  $('#chaos-state').textContent = chaos.paused ? t('chaosPaused') : parts.join(' · ');
  const pause = $('#chaos-pause');
  pause.disabled = !C.running(chaos);
  pause.textContent = t(chaos.paused ? 'resume' : 'pause');
  pause.setAttribute('aria-pressed', String(chaos.paused));

  $('#fire-box').hidden = fire.state === 'idle';
  $('#fire-info').textContent = fire.state === 'burning'
    ? t(countChars(fire.ranges) === 1 ? 'fireInfo1' : 'fireInfoN', { n: countChars(fire.ranges), s: C.FIRE_EVERY / 1000 })
    : t(ash.length ? 'fireOutAsh' : 'fireOut');
  $('#fire-select').hidden = fire.state !== 'burning';
  $('#fire-restore').hidden = !ash.length || ban.state === 'active';

  $('#ban-box').hidden = ban.state === 'idle';
  $('#ban-info').textContent = ban.state === 'active'
    ? t('banInfo', { script: ban.script.replaceAll('_', ' '), s: secs(ban.left), again: ban.rounds > 1 ? t('banAgain') : '' })
    : t('banOver');
  const bar = $('#ban-progress');
  bar.hidden = ban.state !== 'active';
  bar.value = C.BAN_FOR / 1000 - secs(ban.left);
  bar.max = C.BAN_FOR / 1000;

  $('#lock-info').hidden = lock.state !== 'locked';
  $('#lock-info').textContent = t('lockInfo', { c: lock.char });

  const audio = rules.find((r) => r.id === 'audio');
  $('#audio-box').hidden = state.revealed < rules.indexOf(audio) + 1;
  $('#audio-word').hidden = !audioShown;
  $('#audio-show').setAttribute('aria-expanded', String(audioShown));
  $('#audio-show').textContent = t(audioShown ? 'audioHide' : 'audioShow');
  if (audioShown) {
    const w = $('#audio-word');
    w.textContent = audio.word.f;
    w.lang = audio.word.locale;
  }

  $('#retype-box').hidden = retype.state === 'idle';
  $('#retype-words').hidden = retype.state !== 'show';
  $('#retype-words').textContent = retype.words.join('  ');
  $('#retype-ask').hidden = retype.state !== 'ask';
  document.body.classList.toggle('memory', retype.state === 'ask');
  $('#retype-info').textContent = {
    show: t('retypeShow', { s: secs(retype.left) }),
    ask: t('retypeAsk'),
    done: t('retypeDone'),
  }[retype.state] ?? '';

  const now = { fire: fire.state, ban: ban.state, retype: retype.state, lock: lock.state, paused: chaos.paused };
  if (chaosSeen) {
    if (now.fire !== chaosSeen.fire && now.fire === 'burning') say('fire', t('sayFire'));
    if (now.fire !== chaosSeen.fire && now.fire === 'out') say('fire-out', t('sayFireOut'));
    if (now.ban !== chaosSeen.ban && now.ban === 'active') say('ban', t('sayBan', { script: ban.script.replaceAll('_', ' ') }));
    if (now.ban !== chaosSeen.ban && now.ban === 'done') say('ban-over', t('sayBanOver'));
    if (now.lock !== chaosSeen.lock && now.lock === 'locked') say('lock', t('sayLock', { c: lock.char }));
    if (now.retype !== chaosSeen.retype) say('retype', { show: t('sayRemember'), ask: t('sayTypeMemory'), done: t('sayRetypeDone') }[now.retype] ?? '');
    if (now.paused !== chaosSeen.paused) say('pause', t(now.paused ? 'sayPaused' : 'sayResumed'));
  }
  chaosSeen = now;
}

// One clock for every chaos timer. Time while the tab is hidden does not count.
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(now - lastTick, 1000);
  lastTick = now;
  if (document.hidden || !C.running(chaos) || chaos.paused) return;
  chaos = C.tick(chaos, dt, input.value.normalize('NFC'));
  render();
}, 250);

$('#chaos-pause').addEventListener('click', () => { chaos = { ...chaos, paused: !chaos.paused }; render(); });
$('#fire-select').addEventListener('click', () => {
  const [a, b] = chaos.fire.ranges[0] ?? [0, 0];
  input.focus();
  input.setSelectionRange(a, b);
});
$('#fire-restore').addEventListener('click', () => {
  const out = C.restore(chaos, input.value);
  chaos = out.ctx;
  input.value = out.text;
  lastValue = out.text;
  guard.accept();
  input.dispatchEvent(new Event('input'));
  say('restored', t('sayRestored', { n: out.restored }));
});
$('#audio-show').addEventListener('click', () => { audioShown = !audioShown; render(); });
$('#audio-play').addEventListener('click', () => {
  const note = $('#audio-note');
  const word = rulesFor(keyToDate(day)).find((r) => r.id === 'audio').word;
  if (!('speechSynthesis' in window)) { note.textContent = t('audioNoSpeech'); return; }
  const say1 = new SpeechSynthesisUtterance(word.f);
  say1.lang = word.locale;
  // Prefer an on-device voice: online voices send the word to the browser maker (see privacy.html).
  const base = word.locale.toLowerCase().split(/[-_]/)[0];
  const local = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === base);
  if (local.length) say1.voice = local.find((v) => v.lang.toLowerCase() === word.locale.toLowerCase()) ?? local[0];
  speechSynthesis.cancel();
  speechSynthesis.speak(say1);
  // No recorded clip is shipped: the device voice speaks it, and may lack this language.
  note.textContent = t('audioNote', { lang: word.language });
});
$('#retype-go').addEventListener('click', () => {
  const r = C.submitRetype(chaos, retypeInput.value);
  chaos = r.ctx;
  $('#retype-msg').textContent = r.ok ? '' : t('retypeWrong');
  render();
});
retypeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#retype-go').click(); });
$('#retype-again').addEventListener('click', () => { chaos = C.reshow(chaos); $('#retype-msg').textContent = ''; render(); });

// ---- Win: share card ---------------------------------------------------------------------
const winBox = $('#win-box');
let cardFor = ''; // what the current card was drawn for
async function showWin(won, total, text) {
  winBox.hidden = !won;
  if (!won) { cardFor = ''; return; }
  const sig = `${getLang()}|${day}|${total}|${length(text)}|${winId}`;
  if (sig === cardFor) return;
  cardFor = sig;
  cardBlob = await drawCard({ day, total, len: length(text), id: winId });
  if (cardFor !== sig || !cardBlob) return;
  const img = Object.assign(document.createElement('img'), {
    src: URL.createObjectURL(cardBlob), alt: t('shareAlt', { d: day, total, len: length(text) }), width: 600, height: 315,
  });
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  $('#card-slot').replaceChildren(img);
  $('#card-share').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([cardBlob], 'babel.png', { type: 'image/png' })] }));
}
$('#card-save').addEventListener('click', () => {
  if (!cardBlob) return;
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(cardBlob), download: `babel-${day}.png` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#card-share').addEventListener('click', async () => {
  if (!cardBlob) return;
  const total = rulesFor(keyToDate(day)).length;
  try {
    await navigator.share({ text: shareText({ day, total, len: length(input.value.normalize('NFC')) }), files: [new File([cardBlob], 'babel.png', { type: 'image/png' })] });
  } catch { /* the player closed the share sheet */ }
});

// ---- Stats (this browser only) -----------------------------------------------------------
function drawStats() {
  const { current, best } = S.streaks(stats, openPuzzles()[0]);
  const rows = stats.wins ? [
    ['statWins', stats.wins], ['statStreak', current], ['statBestStreak', best],
    ['statShortest', stats.shortest], ['statLongest', stats.longest],
    ['statBestRule', stats.bestRule], ['statDays', stats.playDays.length],
  ] : [['statBestRule', stats.bestRule], ['statDays', stats.playDays.length]];
  // One tile per figure: <div> groups are allowed inside <dl>.
  const nodes = rows.map(([k, v]) => {
    const tile = Object.assign(document.createElement('div'), { className: 'stat' });
    tile.append(Object.assign(document.createElement('dt'), { textContent: t(k) }), Object.assign(document.createElement('dd'), { textContent: String(v) }));
    return tile;
  });
  if (!stats.wins) {
    const none = Object.assign(document.createElement('div'), { className: 'stat none' });
    none.append(Object.assign(document.createElement('dt'), { textContent: t('statWins') }), Object.assign(document.createElement('dd'), { textContent: t('statsNone') }));
    nodes.push(none);
  }
  $('#stats-list').replaceChildren(...nodes);
}
$('#stats-reset').addEventListener('click', () => { S.wipe(); stats = S.empty(); drawStats(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) drawStats(); });

// ---- Language ----------------------------------------------------------------------------
function relabel() {
  applyStatic();
  picker.relabel();
  $('#rules-english').hidden = getLang() === 'en';
  keysToggle.textContent = t(drawer.hidden ? 'keysClosed' : 'keysOpen');
  showDay();
  drawn = null; // redraw the rule list in the new language
  if (lastResult) status.textContent = explain(lastResult);
  render();
  drawStats();
}
mountSwitch($('#lang'), relabel);

applyStatic();
$('#rules-english').hidden = getLang() === 'en';
showDay();
render();
drawStats();
if (claimed && document.body.classList.contains('won')) status.textContent = t('wonRegistered');
