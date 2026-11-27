// No pasting. This stops casual copy-paste only: anyone with dev tools or a
// script can get around it. See docs/BACKEND.md.

/** Most characters one input event or IME commit may add. */
export const MAX_INSERT = 12;

const BLOCKED = new Set(['insertFromPaste', 'insertFromPasteAsQuotation', 'insertFromDrop',
  'insertFromYank', 'insertReplacementText']);

/** Length of the newly inserted run between two values, in code points. */
export function insertedLength(before, after) {
  const a = [...before];
  const b = [...after];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  return b.length - start - end;
}

/** Attach BEFORE other input listeners. Call accept() after programmatic edits. */
export function guardInput(el, onBlock) {
  let last = el.value;
  let composing = false;
  const block = (e) => { e.preventDefault(); onBlock(); };
  const check = () => {
    if (insertedLength(last, el.value) > MAX_INSERT) { el.value = last; onBlock(); }
    last = el.value;
  };
  el.addEventListener('paste', block);
  el.addEventListener('drop', block);
  el.addEventListener('beforeinput', (e) => { if (BLOCKED.has(e.inputType)) block(e); });
  el.addEventListener('compositionstart', () => { composing = true; });
  el.addEventListener('compositionend', () => {
    composing = false;
    const raw = el.value;
    check();
    if (el.value !== raw) el.dispatchEvent(new Event('input'));
  });
  el.addEventListener('input', (e) => {
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') last = el.value;
    else if (!composing && !e.isComposing) check();
  });
  return { accept() { last = el.value; } };
}
