import { CompanyInfo } from '../types';
import { AuthActionError, toAuthError } from './authErrors';
import { getAuthRedirectUrl, requireSupabase } from './supabaseClient';
import { AuthCallbackState } from './authUrlState';

export interface Organization {
  id: string;
  name: string;
  company: CompanyInfo;
  createdAt: string;
}

export type OrganizationRole = 'admin' | 'member';

export interface Membership {
  organizationId: string;
  role: OrganizationRole;
}

export interface OrganizationAccount {
  id: string;
  name: string;
  email: string;
  memberships: Membership[];
}

export interface AuthData {
  version: 1;
  organizations: Organization[];
  accounts: OrganizationAccount[];
}

export interface WorkspaceData {
  account: OrganizationAccount;
  organizations: Organization[];
}

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function relationRows(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value == null ? [] : [value];
}

function mapOrganization(value: unknown): Organization {
  if (typeof value !== 'object' || value === null) {
    throw new Error('The server returned an invalid organization record.');
  }
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== 'string' ||
    typeof row.name !== 'string' ||
    typeof row.created_at !== 'string' ||
    typeof row.company !== 'object' ||
    row.company === null
  ) {
    throw new Error('The server returned an invalid organization record.');
  }
  return {
    id: row.id,
    name: row.name,
    company: row.company as CompanyInfo,
    createdAt: row.created_at,
  };
}

function isExpiredSessionError(error: { name?: string; message?: string }): boolean {
  const name = error.name || '';
  const message = (error.message || '').toLowerCase();
  return (
    name === 'AuthSessionMissingError' ||
    message.includes('refresh token') ||
    message.includes('session missing') ||
    message.includes('jwt expired') ||
    message.includes('invalid claim') ||
    message.includes('token is expired')
  );
}

function validateCredentials(name: string, email: string, password: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  if (!name.trim()) throw new AuthActionError('generic', 'Enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AuthActionError('generic', 'Enter a valid email address.');
  }
  if (password.length < 10) {
    throw new AuthActionError('weak_password', 'Use a password with at least 10 characters.');
  }
  return normalizedEmail;
}

/** Repairs a missing profile / missing first-admin membership using a locked server RPC. */
async function bootstrapCurrentAccount(): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('bootstrap_current_account');
  if (error) throw new Error(`Unable to initialize your account: ${error.message}`);
}

export async function registerAccount(
  name: string,
  email: string,
  password: string,
  organizationName = ''
): Promise<{ workspace: WorkspaceData | null; confirmationRequired: boolean }> {
  const normalizedEmail = validateCredentials(name, email, password);
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email: normalizedEmail,
    password,
    options: {
      data: {
        full_name: name.trim(),
        organization_name: organizationName.trim(),
      },
      emailRedirectTo: getAuthRedirectUrl(),
    },
  });
  if (error) throw toAuthError(error);

  // With "Confirm email" enabled, Supabase returns a user with empty identities
  // when the address already exists instead of returning an explicit error.
  if (!data.session && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new AuthActionError(
      'email_already_exists',
      'An account with this email address already exists. Sign in instead, or resend the verification email if you have not confirmed it yet.'
    );
  }

  if (!data.session) {
    return { workspace: null, confirmationRequired: true };
  }

  return { workspace: await loadCurrentWorkspace(), confirmationRequired: false };
}

/** Kept for compatibility with earlier callers. */
export const registerFirstAdmin = registerAccount;

export async function authenticate(email: string, password: string): Promise<WorkspaceData> {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw toAuthError(error);
  const workspace = await loadCurrentWorkspace();
  if (!workspace) throw new AuthActionError('generic', 'Your session could not be established. Sign in again.');
  return workspace;
}

export async function verifyEmailOtp(
  tokenHash: string,
  otpType: NonNullable<AuthCallbackState['otpType']>
): Promise<WorkspaceData | null> {
  const client = requireSupabase();
  const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
  if (error) throw toAuthError(error);
  if (!data.session) return null;
  return loadCurrentWorkspace();
}

export async function resendEmailConfirmation(email: string): Promise<void> {
  const client = requireSupabase();
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AuthActionError('generic', 'Enter the email address you used to sign up.');
  }
  const { error } = await client.auth.resend({
    type: 'signup',
    email: normalizedEmail,
    options: { emailRedirectTo: getAuthRedirectUrl() },
  });
  if (error) throw toAuthError(error);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const client = requireSupabase();
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new AuthActionError('generic', 'Enter your account email address.');
  }
  const { error } = await client.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo: getAuthRedirectUrl(),
  });
  if (error) throw toAuthError(error);
}

