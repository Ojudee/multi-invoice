create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique,
  full_name text not null default '',
  created_at timestamptz not null default now()
);

-- Email may be absent (e.g. phone-only accounts); NULL is allowed and unique.
alter table public.profiles alter column email drop not null;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index if not exists memberships_user_id_idx on public.memberships (user_id);

create table if not exists public.organization_data (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  storage_key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (organization_id, storage_key)
);

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.organization_data enable row level security;

create or replace function public.is_organization_member(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = target_organization_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_organization_admin(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = target_organization_id
      and m.user_id = (select auth.uid())
      and m.role = 'admin'
  );
$$;

drop policy if exists "Profiles are visible to self and organization admins" on public.profiles;
create policy "Profiles are visible to self and organization admins"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1
    from public.memberships own_membership
    join public.memberships peer_membership
      on peer_membership.organization_id = own_membership.organization_id
    where own_membership.user_id = (select auth.uid())
      and peer_membership.user_id = profiles.id
      and public.is_organization_admin(own_membership.organization_id)
  )
);

drop policy if exists "Profiles can be updated by self" on public.profiles;
create policy "Profiles can be updated by self"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "Organizations are visible to members" on public.organizations;
create policy "Organizations are visible to members"
on public.organizations for select to authenticated
using (public.is_organization_member(id));

drop policy if exists "Memberships are visible to organization members" on public.memberships;
create policy "Memberships are visible to organization members"
on public.memberships for select to authenticated
using (public.is_organization_member(organization_id));

drop policy if exists "Organization data is visible to members" on public.organization_data;
create policy "Organization data is visible to members"
on public.organization_data for select to authenticated
using (public.is_organization_member(organization_id));

drop policy if exists "Organization data can be written by members" on public.organization_data;
create policy "Organization data can be written by members"
on public.organization_data for insert to authenticated
with check (public.is_organization_member(organization_id));

drop policy if exists "Organization data can be updated by members" on public.organization_data;
create policy "Organization data can be updated by members"
on public.organization_data for update to authenticated
using (public.is_organization_member(organization_id))
with check (public.is_organization_member(organization_id));

drop policy if exists "Organization data can be deleted by members" on public.organization_data;
create policy "Organization data can be deleted by members"
on public.organization_data for delete to authenticated
using (public.is_organization_member(organization_id));

