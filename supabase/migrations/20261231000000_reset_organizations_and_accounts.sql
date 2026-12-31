-- DESTRUCTIVE RESET: deletes every existing organization, account, membership,
-- stored portal record and pending email-verification / password-reset token.
-- Run once in the Supabase SQL Editor (not on a production database you need to
-- keep). After this runs, every verified signup creates its own organization as
-- admin. Obsolete browser-side account/organization records are cleared when
-- the app loads.
--
-- Prerequisite: run 20261103000000_multi_organization_server.sql first.

begin;

delete from public.organization_data;
delete from public.memberships;
delete from public.organizations;
delete from public.profiles;
delete from auth.users;

-- Remove leftover PKCE flow states and one-time verification/reset tokens.
do $$
begin
  if to_regclass('auth.flow_state') is not null then
    execute 'delete from auth.flow_state';
  end if;
  if to_regclass('auth.one_time_tokens') is not null then
    execute 'delete from auth.one_time_tokens';
  end if;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions';
  end if;
  if to_regclass('auth.refresh_tokens') is not null then
    execute 'delete from auth.refresh_tokens';
  end if;
  if to_regclass('auth.identities') is not null then
    execute 'delete from auth.identities';
  end if;
end $$;

do $$
begin
  raise notice 'All organizations, accounts and verification tokens deleted. Every verified signup now creates its own organization with admin access.';
end $$;

commit;
