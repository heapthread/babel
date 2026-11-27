// Share card: a PNG drawn in the browser. It never contains the player's text (no spoilers, and the
// text may be long or hold scripts the card font cannot draw).
import { t } from './i18n.js';

export const shareText = ({ day, total, len }) => t('shareLine', { d: day, total, len });

const W = 1200;
const H = 630;

/** Draws the card on a canvas and resolves with a PNG Blob. */
export function drawCard({ day, total, len, id }, doc = document) {
  const c = doc.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f1e7';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#1d1b18';
  g.lineWidth = 8;
  g.strokeRect(24, 24, W - 48, H - 48);
  g.fillStyle = '#1d1b18';
  g.textBaseline = 'alphabetic';
  g.font = 'bold 150px Georgia, "Times New Roman", serif';
  g.fillText('Babel', 80, 220);
  g.font = '44px Georgia, "Times New Roman", serif';
  g.fillText(t('puzzleOf', { d: day }), 84, 300);
  g.fillStyle = '#1f7a4d';
  g.font = 'bold 88px Georgia, "Times New Roman", serif';
  g.fillText(`${total} / ${total} ✓`, 80, 440);
  g.fillStyle = '#1d1b18';
  g.font = '40px Georgia, "Times New Roman", serif';
  g.fillText(t('cardLength', { len }), 84, 520);
  if (id) { g.font = '36px Georgia, serif'; g.fillText(`#${id}`, W - 200, H - 70); }
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
