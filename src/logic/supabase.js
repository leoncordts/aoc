import { createClient } from '@supabase/supabase-js';

const supabaseUrl     = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isMisconfigured = !supabaseUrl || !supabaseAnonKey;
export const isOnlineBackend = !isMisconfigured;

if (isMisconfigured) {
  console.warn(
    '[Supabase] Fehlende Env-Variablen (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).\n' +
    'App läuft im Offline-Modus. Cloud-Save deaktiviert.'
  );
}

// ── Offline-Client ────────────────────────────────────────────────────────────
// Wenn die Env-Variablen fehlen (z.B. lokal ohne .env), darf das Spiel trotzdem laufen.
// Jeder Aufruf wie supabase.from('x').select().eq(...).maybeSingle() oder
// supabase.channel('x').on(...).subscribe() ist hier ein No-op und liefert
// beim Awaiten { data: null, error }.
const OFFLINE_RESULT = { data: null, error: { message: 'Offline: Supabase nicht konfiguriert.' } };

function offlineChain() {
  const target = () => {};
  const proxy = new Proxy(target, {
    get(_, prop) {
      if (prop === 'then') return (resolve, reject) => Promise.resolve(OFFLINE_RESULT).then(resolve, reject);
      if (prop === 'catch' || prop === 'finally') return (cb) => Promise.resolve(OFFLINE_RESULT)[prop](cb);
      if (prop === 'presenceState') return () => ({});
      if (typeof prop === 'symbol') return undefined;
      return () => proxy;
    },
    apply: () => proxy,
  });
  return proxy;
}

const offlineClient = {
  auth: {
    getSession:          () => Promise.resolve({ data: { session: null }, error: null }),
    onAuthStateChange:   () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signInWithPassword:  () => Promise.resolve({ error: { message: 'Server nicht erreichbar – spiel als Gast.' } }),
    signUp:              () => Promise.resolve({ error: { message: 'Server nicht erreichbar – spiel als Gast.' } }),
    signOut:             () => Promise.resolve({ error: null }),
    getUser:             () => Promise.resolve({ data: { user: null }, error: null }),
  },
  from:          () => offlineChain(),
  rpc:           () => offlineChain(),
  channel:       () => offlineChain(),
  removeChannel: () => Promise.resolve('ok'),
};

export const supabase = isMisconfigured
  ? offlineClient
  : createClient(supabaseUrl, supabaseAnonKey);