-- Every verified account gets its own organization with the admin role.
create or replace function public.ensure_personal_organization(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_email text;
  account_meta jsonb;
  account_name text;
  organization_name text;
  created_organization_id uuid;
begin
  perform pg_advisory_xact_lock(814223, 2);

  if exists (select 1 from public.memberships where user_id = target_user_id) then
    return;
  end if;

  select lower(coalesce(email, '')), coalesce(raw_user_meta_data, '{}'::jsonb)
    into account_email, account_meta
    from auth.users
   where id = target_user_id;

  if not found then
    return;
  end if;

  account_name := coalesce(
    nullif(trim(account_meta ->> 'full_name'), ''),
    nullif(split_part(account_email, '@', 1), ''),
    'Account'
  );
  organization_name := coalesce(
    nullif(trim(account_meta ->> 'organization_name'), ''),
    account_name || '''s Organization'
  );

  insert into public.organizations (name, company)
  values (
    organization_name,
    jsonb_build_object(
      'name', organization_name,
      'tagline', coalesce(nullif(trim(account_meta ->> 'company_tagline'), ''), ''),
      'slogan', '',
      'phone', '',
      'email', account_email,
      'address', '',
      'bannerTitle', 'INVOICES & SERVICE DELIVERY',
      'bannerValues', '',
      'footerQuote', ''
    )
  )
  returning id into created_organization_id;

  insert into public.memberships (organization_id, user_id, role)
  values (created_organization_id, target_user_id, 'admin')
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
    perform public.ensure_personal_organization(new.id);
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
    perform public.ensure_personal_organization(new.id);
  end if;

  return new;
end;
$$;

-- Self-healing bootstrap for a signed-in user whose profile or organization
-- membership was never created. Never grants access to another user's org.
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

  perform public.ensure_personal_organization(caller_id);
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

create or replace function public.create_organization(
  organization_name text,
  company_profile jsonb
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_organization public.organizations;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in is required.';
  end if;
  if nullif(trim(organization_name), '') is null then
    raise exception 'Enter an organization name.';
  end if;
  if company_profile is null or jsonb_typeof(company_profile) <> 'object' then
    raise exception 'A valid company profile is required.';
  end if;

  insert into public.organizations (name, company)
  values (trim(organization_name), company_profile)
  returning * into created_organization;

  insert into public.memberships (organization_id, user_id, role)
  values (created_organization.id, (select auth.uid()), 'admin');

  return created_organization;
end;
$$;

create or replace function public.create_organization(
  source_organization_id uuid,
  organization_name text,
  company_profile jsonb
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.create_organization(organization_name, company_profile);
end;
$$;

create or replace function public.update_organization_profile(
  p_organization_id uuid,
  p_organization_name text,
  p_company_profile jsonb
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_organization public.organizations;
begin
  if not public.is_organization_admin(p_organization_id) then
    raise exception 'Only an administrator of this organization can update its profile.';
  end if;
  if nullif(trim(p_organization_name), '') is null then
    raise exception 'Enter an organization name.';
  end if;
  if p_company_profile is null or jsonb_typeof(p_company_profile) <> 'object' then
    raise exception 'A valid company profile is required.';
  end if;

  update public.organizations
     set name = trim(p_organization_name),
         company = p_company_profile
   where id = p_organization_id
  returning * into updated_organization;

  return updated_organization;
end;
$$;

create or replace function public.add_organization_member(
  p_organization_id uuid,
  p_email text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_profile public.profiles;
begin
  if not public.is_organization_admin(p_organization_id) then
    raise exception 'Only an administrator of this organization can add members.';
  end if;
  if nullif(trim(coalesce(p_email, '')), '') is null then
    raise exception 'Enter an email address.';
  end if;

  select p.*
    into target_profile
    from public.profiles p
    where p.email = lower(trim(p_email));
  if target_profile.id is null then
    raise exception 'No registered account was found for that email. Ask the person to sign up and verify their email first.';
  end if;

  insert into public.memberships (organization_id, user_id, role)
  values (p_organization_id, target_profile.id, 'member')
  on conflict (organization_id, user_id) do nothing;

  return jsonb_build_object(
    'id', target_profile.id,
    'name', target_profile.full_name,
    'email', target_profile.email,
    'role', 'member'
  );
end;
$$;

revoke all on function public.is_organization_member(uuid) from public;
revoke all on function public.is_organization_admin(uuid) from public;
revoke all on function public.ensure_personal_organization(uuid) from public;
revoke all on function public.handle_new_server_account() from public;
revoke all on function public.handle_server_account_confirmation() from public;
revoke all on function public.bootstrap_current_account() from public;
revoke all on function public.create_organization(text, jsonb) from public;
revoke all on function public.create_organization(uuid, text, jsonb) from public;
revoke all on function public.update_organization_profile(uuid, text, jsonb) from public;
revoke all on function public.add_organization_member(uuid, text) from public;
grant execute on function public.is_organization_member(uuid) to authenticated;
grant execute on function public.is_organization_admin(uuid) to authenticated;
grant execute on function public.bootstrap_current_account() to authenticated;
grant execute on function public.create_organization(text, jsonb) to authenticated;
grant execute on function public.create_organization(uuid, text, jsonb) to authenticated;
grant execute on function public.update_organization_profile(uuid, text, jsonb) to authenticated;
grant execute on function public.add_organization_member(uuid, text) to authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.organizations to authenticated;
grant select on public.memberships to authenticated;
grant select, insert, update, delete on public.organization_data to authenticated;
