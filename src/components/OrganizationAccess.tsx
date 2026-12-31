import { FormEvent, useEffect, useState } from 'react';
import { Building2, Eye, EyeOff, KeyRound, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  AuthData,
  OrganizationAccount,
  Organization,
  WorkspaceData,
  addOrganization,
  addOrganizationMember,
  authenticate,
  registerAccount,
  resendEmailConfirmation,
  requestPasswordReset,
  updateAccountPassword,
  updateOrganizationProfile,
} from '../services/organizationAuth';
import { AuthIssue, toAuthError } from '../services/authErrors';
import { DEFAULT_COMPANY } from '../data/constants';
import { CompanyInfo } from '../types';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { InstallAppButton } from './InstallAppButton';

const fieldClass = 'min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-base text-white outline-none focus:border-amber-400';
const buttonClass = 'min-h-11 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50';
const secondaryButtonClass = 'min-h-11 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-amber-300 hover:bg-slate-700 disabled:opacity-50';

type AccessMode = 'signup' | 'signin' | 'resend' | 'reset' | 'update_password';

interface AccessProps {
  onAuthenticated: (workspace: WorkspaceData) => void;
  initialError?: string;
  initialNotice?: string;
  initialIssue?: AuthIssue | null;
  initialEmail?: string;
  authenticatedWithoutOrganization?: boolean;
  accountEmail?: string;
  onLogout?: () => void;
  onRefreshAccess?: () => Promise<void>;
  recoveryMode?: boolean;
  onRecoveryComplete?: () => void;
}

