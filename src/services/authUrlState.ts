import { AuthActionError, AuthIssue } from './authErrors';

export interface AuthCallbackState {
  issue: AuthIssue | null;
  message: string;
  recovery: boolean;
  verified: boolean;
  tokenHash: string | null;
  otpType: 'signup' | 'invite' | 'magiclink' | 'recovery' | 'email_change' | null;
}

const ERROR_PARAMS = ['error', 'error_code', 'error_description'];
const CALLBACK_PARAMS = [
  ...ERROR_PARAMS,
  'type',
  'token_hash',
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
];

function readParameters(): URLSearchParams {
  const combined = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#/, '');
  if (hash) {
    new URLSearchParams(hash).forEach((value, key) => {
      if (!combined.has(key)) combined.set(key, value);
    });
  }
  return combined;
}

function stripParameters(names: string[]): void {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    names.forEach((name) => {
      if (url.searchParams.has(name)) {
        url.searchParams.delete(name);
        changed = true;
      }
      if (url.hash) {
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
        if (hashParams.has(name)) {
          hashParams.delete(name);
          const nextHash = hashParams.toString();
          url.hash = nextHash ? `#${nextHash}` : '';
          changed = true;
        }
      }
    });
    if (changed) window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ignore URL cleanup errors on restricted origins.
  }
}

function normalizeOtpType(type: string): AuthCallbackState['otpType'] {
  if (type === 'signup' || type === 'invite' || type === 'magiclink' || type === 'recovery' || type === 'email_change') {
    return type;
  }
  return null;
}

/**
 * Reads Supabase email-verification / password-recovery callback parameters BEFORE
 * supabase-js consumes them, and removes error parameters so stale verification
 * failures do not break subsequent getSession() calls.
 *
 * `code` (PKCE) and `state` are intentionally left untouched for supabase-js.
 */
export function captureAuthCallbackState(): AuthCallbackState {
  const params = readParameters();
  const errorCode = params.get('error_code') || params.get('error') || '';
  const errorDescription = params.get('error_description') || '';
  const type = params.get('type') || '';
  const tokenHash = params.get('token_hash');
  const otpType = normalizeOtpType(type);
  const state: AuthCallbackState = {
    issue: null,
    message: '',
    recovery: type === 'recovery',
    verified: Boolean(params.get('code')) && (type === 'signup' || type === 'email_change' || type === 'invite' || type === 'magiclink'),
    tokenHash,
    otpType,
  };

  if (errorCode || errorDescription) {
    const description = errorDescription.replace(/\+/g, ' ');
    const mapped = new AuthActionError(
      errorCode === 'otp_expired' || description.toLowerCase().includes('expired') ? 'verification_expired' : 'generic',
      description || 'The confirmation or password reset link could not be processed.'
    );
    state.issue = mapped.issue === 'generic' ? null : mapped.issue;
    state.message = description
      ? `${mapped.message} (${description})`
      : 'The verification link could not be processed. Request a new one below.';
  }

  stripParameters(CALLBACK_PARAMS);
  return state;
}

export const authCallbackState: AuthCallbackState =
  typeof window === 'undefined'
    ? { issue: null, message: '', recovery: false, verified: false, tokenHash: null, otpType: null }
    : captureAuthCallbackState();

export function clearAuthCallbackParams(): void {
  stripParameters(CALLBACK_PARAMS);
}
