import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const FALLBACK_URL = "https://uzvvodeanyhezajbykaz.supabase.co";
const FALLBACK_KEY = "sb_publishable_qEg_ezVA3mlKuwY4wJOrOQ__0hZbpK4";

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

let supabaseUrl = rawUrl || FALLBACK_URL;
let supabaseKey = rawKey || FALLBACK_KEY;

let configured = false;
let client: SupabaseClient | null = null;

try {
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
} catch (error) {
  console.warn('Invalid Supabase configuration or URL format, using fallback:', error);
  try {
    supabaseUrl = FALLBACK_URL;
    supabaseKey = FALLBACK_KEY;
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
  } catch (fallbackError) {
    console.warn('Fallback Supabase client initialization failed:', fallbackError);
    client = null;
    configured = false;
  }
}

export const isSupabaseConfigured: boolean = configured;
export const supabase: SupabaseClient | null = client;