export function OrganizationAccess({
  onAuthenticated,
  initialError = '',
  initialNotice = '',
  initialIssue = null,
  initialEmail = '',
  authenticatedWithoutOrganization = false,
  accountEmail = '',
  onLogout,
  onRefreshAccess,
  recoveryMode = false,
  onRecoveryComplete,
}: AccessProps) {
  const [mode, setMode] = useState<AccessMode>(recoveryMode ? 'update_password' : 'signup');
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState(initialError);
  const [issue, setIssue] = useState<AuthIssue | null>(initialIssue);
  const [notice, setNotice] = useState(initialNotice);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  useEffect(() => {
    if (initialNotice) setNotice(initialNotice);
    if (initialIssue) setIssue(initialIssue);
    if (initialEmail) setEmail(initialEmail);
  }, [initialNotice, initialIssue, initialEmail]);

  useEffect(() => {
    if (recoveryMode) {
      setMode('update_password');
      setError('');
      setNotice('Choose a new password for your account, then sign in with it.');
    }
  }, [recoveryMode]);

  const clearMessages = () => {
    setError('');
    setNotice('');
    setIssue(null);
  };

  const switchMode = (next: AccessMode) => {
    setMode(next);
    setPassword('');
    setNewPassword('');
    setConfirmPassword('');
    clearMessages();
  };

  const handleFailure = (reason: unknown) => {
    const authError = toAuthError(reason);
    setError(authError.message);
    setIssue(authError.issue);
    if (authError.issue === 'email_already_confirmed' || authError.issue === 'invalid_credentials') {
      setMode('signin');
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    clearMessages();
    setBusy(true);
    try {
      if (mode === 'signup') {
        const result = await registerAccount(name, email, password, organizationName);
        if (result.workspace) {
          onAuthenticated(result.workspace);
        } else {
          setNotice(`Check your inbox (and spam folder) for a confirmation link sent to ${email.trim().toLowerCase()}. After confirming, sign in below.`);
          setMode('signin');
          setPassword('');
        }
      } else if (mode === 'signin') {
        const workspace = await authenticate(email, password);
        onAuthenticated(workspace);
      } else if (mode === 'resend') {
        await resendEmailConfirmation(email);
        setNotice(`A fresh confirmation link was sent to ${email.trim().toLowerCase()}. Open it to verify your account, then sign in.`);
        setMode('signin');
        setPassword('');
      } else if (mode === 'reset') {
        await requestPasswordReset(email);
        setNotice(`Password reset instructions were sent to ${email.trim().toLowerCase()}. Follow the link in the email to choose a new password.`);
        setMode('signin');
      } else if (mode === 'update_password') {
        if (newPassword !== confirmPassword) {
          throw new Error('The two passwords do not match.');
        }
        await updateAccountPassword(newPassword);
        setNewPassword('');
        setConfirmPassword('');
        onRecoveryComplete?.();
        setNotice('Your password has been updated.');
        setMode('signin');
      }
    } catch (reason) {
      handleFailure(reason);
    } finally {
      setBusy(false);
    }
  };

  if (authenticatedWithoutOrganization) {
    return (
      <main className="flex min-h-screen min-h-[100dvh] items-center justify-center bg-slate-950 px-4 text-slate-100">
        <section className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center shadow-2xl">
          <Building2 className="mx-auto h-9 w-9 text-amber-300" />
          <h1 className="text-xl font-extrabold text-white">Create your organization</h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Your account is registered, but it is not a member of an organization yet. Create your own organization below, or ask an organization administrator to add{' '}
            <strong className="text-white">{accountEmail || 'your email address'}</strong>.
          </p>
          {initialError && <p role="alert" className="text-sm text-rose-200">{initialError}</p>}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <InstallAppButton />
            {onRefreshAccess && (
              <button
                type="button"
                className={buttonClass}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await onRefreshAccess();
                  } catch (reason) {
                    handleFailure(reason);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <span className="inline-flex items-center gap-1.5"><RefreshCw className="h-4 w-4" />Create my organization</span>
              </button>
            )}
            <button type="button" className={secondaryButtonClass} onClick={onLogout}>Sign out</button>
          </div>
        </section>
      </main>
    );
  }

  const showResendAction =
    issue === 'email_not_confirmed' ||
    issue === 'verification_expired' ||
    issue === 'email_already_exists' ||
    mode === 'resend';
  const heading =
    mode === 'signup' ? 'Create account'
      : mode === 'signin' ? 'Sign in'
        : mode === 'resend' ? 'Verify your email'
          : mode === 'reset' ? 'Reset password'
            : 'Set a new password';
  const submitLabel =
    mode === 'signup' ? 'Sign up'
      : mode === 'signin' ? 'Sign in'
        : mode === 'resend' ? 'Send confirmation link'
          : mode === 'reset' ? 'Send reset link'
            : 'Update password';

  return (
    <main className="flex min-h-screen min-h-[100dvh] items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="rounded-xl bg-amber-400/10 p-3 text-amber-300"><Building2 className="h-6 w-6" /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">SAQ Multi-Invoice</p>
              <h1 className="mt-1 text-xl font-extrabold text-white">{heading}</h1>
            </div>
          </div>
          <InstallAppButton compact />
        </div>

        {!isSupabaseConfigured ? (
          <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm leading-relaxed text-rose-100">
            Server authentication is not configured. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to the deployment environment, then apply the Supabase database migration described in the README.
          </div>
        ) : (
          <>
            <form className="space-y-4" onSubmit={submit}>
              {mode === 'signup' && (
                <>
                  <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
                    Your name
                    <input className={fieldClass} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
                  </label>
                  <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
                    Organization name <span className="font-normal text-slate-400">(optional — you can add more later)</span>
                    <input
                      className={fieldClass}
                      autoComplete="organization"
                      placeholder="e.g. Your Company Ltd."
                      value={organizationName}
                      onChange={(event) => setOrganizationName(event.target.value)}
                    />
                  </label>
                </>
              )}
              {mode !== 'update_password' && (
                <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
                  Email
                  <input
                    className={fieldClass}
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </label>
              )}
              {(mode === 'signup' || mode === 'signin') && (
                <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
                  Password
                  <span className="relative block">
                    <input
                      className={`${fieldClass} pr-12`}
                      type={passwordVisible ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      minLength={mode === 'signup' ? 10 : undefined}
                      required
                    />
                    <button
                      type="button"
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-white"
                      onClick={() => setPasswordVisible((visible) => !visible)}
                      aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                      aria-pressed={passwordVisible}
                    >
                      {passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </span>
                  {mode === 'signup' && <span className="block text-[11px] text-slate-400">At least 10 characters.</span>}
                </label>
              )}
              {mode === 'update_password' && (
                <>
                  <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
                    New password (at least 10 characters)
                    <input
                      className={fieldClass}
                      type={passwordVisible ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={10}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      required
                    />
                  </label>
                  <label className="block space-y-1.5 text-xs font-semibold text-slate-300">
                    Confirm new password
                    <input
                      className={fieldClass}
                      type={passwordVisible ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={10}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      required
                    />
                  </label>
                  <button
                    type="button"
                    className="text-xs font-semibold text-amber-300 hover:text-amber-200"
                    onClick={() => setPasswordVisible((visible) => !visible)}
                  >
                    {passwordVisible ? 'Hide passwords' : 'Show passwords'}
                  </button>
                </>
              )}
              {error && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
              {notice && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm leading-relaxed text-emerald-100">{notice}</p>}
              <button className={`${buttonClass} w-full`} disabled={busy}>
                {busy ? 'Please wait…' : submitLabel}
              </button>
            </form>

            {showResendAction && mode !== 'resend' && (
              <button
                type="button"
                className={`${secondaryButtonClass} mt-3 w-full inline-flex items-center justify-center gap-2`}
                onClick={() => switchMode('resend')}
              >
                <MailCheck className="h-4 w-4" />
                Resend verification email
              </button>
            )}

            {mode === 'signin' && (
              <div className="mt-3 flex items-center justify-between gap-2 text-sm">
                <button
                  type="button"
                  className="min-h-11 font-semibold text-amber-300 hover:text-amber-200"
                  onClick={() => switchMode('reset')}
                >
                  <span className="inline-flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" />Forgot password?</span>
                </button>
                <button
                  type="button"
                  className="min-h-11 font-semibold text-amber-300 hover:text-amber-200"
                  onClick={() => switchMode('signup')}
                >
                  Need an account? Sign up
                </button>
              </div>
            )}

            {(mode === 'signup' || mode === 'resend' || mode === 'reset' || mode === 'update_password') && (
              <button
                type="button"
                className="mt-3 min-h-11 w-full text-center text-sm font-semibold text-amber-300 hover:text-amber-200"
                onClick={() => switchMode('signin')}
              >
                Already have an account? Sign in
              </button>
            )}

            {mode === 'signup' && (
              <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
                Every verified account gets its own organization as administrator. Create additional organizations anytime, or add teammates from an organization you administer.
              </p>
            )}
          </>
        )}
      </section>
    </main>
  );
}

interface ManagerProps {
  data: AuthData;
  account: OrganizationAccount;
  organization: Organization;
  onClose: () => void;
  onDataChanged: () => void;
  onSwitch: (organization: Organization) => void;
}

export function OrganizationManager({ data, account, organization, onClose, onDataChanged, onSwitch }: ManagerProps) {
  const [profileName, setProfileName] = useState(organization.name);
  const [profileTagline, setProfileTagline] = useState(organization.company.tagline || '');
  const [profileSlogan, setProfileSlogan] = useState(organization.company.slogan || '');
  const [profilePhone, setProfilePhone] = useState(organization.company.phone || '');
  const [profileEmail, setProfileEmail] = useState(organization.company.email || '');
  const [profileAddress, setProfileAddress] = useState(organization.company.address || '');
  const [orgName, setOrgName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setProfileName(organization.name);
    setProfileTagline(organization.company.tagline || '');
    setProfileSlogan(organization.company.slogan || '');
    setProfilePhone(organization.company.phone || '');
    setProfileEmail(organization.company.email || '');
    setProfileAddress(organization.company.address || '');
  }, [organization.id, organization.name, organization.company]);

  const members = data.accounts.filter((candidate) =>
    candidate.memberships.some((membership) => membership.organizationId === organization.id)
  );

  const submit = async (event: FormEvent, action: 'profile' | 'organization' | 'member') => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (action === 'profile') {
        const company: CompanyInfo = {
          ...organization.company,
          name: profileName.trim(),
          tagline: profileTagline.trim(),
          slogan: profileSlogan.trim(),
          phone: profilePhone.trim(),
          email: profileEmail.trim(),
          address: profileAddress.trim(),
        };
        await updateOrganizationProfile(organization.id, profileName, company);
        onDataChanged();
        setNotice('Organization profile saved. New invoices will use these company details.');
      } else if (action === 'organization') {
        const company: CompanyInfo = {
          ...DEFAULT_COMPANY,
          name: orgName.trim(),
          email: account.email,
        };
        const created = await addOrganization(account.id, organization.id, orgName, company);
        setOrgName('');
        onDataChanged();
        onSwitch(created);
      } else {
        await addOrganizationMember(account.id, organization.id, '', memberEmail, '');
        setMemberEmail('');
        onDataChanged();
        setNotice('Registered account added as an organization member.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to complete this action.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="organization-manager-title">
      <section className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Organization admin</p>
            <h2 id="organization-manager-title" className="mt-1 text-xl font-bold text-white">{organization.name}</h2>
          </div>
          <button className="rounded-lg px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800" onClick={onClose}>Close</button>
        </div>
        <form onSubmit={(event) => submit(event, 'profile')} className="mb-5 space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h3 className="font-bold text-white">Company details on invoices</h3>
          <p className="text-xs text-slate-400">Shown in the header and footer of this organization's invoices and schedules.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input className={fieldClass} placeholder="Organization name" value={profileName} onChange={(event) => setProfileName(event.target.value)} required />
            <input className={fieldClass} placeholder="Company tagline" value={profileTagline} onChange={(event) => setProfileTagline(event.target.value)} />
            <input className={fieldClass} placeholder="Slogan" value={profileSlogan} onChange={(event) => setProfileSlogan(event.target.value)} />
            <input className={fieldClass} placeholder="Phone" value={profilePhone} onChange={(event) => setProfilePhone(event.target.value)} />
            <input className={fieldClass} type="email" placeholder="Email" value={profileEmail} onChange={(event) => setProfileEmail(event.target.value)} />
            <input className={fieldClass} placeholder="Address" value={profileAddress} onChange={(event) => setProfileAddress(event.target.value)} />
          </div>
          <button className={buttonClass} disabled={busy}>Save organization profile</button>
        </form>
        <div className="grid gap-5 md:grid-cols-2">
          <form onSubmit={(event) => submit(event, 'organization')} className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="font-bold text-white">Create another organization</h3>
            <p className="text-xs text-slate-400">You become its admin. Its invoices and portal data start separately. You can customize company details after creating it.</p>
            <input className={fieldClass} placeholder="Organization name" value={orgName} onChange={(event) => setOrgName(event.target.value)} required />
            <button className={buttonClass} disabled={busy}>Create and switch</button>
          </form>
          <form onSubmit={(event) => submit(event, 'member')} className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="font-bold text-white">Add organization member</h3>
            <p className="text-xs text-slate-400">The person must sign up and verify their email first. Enter the same email address used for their account.</p>
            <input className={fieldClass} type="email" placeholder="Registered account email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} required />
            <button className={buttonClass} disabled={busy}>Add member</button>
          </form>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-100">{notice}</p>}
        <div className="mt-5 border-t border-slate-800 pt-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-white"><ShieldCheck className="h-4 w-4 text-amber-300" />Organization accounts</h3>
          <ul className="divide-y divide-slate-800">
            {members.map((member) => {
              const role = member.memberships.find((membership) => membership.organizationId === organization.id)?.role;
              return <li key={member.id} className="flex justify-between gap-3 py-2 text-sm"><span className="text-slate-200">{member.name} <span className="text-slate-400">({member.email})</span></span><span className="text-xs font-semibold uppercase text-amber-300">{role}</span></li>;
            })}
          </ul>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-slate-400">The server verifies administrator permissions for organization and member changes. Keep database policies enabled and never put a Supabase service-role key in the frontend.</p>
      </section>
    </div>
  );
}
