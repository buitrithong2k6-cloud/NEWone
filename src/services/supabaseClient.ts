import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/^['"]+|['"]+$/g, '');
let rawKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim().replace(/^['"]+|['"]+$/g, '');

if (
  (rawUrl.startsWith('sb_') || rawUrl.startsWith('eyJ') || !rawUrl.startsWith('http')) &&
  (rawKey.startsWith('http') || rawKey.startsWith('https'))
) {
  const temp = rawUrl;
  rawUrl = rawKey;
  rawKey = temp;
}

const supabaseUrl = rawUrl;
const supabaseKey = rawKey;

let configured = false;
let client: SupabaseClient | null = null;

try {
  if (supabaseUrl && supabaseKey) {
    new URL(supabaseUrl);
    client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    configured = true;
  }
} catch (error) {
  console.warn('Invalid Supabase configuration or URL format:', error);
  client = null;
  configured = false;
}

export const isSupabaseConfigured: boolean = configured;
export const supabase: SupabaseClient | null = client;

