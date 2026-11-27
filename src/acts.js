// Display names for the acts (English and German in src/i18n.js). Presentation only: rules.js stays
// the source of truth for which rule belongs to which act.
import { ACT_NAMES, getLang } from './i18n.js';

export const ACTS = ACT_NAMES.en;
export const actName = (act, lang = getLang()) => ACT_NAMES[lang]?.[act] ?? ACTS[act] ?? '';
