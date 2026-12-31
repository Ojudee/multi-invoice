export type AuthIssue =
  | 'email_not_confirmed'
  | 'email_already_exists'
  | 'verification_expired'
  | 'email_already_confirmed'
  | 'rate_limited'
  | 'invalid_credentials'
  | 'weak_password'
  | 'network'
  | 'generic';

export class AuthActionError extends Error {
  readonly issue: AuthIssue;

  constructor(issue: AuthIssue, message: string) {
    super(message);
    this.name = 'AuthActionError';
    this.issue = issue;
  }
}

function describe(reason: unknown): string {
  if (reason instanceof Error) return reason.message || '';
  if (typeof reason === 'string') return reason;
  if (typeof reason === 'object' && reason !== null && 'message' in reason) {
    const message = (reason as { message?: unknown }).message;
    return typeof message === 'string' ? message : '';
  }
  return '';
}

export function toAuthError(reason: unknown): AuthActionError {
  if (reason instanceof AuthActionError) return reason;

  const raw = describe(reason);
  const lower = raw.toLowerCase();
  const code =
    typeof reason === 'object' && reason !== null && 'code' in reason
      ? String((reason as { code?: unknown }).code || '').toLowerCase()
      : '';
  const combined = `${code} ${lower}`;

  if (
    combined.includes('email_not_confirmed') ||
    combined.includes('email not confirmed') ||
    combined.includes('confirm your email')
  ) {
    return new AuthActionError(
      'email_not_confirmed',
      'Your email address has not been verified yet. Check your inbox (and spam folder) for the confirmation link, or request a new one below.'
    );
  }

  if (
    combined.includes('otp_expired') ||
    combined.includes('email link is invalid or has expired') ||
    combined.includes('flow_state_not_found') ||
    combined.includes('invalid token') ||
    combined.includes('expired')
  ) {
    return new AuthActionError(
      'verification_expired',
      'This confirmation or reset link has expired or has already been used. Request a fresh link below.'
    );
  }

  if (
    combined.includes('email_already_exists') ||
    combined.includes('user_already_registered') ||
    combined.includes('user already registered') ||
    combined.includes('already registered')
  ) {
    return new AuthActionError(
      'email_already_exists',
      'An account with this email address already exists. Sign in instead, or resend the verification email if you have not confirmed it yet.'
    );
  }

  if (combined.includes('email already confirmed') || combined.includes('already confirmed')) {
    return new AuthActionError(
      'email_already_confirmed',
      'This email address is already verified. Sign in with your email and password.'
    );
  }

  if (
    combined.includes('over_email_send_rate_limit') ||
    combined.includes('rate limit') ||
    combined.includes('too many requests') ||
    combined.includes('429')
  ) {
    return new AuthActionError(
      'rate_limited',
      'Too many verification emails have been requested. Wait a few minutes and try again.'
    );
  }

  if (
    combined.includes('invalid_login_credentials') ||
    combined.includes('invalid login credentials') ||
    combined.includes('invalid_credentials')
  ) {
    return new AuthActionError(
      'invalid_credentials',
      'Incorrect email or password. Check your details and try again. If you have not confirmed your email yet, verify it first.'
    );
  }

  if (combined.includes('weak_password') || combined.includes('password should be')) {
    return new AuthActionError('weak_password', 'Choose a stronger password with at least 10 characters.');
  }

  if (
    combined.includes('failed to fetch') ||
    combined.includes('networkError') ||
    combined.includes('network error') ||
    combined.includes('err_name_not_resolved')
  ) {
    return new AuthActionError(
      'network',
      'Could not reach the account service. Check your internet connection and try again.'
    );
  }

  return new AuthActionError('generic', raw || 'Unable to complete the account request. Please try again.');
}
