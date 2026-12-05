import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;

// `experimental.passkey` (clés d'acces, src/SecurityPage.js + src/Auth.js) : requiert
// @supabase/supabase-js >= 2.105.0 (voir package.json, installe en 2.120.0). Dans cette version,
// le drapeau est deja DEPRECIE -- les cles d'acces sont activees par defaut cote SDK et il n'a
// plus aucun effet (voir node_modules/@supabase/auth-js/src/lib/types.ts:ExperimentalFeatureFlags)
// -- garde ici explicitement pour suivre la demande et rester compatible si une version plus
// ancienne du SDK est un jour utilisee, ou si Supabase le retire completement (le flag est
// documente comme etant retire a la prochaine version majeure, sans impact attendu ici).
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { experimental: { passkey: true } },
});