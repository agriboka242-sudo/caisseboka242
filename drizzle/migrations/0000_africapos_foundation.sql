create type public.app_role as enum ('super_admin', 'merchant');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'expired');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Read own roles or super admin" on public.user_roles for select to authenticated
using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'super_admin')));

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Read own profile or super admin" on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'super_admin')));
create policy "Update own profile" on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  country_code text not null default 'CI',
  currency text not null default 'XOF',
  timezone text not null default 'Africa/Abidjan',
  subscription_status public.subscription_status not null default 'trialing',
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shops_owner_id_idx on public.shops (owner_id);
grant select, update on public.shops to authenticated;
grant all on public.shops to service_role;
alter table public.shops enable row level security;
create policy "Read own shop or super admin" on public.shops for select to authenticated
using (owner_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'super_admin')));
create policy "Update own shop" on public.shops for update to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Owners cannot change billing fields themselves
create or replace function public.protect_shop_billing()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and (new.subscription_status is distinct from old.subscription_status
     or new.trial_ends_at is distinct from old.trial_ends_at or new.owner_id is distinct from old.owner_id) then
    raise exception 'Modification non autorisée';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger shops_protect_billing before update on public.shops
for each row execute function public.protect_shop_billing();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.raw_user_meta_data->>'phone');
  insert into public.shops (owner_id, name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'shop_name'), ''), 'Ma boutique'));
  insert into public.user_roles (user_id, role) values (new.id, 'merchant');
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();