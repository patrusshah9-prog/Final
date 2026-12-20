-- =========================================================
-- BLUE WHALE CASINO (BLUEWHALE FINAL) — MIGRATION 12
-- Site tables + helper RPCs the app relies on
-- (claimable offers, referrals, login details, game links,
--  social links, dashboard totals, push subscriptions,
--  submission game results, login/username RPCs, grants,
--  Realtime publication)
-- Safe to re-run.
-- =========================================================

-- =========================================================
-- 1. claimable_offers
-- =========================================================
create table if not exists public.claimable_offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  button_text text not null default 'Claim Offer',
  enabled boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_claimable_offers_enabled_order
  on public.claimable_offers (enabled, display_order);

alter table public.claimable_offers enable row level security;

drop policy if exists "claimable_offers_select_enabled_or_admin" on public.claimable_offers;
create policy "claimable_offers_select_enabled_or_admin" on public.claimable_offers
  for select using (enabled = true or public.is_admin());

drop policy if exists "claimable_offers_admin_manage" on public.claimable_offers;
create policy "claimable_offers_admin_manage" on public.claimable_offers
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "claimable_offers_subagent_manage" on public.claimable_offers;
create policy "claimable_offers_subagent_manage" on public.claimable_offers
  for all using (public.has_sub_agent_permission('manage_offer_claims'))
  with check (public.has_sub_agent_permission('manage_offer_claims'));

drop trigger if exists trg_claimable_offers_updated_at on public.claimable_offers;
create trigger trg_claimable_offers_updated_at before update on public.claimable_offers
  for each row execute function public.set_updated_at();

-- =========================================================
-- 2. offer_claims
-- =========================================================
create table if not exists public.offer_claims (
  id uuid primary key default gen_random_uuid(),
  claimable_offer_id uuid not null references public.claimable_offers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'completed')),
  approval_message text,
  completion_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (claimable_offer_id, user_id)
);

create index if not exists idx_offer_claims_user on public.offer_claims (user_id, created_at desc);
create index if not exists idx_offer_claims_status on public.offer_claims (status);

alter table public.offer_claims enable row level security;

drop policy if exists "offer_claims_select_own_or_admin" on public.offer_claims;
create policy "offer_claims_select_own_or_admin" on public.offer_claims
  for select using (
    user_id = auth.uid()
    or public.is_admin()
    or public.has_sub_agent_permission('manage_offer_claims')
  );

-- A customer can create a claim only for themselves, always as 'pending'.
drop policy if exists "offer_claims_insert_own" on public.offer_claims;
create policy "offer_claims_insert_own" on public.offer_claims
  for insert with check (
    user_id = auth.uid()
    and status = 'pending'
    and approval_message is null
    and completion_message is null
  );

-- While still pending, a customer may update their claim (pick a platform).
drop policy if exists "offer_claims_update_own_pending" on public.offer_claims;
create policy "offer_claims_update_own_pending" on public.offer_claims
  for update using (user_id = auth.uid() and status = 'pending')
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and approval_message is null
    and completion_message is null
  );

drop policy if exists "offer_claims_admin_manage" on public.offer_claims;
create policy "offer_claims_admin_manage" on public.offer_claims
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "offer_claims_subagent_manage" on public.offer_claims;
create policy "offer_claims_subagent_manage" on public.offer_claims
  for all using (public.has_sub_agent_permission('manage_offer_claims'))
  with check (public.has_sub_agent_permission('manage_offer_claims'));

drop trigger if exists trg_offer_claims_updated_at on public.offer_claims;
create trigger trg_offer_claims_updated_at before update on public.offer_claims
  for each row execute function public.set_updated_at();

-- =========================================================
-- 3. customer_login_details
-- =========================================================
create table if not exists public.customer_login_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  game_name text,
  login_id text not null,
  login_password text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customer_login_details_user
  on public.customer_login_details (user_id, updated_at desc);

alter table public.customer_login_details enable row level security;

drop policy if exists "customer_login_details_select_own_or_staff" on public.customer_login_details;
create policy "customer_login_details_select_own_or_staff" on public.customer_login_details
  for select using (
    user_id = auth.uid()
    or public.is_admin()
    or public.has_sub_agent_permission('manage_submissions')
  );

drop policy if exists "customer_login_details_staff_write" on public.customer_login_details;
create policy "customer_login_details_staff_write" on public.customer_login_details
  for all using (
    public.is_admin() or public.has_sub_agent_permission('manage_submissions')
  )
  with check (
    public.is_admin() or public.has_sub_agent_permission('manage_submissions')
  );

drop trigger if exists trg_customer_login_details_updated_at on public.customer_login_details;
create trigger trg_customer_login_details_updated_at before update on public.customer_login_details
  for each row execute function public.set_updated_at();

