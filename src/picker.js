// Character picker: required because pasting is blocked.
import { baseChars, GROUPS } from './keys.js';
import { WORDS } from './words.js';
import { ruleKeys } from './rulekeys.js';
import { t, keyTitle } from './i18n.js';

export { GROUPS };

// Chinese has too many characters for a block grid: show those the word list uses.
const hanFromWords = WORDS.zh.words.flatMap((entry) => [...entry.f.join('')]);

export const charsFor = (group) => (group === 'Han'
  ? [...new Set([...baseChars(group), ...hanFromWords])]
  : baseChars(group));

const hex = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const normalizeName = (s) => s.trim().toLowerCase().replace(/[\s_-]+/g, '');

/** Assigned, printable characters starting at a code point (for the "jump to" search). */
export function charsFrom(cp, count = 256) {
  const out = [];
  for (let n = cp; n < Math.min(cp + count, 0x110000); n++) {
    const c = String.fromCodePoint(n);
    if (/^[\p{L}\p{M}\p{N}\p{P}\p{S}]$/u.test(c)) out.push(c);
  }
  return out;
}

/** What the search box asks for: a code point, a writing system, or nothing. */
export function parseSearch(query) {
  const q = query.trim();
  const m = /^(?:u\+|0x)?([0-9a-f]{2,6})$/i.exec(q);
  if (m && parseInt(m[1], 16) < 0x110000 && !GROUPS.some((g) => normalizeName(g) === normalizeName(q))) {
    return { cp: parseInt(m[1], 16) };
  }
  const name = normalizeName(q);
  if (!name) return null;
  const group = GROUPS.find((g) => normalizeName(g) === name) ?? GROUPS.find((g) => normalizeName(g).startsWith(name));
  return group ? { group } : null;
}

/**
 * root: container. insert(c) adds one character; erase() deletes before the caret.
 * Returns { showRule(rule, n) } so a rule can open the keys it needs.
 */
export function mountPicker(root, { insert, erase }) {
  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };

  const select = document.createElement('select');
  select.setAttribute('aria-label', t('pickScript'));
  for (const g of GROUPS) select.add(new Option(g.replaceAll('_', ' '), g));

  const search = el('input', { type: 'search', placeholder: t('pickSearch'), autocomplete: 'off', spellcheck: false });
  search.setAttribute('aria-label', t('pickSearchLabel'));
  search.setAttribute('list', 'picker-scripts');
  const names = el('datalist', { id: 'picker-scripts' });
  for (const g of GROUPS) names.append(new Option(g.replaceAll('_', ' ')));

  const back = el('button', { type: 'button', className: 'erase', textContent: '⌫' });
  back.setAttribute('aria-label', t('pickBack'));

  const ruleTitle = el('strong');
  const ruleClose = el('button', { type: 'button', textContent: t('pickAll') });
  const ruleBar = el('div', { className: 'rule-keys', hidden: true }, ruleTitle, ruleClose);
  const hint = el('p', { className: 'hint', hidden: true });
  const grid = el('div', { className: 'keys' });
  grid.setAttribute('role', 'group');

  const bar = el('div', { className: 'picker-bar' }, select, search, back);

  // Keep the caret in the editor: do not let a key press take focus.
  const keep = (e) => e.preventDefault();
  const draw = (chars, label) => {
    grid.setAttribute('aria-label', label);
    grid.replaceChildren(...chars.map((c) => {
      const b = el('button', { type: 'button', textContent: /\p{M}/u.test(c) ? `◌${c}` : c, title: hex(c) });
      b.addEventListener('mousedown', keep);
      b.addEventListener('click', () => insert(c));
      return b;
    }));
    grid.scrollTop = 0;
  };
  const drawGroup = () => {
    hint.hidden = false;
    const chars = charsFor(select.value);
    hint.textContent = t('pickKeys', { n: chars.length });
    draw(chars, t('pickGroup', { name: select.value.replaceAll('_', ' ') }));
  };
  const clearRule = () => { ruleBar.hidden = true; drawGroup(); };

  select.addEventListener('change', () => { ruleBar.hidden = true; search.value = ''; drawGroup(); });
  ruleClose.addEventListener('click', clearRule);
  back.addEventListener('mousedown', keep);
  back.addEventListener('click', erase);
  search.addEventListener('input', () => {
    const found = parseSearch(search.value);
    if (!found) { if (!search.value.trim()) drawGroup(); return; }
    ruleBar.hidden = true;
    if (found.group) { select.value = found.group; drawGroup(); return; }
    const chars = charsFrom(found.cp);
    hint.hidden = false;
    const cp = found.cp.toString(16).toUpperCase();
    hint.textContent = t('pickFrom', { n: chars.length, cp });
    draw(chars, t('pickFromLabel', { cp }));
  });

  root.replaceChildren(bar, names, ruleBar, hint, grid);
  drawGroup();

  return {
    /** Rebuild the labels after a language switch. */
    relabel() {
      select.setAttribute('aria-label', t('pickScript'));
      search.placeholder = t('pickSearch');
      search.setAttribute('aria-label', t('pickSearchLabel'));
      back.setAttribute('aria-label', t('pickBack'));
      ruleClose.textContent = t('pickAll');
      if (ruleBar.hidden) drawGroup();
    },
    /** Show the keys a rule needs. Returns false when the rule needs none. */
    showRule(rule, n) {
      const keys = ruleKeys(rule);
      if (!keys) return false;
      search.value = '';
      if (keys.group) { select.value = keys.group; clearRule(); return true; }
      ruleTitle.textContent = t('pickRule', { n, title: keyTitle(keys.title) });
      ruleBar.hidden = false;
      hint.hidden = true;
      draw(keys.chars, t('pickRuleLabel', { n }));
      return true;
    },
  };
}
