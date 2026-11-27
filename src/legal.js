// Privacy and legal-notice pages: both languages are in the HTML; show the one the player chose.
import { getLang, applyStatic, mountSwitch } from './i18n.js';

function show() {
  applyStatic();
  for (const el of document.querySelectorAll('[data-lang]')) el.hidden = el.dataset.lang !== getLang();
}
mountSwitch(document.querySelector('#lang'), show);
show();