-- =========================================================
-- 4. game_links
-- =========================================================
create table if not exists public.game_links (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  image_url text,
  game_url text not null,
  enabled boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_game_links_enabled_order on public.game_links (enabled, display_order);

alter table public.game_links enable row level security;

drop policy if exists "game_links_select_enabled_or_staff" on public.game_links;
create policy "game_links_select_enabled_or_staff" on public.game_links
  for select using (
    enabled = true
    or public.is_admin()
    or public.has_sub_agent_permission('manage_games')
  );

drop policy if exists "game_links_admin_manage" on public.game_links;
create policy "game_links_admin_manage" on public.game_links
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "game_links_subagent_manage" on public.game_links;
create policy "game_links_subagent_manage" on public.game_links
  for all using (public.has_sub_agent_permission('manage_games'))
  with check (public.has_sub_agent_permission('manage_games'));

drop trigger if exists trg_game_links_updated_at on public.game_links;
create trigger trg_game_links_updated_at before update on public.game_links
  for each row execute function public.set_updated_at();

-- =========================================================
-- 5. social_links
-- =========================================================
create table if not exists public.social_links (
  id uuid primary key default gen_random_uuid(),
  platform_name text not null,
  url text not null,
  icon text not null default 'facebook',
  enabled boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_social_links_enabled_order on public.social_links (enabled, display_order);

alter table public.social_links enable row level security;

drop policy if exists "social_links_select_enabled_or_admin" on public.social_links;
create policy "social_links_select_enabled_or_admin" on public.social_links
  for select using (enabled = true or public.is_admin());

drop policy if exists "social_links_admin_manage" on public.social_links;
create policy "social_links_admin_manage" on public.social_links
  for all using (public.is_admin()) with check (public.is_admin());

drop trigger if exists trg_social_links_updated_at on public.social_links;
create trigger trg_social_links_updated_at before update on public.social_links
  for each row execute function public.set_updated_at();

-- =========================================================
-- 6. dashboard_totals (single row, id = 1)
-- =========================================================
create table if not exists public.dashboard_totals (
  id integer primary key default 1 check (id = 1),
  approved_submissions_total numeric(14, 2) not null default 0,
  completed_cashouts_total numeric(14, 2) not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.dashboard_totals (id) values (1)
on conflict (id) do nothing;

alter table public.dashboard_totals enable row level security;

drop policy if exists "dashboard_totals_admin_all" on public.dashboard_totals;
create policy "dashboard_totals_admin_all" on public.dashboard_totals
  for all using (public.is_admin()) with check (public.is_admin());

drop trigger if exists trg_dashboard_totals_updated_at on public.dashboard_totals;
create trigger trg_dashboard_totals_updated_at before update on public.dashboard_totals
  for each row execute function public.set_updated_at();

-- Auto-track totals: +amount when a submission becomes 'approved' or a
-- request becomes 'completed'; -amount if that status is later reverted.
create or replace function public.track_dashboard_totals()
returns trigger as $$
begin
  if tg_table_name = 'submissions' then
    if new.status = 'approved' and coalesce(old.status, '') <> 'approved' then
      update public.dashboard_totals
         set approved_submissions_total = approved_submissions_total + coalesce(new.amount_paid, 0)
       where id = 1;
    elsif old.status = 'approved' and new.status <> 'approved' then
      update public.dashboard_totals
         set approved_submissions_total = greatest(approved_submissions_total - coalesce(old.amount_paid, 0), 0)
       where id = 1;
    end if;
  elsif tg_table_name = 'requests' then
    if new.status = 'completed' and coalesce(old.status, '') <> 'completed' then
      update public.dashboard_totals
         set completed_cashouts_total = completed_cashouts_total + coalesce(new.amount, 0)
       where id = 1;
    elsif old.status = 'completed' and new.status <> 'completed' then
      update public.dashboard_totals
         set completed_cashouts_total = greatest(completed_cashouts_total - coalesce(old.amount, 0), 0)
       where id = 1;
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_dashboard_totals_submissions on public.submissions;
create trigger trg_dashboard_totals_submissions after update of status on public.submissions
  for each row execute function public.track_dashboard_totals();

drop trigger if exists trg_dashboard_totals_requests on public.requests;
create trigger trg_dashboard_totals_requests after update of status on public.requests
  for each row execute function public.track_dashboard_totals();

-- Admin-only reset used by the Settings page.
create or replace function public.reset_dashboard_total(p_total_type text)
returns void as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can reset dashboard totals';
  end if;

  if p_total_type = 'approved_submissions' then
    update public.dashboard_totals
       set approved_submissions_total = 0
     where id = 1;
  elsif p_total_type = 'completed_cashouts' then
    update public.dashboard_totals
       set completed_cashouts_total = 0
     where id = 1;
  else
    raise exception 'Unknown total type: %', p_total_type;
  end if;
end;
$$ language plpgsql security definer set search_path = public;

-- =========================================================
-- 7. referrals
-- =========================================================
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  referred_username text not null,
  platform_id uuid references public.products(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_referrals_referrer on public.referrals (referrer_user_id, created_at desc);

alter table public.referrals enable row level security;

drop policy if exists "referrals_insert_own" on public.referrals;
create policy "referrals_insert_own" on public.referrals
  for insert with check (referrer_user_id = auth.uid());

drop policy if exists "referrals_select_own_or_admin" on public.referrals;
create policy "referrals_select_own_or_admin" on public.referrals
  for select using (referrer_user_id = auth.uid() or public.is_admin());

drop policy if exists "referrals_admin_manage" on public.referrals;
create policy "referrals_admin_manage" on public.referrals
  for all using (public.is_admin()) with check (public.is_admin());

drop trigger if exists trg_referrals_updated_at on public.referrals;
create trigger trg_referrals_updated_at before update on public.referrals
  for each row execute function public.set_updated_at();

-- =========================================================
-- 8. push_subscriptions
-- =========================================================
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_own" on public.push_subscriptions;
create policy "push_subscriptions_own" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_admin_manage" on public.push_subscriptions;
create policy "push_subscriptions_admin_manage" on public.push_subscriptions
  for all using (public.is_admin()) with check (public.is_admin());

drop trigger if exists trg_push_subscriptions_updated_at on public.push_subscriptions;
create trigger trg_push_subscriptions_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

-- =========================================================
-- 9. submission_game_results
-- =========================================================
create table if not exists public.submission_game_results (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  result_type text not null default 'loaded'
    check (result_type in ('loaded', 'login')),
  login_id text,
  login_password text,
  created_at timestamptz not null default now()
);

create index if not exists idx_submission_game_results_submission
  on public.submission_game_results (submission_id);

alter table public.submission_game_results enable row level security;

drop policy if exists "submission_game_results_select_own" on public.submission_game_results;
create policy "submission_game_results_select_own" on public.submission_game_results
  for select using (
    exists (
      select 1 from public.submissions s
      where s.id = submission_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "submission_game_results_admin_manage" on public.submission_game_results;
create policy "submission_game_results_admin_manage" on public.submission_game_results
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "submission_game_results_subagent_manage" on public.submission_game_results;
create policy "submission_game_results_subagent_manage" on public.submission_game_results
  for all using (public.has_sub_agent_permission('manage_submissions'))
  with check (public.has_sub_agent_permission('manage_submissions'));

-- =========================================================
-- 10. Helper RPCs used by the login / signup / login-details pages
-- =========================================================

-- Signup: is this username free? (case-insensitive)
create or replace function public.check_username_available(check_username text)
returns boolean as $$
  select not exists (
    select 1 from public.profiles p
    where lower(p.username) = lower(trim(check_username))
  );
$$ language sql stable security definer set search_path = public;

-- Login: resolve username -> email so customers can sign in with either.
create or replace function public.get_login_email(login_username text)
returns text as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.user_id
  where lower(p.username) = lower(trim(login_username))
  limit 1;
$$ language sql stable security definer set search_path = public;

-- Login: which portal should this account land on?
create or replace function public.get_login_role(p_user_id uuid)
returns text as $$
declare
  r text;
begin
  if auth.uid() is distinct from p_user_id then
    return null;
  end if;

  select role into r from public.profiles where user_id = p_user_id;
  if r = 'admin' then
    return 'admin';
  end if;

  if exists (
    select 1 from public.sub_agents sa
    where sa.auth_user_id = p_user_id and sa.enabled = true
  ) then
    return 'sub-agent';
  end if;

  return 'customer';
end;
$$ language plpgsql stable security definer set search_path = public;

-- Customer marks their own login details as read.
create or replace function public.mark_customer_login_details_read(detail_ids uuid[])
returns void as $$
begin
  update public.customer_login_details
     set is_read = true
   where id = any(detail_ids)
     and user_id = auth.uid()
     and is_read = false;
end;
$$ language plpgsql security definer set search_path = public;

-- =========================================================
-- 11. Grants — fresh Supabase projects do not auto-grant DML
--     privileges on tables created from SQL. Row access is still
--     governed by the RLS policies above.
-- =========================================================
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on routines to anon, authenticated, service_role;

-- =========================================================
-- 12. Realtime publication for tables the UI subscribes to
-- =========================================================
do $$
begin
  begin
    alter publication supabase_realtime add table public.offer_claims;
  exception when duplicate_object then null; end;

  begin
    alter publication supabase_realtime add table public.customer_login_details;
  exception when duplicate_object then null; end;

  begin
    alter publication supabase_realtime add table public.submissions;
  exception when duplicate_object then null; end;

  begin
    alter publication supabase_realtime add table public.requests;
  exception when duplicate_object then null; end;
end $$;
