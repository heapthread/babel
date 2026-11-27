// Copies the shared game logic into the Edge Function folder.
import { copyFileSync } from 'node:fs';

export const SHARED = ['rules.js', 'engine.js', 'similarity.js', 'date.js', 'claim.js',
  'scripts.js', 'words.js', 'random.js', 'abuse.js'];
for (const f of SHARED) {
  copyFileSync(new URL(`../src/${f}`, import.meta.url), new URL(`../supabase/functions/_shared/${f}`, import.meta.url));
}
