// Share card: a PNG drawn in the browser. It never contains the player's text (no spoilers, and the
// text may be long or hold scripts the card font cannot draw). Colours and faces follow styles.css.
import { t } from './i18n.js';

export const shareText = ({ day, total, len }) => t('shareLine', { d: day, total, len });

const W = 1200;
const H = 630;
const PAPER = '#f3ecdd';
const INK = '#1c1a16';
const OK = '#1b6640';
const HI = '#ffcf3f';
const DISPLAY = '"Babel Display", Georgia, "Times New Roman", serif';
const UI = '"Babel Noto", system-ui, sans-serif';

/** The stepped tower from favicon.svg, scaled: s = pixels per unit (the icon is 32 units). */
function tower(g, x, y, s) {
  g.fillStyle = INK;
  for (const [rx, ry, rw] of [[4, 23, 24], [7, 17, 18], [10, 11, 12]]) g.fillRect(x + rx * s, y + ry * s, rw * s, 5 * s);
  g.fillStyle = HI;
  g.fillRect(x + 13 * s, y + 5 * s, 6 * s, 5 * s);
  g.strokeStyle = INK;
  g.lineWidth = s;
  g.strokeRect(x + 13 * s, y + 5 * s, 6 * s, 5 * s);
}

/** Draws the card on a canvas and resolves with a PNG Blob. */
export async function drawCard({ day, total, len, id }, doc = document) {
  // The card uses the page's own display face; wait for it so the canvas does not fall back.
  try { await doc.fonts?.load(`900 100px ${DISPLAY}`); } catch { /* draw with the fallback */ }
  const c = doc.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  // Hard offset shadow and frame, as on the page.
  g.fillStyle = INK;
  g.fillRect(48, 48, W - 84, H - 84);
  g.fillStyle = PAPER;
  g.fillRect(36, 36, W - 84, H - 84);
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.strokeRect(36, 36, W - 84, H - 84);

  tower(g, 86, 70, 4.2);
  g.fillStyle = INK;
  g.textBaseline = 'alphabetic';
  g.font = `900 132px ${DISPLAY}`;
  g.fillText('Babel', 236, 190);
  g.font = `700 30px ${UI}`;
  g.fillText(t('puzzleOf', { d: day }).toUpperCase(), 92, 262);
  g.fillRect(92, 286, W - 220, 3);

  // Score panel
  g.fillStyle = INK;
  g.fillRect(92, 330, 640, 170);
  g.fillStyle = HI;
  g.font = `900 120px ${DISPLAY}`;
  g.fillText(String(total), 124, 460);
  const w = g.measureText(String(total)).width;
  g.fillStyle = PAPER;
  g.font = `900 64px ${DISPLAY}`;
  g.fillText(`/ ${total}`, 140 + w, 460);
  g.fillStyle = OK;
  g.font = `700 36px ${UI}`;
  g.fillText(`✓ ${t('cardLength', { len })}`, 772, 430);
  if (id) { g.fillStyle = INK; g.font = `700 32px ${UI}`; g.fillText(`#${id}`, 772, 480); }
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
