import { createClient } from '@supabase/supabase-js';

const supabaseUrl     = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isMisconfigured = !supabaseUrl || !supabaseAnonKey;

if (isMisconfigured) {
  console.warn(
    '[Supabase] Fehlende Env-Variablen (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).\n' +
    'App läuft im Offline-Modus. Cloud-Save deaktiviert.'
  );
}

function createMockQuery() {
  const emptyResult = Promise.resolve({ data: null, error: null });
  const query = {
    select: () => query,
    insert: () => query,
    update: () => query,
    upsert: () => query,
    delete: () => query,
    eq: () => query,
    neq: () => query,
    in: () => query,
    order: () => query,
    limit: () => query,
    single: () => emptyResult,
    maybeSingle: () => emptyResult,
    then: (resolve, reject) => emptyResult.then(resolve, reject),
  };
  return query;
}

function createMockChannel() {
  const channel = {
    on: () => channel,
    subscribe: callback => {
      queueMicrotask(() => callback?.('SUBSCRIBED'));
      return channel;
    },
    track: () => Promise.resolve({ status: 'ok' }),
    presenceState: () => ({}),
    unsubscribe: () => Promise.resolve({ status: 'ok' }),
  };
  return channel;
}

// Wenn Env-Variablen fehlen: vollständiger No-op-Client für den Offline-Modus.
const mockClient = {
  auth: {
    getSession:          () => Promise.resolve({ data: { session: null }, error: null }),
    onAuthStateChange:   () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signInWithPassword:  () => Promise.resolve({ error: { message: 'Supabase nicht konfiguriert.' } }),
    signUp:              () => Promise.resolve({ error: { message: 'Supabase nicht konfiguriert.' } }),
    signOut:             () => Promise.resolve({}),
    getUser:             () => Promise.resolve({ data: { user: null } }),
  },
  from: () => createMockQuery(),
  channel: () => createMockChannel(),
  removeChannel: () => Promise.resolve({ status: 'ok' }),
};

export const supabase = isMisconfigured
  ? mockClient
  : createClient(supabaseUrl, supabaseAnonKey);
