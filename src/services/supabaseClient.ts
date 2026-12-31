import { createClient } from '@supabase/supabase-js';
import { authCallbackState } from './authUrlState';

// Must be imported/evaluated before createClient initializes auth so stale
// ?error=otp_expired callback parameters cannot break getSession().
void authCallbackState;

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error('Server authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

/** The URL that Supabase email verification and password reset links return to. */
export function getAuthRedirectUrl(): string {
  const configured = import.meta.env?.VITE_AUTH_REDIRECT_URL?.trim();
  if (configured) return configured;
  return window.location.href.split(/[?#]/)[0];
}
