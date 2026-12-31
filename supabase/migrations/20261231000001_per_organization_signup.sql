-- Multi-organization provisioning: every verified account receives its own
-- organization (admin role) using the organization name chosen at signup.
-- No organization is hardcoded, and any authenticated user can create more
-- organizations and manage the ones they administer.

begin;

-- Drop triggers before replacing the functions they reference.
drop trigger if exists on_auth_user_created_server_account on auth.users;
drop trigger if exists on_auth_user_confirmed_server_account on auth.users;

drop function if exists public.assign_first_univision_admin(uuid);

create or replace function public.ensure_personal_organization(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_email text;
  account_name text;
  account_meta jsonb;
  organization_name text;
  created_organization_id uuid;
begin
  perform pg_advisory_xact_lock(814223, 2);

  -- Never create a second personal organization for a user who already belongs
  -- to one (including organizations they were invited to).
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

create trigger on_auth_user_created_server_account
after insert on auth.users
for each row execute function public.handle_new_server_account();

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

-- Backward-compatible wrapper for earlier clients that passed a source org ID.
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

revoke all on function public.ensure_personal_organization(uuid) from public;
revoke all on function public.handle_new_server_account() from public;
revoke all on function public.handle_server_account_confirmation() from public;
revoke all on function public.bootstrap_current_account() from public;
revoke all on function public.create_organization(text, jsonb) from public;
revoke all on function public.create_organization(uuid, text, jsonb) from public;
revoke all on function public.update_organization_profile(uuid, text, jsonb) from public;

grant execute on function public.bootstrap_current_account() to authenticated;
grant execute on function public.create_organization(text, jsonb) to authenticated;
grant execute on function public.create_organization(uuid, text, jsonb) to authenticated;
grant execute on function public.update_organization_profile(uuid, text, jsonb) to authenticated;

commit;