export async function updateAccountPassword(password: string): Promise<void> {
  if (password.length < 10) {
    throw new AuthActionError('weak_password', 'Use a password with at least 10 characters.');
  }
  const client = requireSupabase();
  const { error } = await client.auth.updateUser({ password });
  if (error) throw toAuthError(error);
}

export async function loadCurrentWorkspace(): Promise<WorkspaceData | null> {
  const client = requireSupabase();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) {
    if (isExpiredSessionError(sessionError)) {
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
      return null;
    }
    throw toAuthError(sessionError);
  }
  if (!sessionData.session) return null;

  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) {
    if (isExpiredSessionError(userError)) {
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
      return null;
    }
    throw toAuthError(userError);
  }
  const user = userData.user;
  if (!user) return null;

  const fetchAccountRecords = () =>
    Promise.all([
      client.from('profiles').select('full_name,email').eq('id', user.id).maybeSingle(),
      client
        .from('memberships')
        .select('organization_id,role,organizations(id,name,company,created_at)')
        .eq('user_id', user.id),
    ]);

  let [{ data: profile, error: profileError }, { data: memberships, error: membershipError }] =
    await fetchAccountRecords();
  throwIfError(profileError);
  throwIfError(membershipError);

  // Self-heal missing profiles or a first-admin membership that was never assigned
  // (for example, if an account existed before the migration was applied).
  if (!profile || !memberships || memberships.length === 0) {
    await bootstrapCurrentAccount();
    [{ data: profile, error: profileError }, { data: memberships, error: membershipError }] =
      await fetchAccountRecords();
    throwIfError(profileError);
    throwIfError(membershipError);
  }

  const organizations = (memberships || [])
    .flatMap((row) => relationRows(row.organizations))
    .map((row) => mapOrganization(row));
  const account: OrganizationAccount = {
    id: user.id,
    name: profile?.full_name || String(user.user_metadata?.full_name || user.email || 'Account'),
    email: profile?.email || user.email || '',
    memberships: (memberships || []).map((row) => ({
      organizationId: row.organization_id,
      role: row.role as OrganizationRole,
    })),
  };

  return { account, organizations };
}

export async function loadOrganizationAdminData(organizationId: string): Promise<AuthData> {
  const client = requireSupabase();
  const [{ data: organizationRows, error: organizationError }, { data: memberRows, error: memberError }] =
    await Promise.all([
      client
        .from('organizations')
        .select('id,name,company,created_at')
        .eq('id', organizationId),
      client
        .from('memberships')
        .select('user_id,role,profiles(id,full_name,email)')
        .eq('organization_id', organizationId),
    ]);
  throwIfError(organizationError);
  throwIfError(memberError);

  const organizations = (organizationRows || []).map(mapOrganization);
  const accounts = (memberRows || [])
    .map((row) => {
      const profileValue = relationRows(row.profiles)[0];
      if (typeof profileValue !== 'object' || profileValue === null) return null;
      const profile = profileValue as Record<string, unknown>;
      if (typeof profile.id !== 'string') return null;
      return {
        id: profile.id,
        name: typeof profile.full_name === 'string' ? profile.full_name : '',
        email: typeof profile.email === 'string' ? profile.email : '',
        memberships: [{ organizationId, role: row.role as OrganizationRole }],
      };
    })
    .filter((account): account is OrganizationAccount => account !== null);

  return { version: 1, organizations, accounts };
}

export async function addOrganization(
  _accountId: string,
  _sourceOrganizationId: string,
  name: string,
  company: CompanyInfo
): Promise<Organization> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('create_organization', {
    organization_name: name.trim(),
    company_profile: company,
  });
  throwIfError(error);
  if (!data) throw new Error('The server did not return the new organization.');
  return mapOrganization(data);
}

export async function updateOrganizationProfile(
  organizationId: string,
  name: string,
  company: CompanyInfo
): Promise<Organization> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('update_organization_profile', {
    p_organization_id: organizationId,
    p_organization_name: name.trim(),
    p_company_profile: company,
  });
  throwIfError(error);
  if (!data) throw new Error('The server did not return the updated organization.');
  return mapOrganization(data);
}

export async function addOrganizationMember(
  _actorAccountId: string,
  organizationId: string,
  _name: string,
  email: string,
  _password: string
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('add_organization_member', {
    p_organization_id: organizationId,
    p_email: email.trim().toLowerCase(),
  });
  if (error) throw new AuthActionError('generic', error.message);
}

export async function signOut(): Promise<void> {
  const { error } = await requireSupabase().auth.signOut();
  throwIfError(error);
}
