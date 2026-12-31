-- DESTRUCTIVE RESET: deletes every existing organization, account, membership,
-- stored portal record and pending email-verification / password-reset token.
-- Run once in the Supabase SQL Editor (not on a production database you need to
-- keep). After this runs, the first verified signup becomes the Univision admin
-- and starts with clean data. Obsolete browser-side account/organization records
-- are cleared automatically when the app loads.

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

-- Reinstall hardened account triggers and the self-healing bootstrap RPC so this
-- reset alone also fixes broken signup / email-confirmation flows.
alter table public.profiles alter column email drop not null;

create or replace function public.assign_first_univision_admin(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  univision_organization_id uuid;
begin
  perform pg_advisory_xact_lock(814223, 1);
  if exists (select 1 from public.memberships) then
    return;
  end if;

  select o.id
    into univision_organization_id
    from public.organizations o
    where o.name = 'Univision Design and Construction Ltd.'
    order by o.created_at, o.id
    limit 1;

  if univision_organization_id is null then
    insert into public.organizations (name, company)
    values (
      'Univision Design and Construction Ltd.',
      '{
        "name": "UNIVISION",
        "tagline": "DESIGN AND CONSTRUCTION LTD.",
        "slogan": "Build Your Vision With Us",
        "phone": "+220 872104724",
        "email": "univision0111@gmail.com",
        "address": "Sukuta-jabang Highway, Sukuta Dalaba",
        "bannerTitle": "ARCHITECTURAL & STRUCTURAL ENGINEERING SERVICES",
        "bannerValues": "PROFESSIONAL | ACCURATE | RELIABLE | FAST TURNAROUND",
        "footerQuote": "Building Today, Designing Tomorrow"
      }'::jsonb
    )
    returning id into univision_organization_id;
  end if;

  insert into public.memberships (organization_id, user_id, role)
  values (univision_organization_id, target_user_id, 'admin')
  on conflict (organization_id, user_id) do nothing;
end;
$$;

create or replace function public.handle_new_server_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    nullif(lower(coalesce(new.email, '')), ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1), 'Account')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;

  if new.email_confirmed_at is not null then
    perform public.assign_first_univision_admin(new.id);
  end if;

  return new;
end;
$$;

create or replace function public.handle_server_account_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set email = nullif(lower(coalesce(new.email, '')), '')
   where id = new.id;

  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    perform public.assign_first_univision_admin(new.id);
  end if;

  return new;
end;
$$;

create or replace function public.bootstrap_current_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  caller_email text;
  caller_name text;
begin
  if caller_id is null then
    raise exception 'Sign in is required.';
  end if;

  select lower(coalesce(email, '')), coalesce(nullif(trim(raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(email, ''), '@', 1), 'Account')
    into caller_email, caller_name
    from auth.users
   where id = caller_id;

  if caller_email is null and caller_name is null then
    raise exception 'Account not found. Sign up again.';
  end if;

  insert into public.profiles (id, email, full_name)
  values (caller_id, nullif(caller_email, ''), caller_name)
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;

  perform public.assign_first_univision_admin(caller_id);
end;
$$;

drop trigger if exists on_auth_user_created_server_account on auth.users;
create trigger on_auth_user_created_server_account
after insert on auth.users
for each row execute function public.handle_new_server_account();

drop trigger if exists on_auth_user_confirmed_server_account on auth.users;
create trigger on_auth_user_confirmed_server_account
after update of email, email_confirmed_at on auth.users
for each row execute function public.handle_server_account_confirmation();

revoke all on function public.assign_first_univision_admin(uuid) from public;
revoke all on function public.handle_new_server_account() from public;
revoke all on function public.handle_server_account_confirmation() from public;
revoke all on function public.bootstrap_current_account() from public;
grant execute on function public.bootstrap_current_account() to authenticated;

do $$
begin
  raise notice 'All organizations, accounts and verification tokens deleted. The first verified signup will become the Univision admin.';
end $$;

commit;
