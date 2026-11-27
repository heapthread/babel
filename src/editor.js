// A growing text box with highlighting. The real <textarea> stays on top, so typing,
// IME composition, selection and right-to-left cursor movement are all native.
// A same-sized layer behind it draws the highlights. Text is only ever set with
// textContent.

/** Sort, clip to [0, length] and merge overlapping or touching [from, to) ranges. */
export function mergeRanges(ranges, length) {
  const sorted = ranges
    .map(([a, b]) => [Math.max(0, a), Math.min(length, b)])
    .filter(([a, b]) => a < b)
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out = [];
  for (const [a, b] of sorted) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

export function mountEditor(textarea) {
  const wrap = document.createElement('div');
  wrap.className = 'editor';
  const mirror = document.createElement('div');
  mirror.className = 'mirror';
  mirror.setAttribute('aria-hidden', 'true');
  mirror.dir = textarea.dir || 'ltr';
  textarea.replaceWith(wrap);
  wrap.append(mirror, textarea);

  const syncScroll = () => { mirror.scrollTop = textarea.scrollTop; };
  textarea.addEventListener('scroll', syncScroll);

  function fit() {
    const cs = getComputedStyle(textarea);
    const border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight + border}px`; // CSS max-height caps it
    syncScroll();
  }

  return {
    /**
     * Redraw. `ranges` are [from, to) offsets into textarea.value. While the value
     * is not yet normalized (IME composition) pass no ranges.
     */
    update(ranges = [], { fire = [], lock = [] } = {}) {
      const text = textarea.value;
      const layers = [['', mergeRanges(ranges, text.length)], ['fire', mergeRanges(fire, text.length)],
        ['lock', mergeRanges(lock, text.length)]];
      const cuts = [...new Set([0, text.length, ...layers.flatMap(([, rs]) => rs.flat())])].sort((x, y) => x - y);
      const parts = [];
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [from, to] = [cuts[i], cuts[i + 1]];
        const names = layers.filter(([, rs]) => rs.some(([x, y]) => from >= x && to <= y)).map(([n]) => n || 'err');
        if (!names.length) { parts.push(text.slice(from, to)); continue; }
        const mark = document.createElement('mark');
        mark.className = names.join(' ');
        mark.textContent = text.slice(from, to);
        parts.push(mark);
      }
      // A trailing newline needs a character after it, or the layer is one line short.
      mirror.replaceChildren(...parts, '​');
      fit();
    },
    fit,
  };
}
