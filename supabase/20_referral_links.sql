-- =========================================================
-- 20. Referral links
--
-- Real link-based referrals: every player gets a unique
-- referral code (a shareable link). When someone signs up
-- through that link the referrer is notified and sees a
-- pending referral until the referred player makes their
-- first deposit, at which point the referral is approved
-- and the referrer is told the bonus is ready to load.
--
-- Additive only: no drops, no renames, no RLS changes
-- (referrals already allows owners + admins to manage).
-- =========================================================

-- ---------- 1. Referral code + referrer on profiles ----------

alter table public.profiles
  add column if not exists referral_code text;

create unique index if not exists uniq_profiles_referral_code
  on public.profiles (referral_code);

alter table public.profiles
  add column if not exists referred_by uuid
  references auth.users(id) on delete set null;

-- Generate a short, unique, shareable code.
create or replace function public.generate_referral_code()
returns text
language plpgsql
as $$
declare
  code text;
begin
  loop
    code := upper(substr(replace(md5(random()::text || ':' || gen_random_uuid()), '-', ''), 1, 8));

    if not exists (select 1 from public.profiles where referral_code = code) then
      exit;
    end if;
  end loop;

  return code;
end;
$$;

-- Backfill codes for every existing profile.
update public.profiles
set referral_code = public.generate_referral_code()
where referral_code is null;

-- ---------- 2. Link a referral to the actual referred account ----------

alter table public.referrals
  add column if not exists referred_user_id uuid
  references auth.users(id) on delete cascade;

-- One active (non-rejected) referral per referrer + referred player.
create unique index if not exists uniq_referrals_active_pair
  on public.referrals (referrer_user_id, referred_user_id)
  where referred_user_id is not null and status <> 'rejected';

-- ---------- 3. New users get a code + remember who referred them ----------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
  suffix int := 0;
  referrer_uid uuid;
begin
  if new.raw_user_meta_data ->> 'account_type' = 'sub_agent' then
    return new;
  end if;

  base_username := coalesce(
    new.raw_user_meta_data ->> 'username',
    split_part(new.email, '@', 1)
  );
  final_username := base_username;

  while exists (select 1 from public.profiles where username = final_username) loop
    suffix := suffix + 1;
    final_username := base_username || suffix::text;
  end loop;

  referrer_uid := nullif(new.raw_user_meta_data ->> 'referred_by_uid', '')::uuid;

  insert into public.profiles (user_id, username, display_name, role, email, referral_code, referred_by)
  values (
    new.id,
    final_username,
    coalesce(new.raw_user_meta_data ->> 'display_name', base_username),
    'customer',
    new.email,
    public.generate_referral_code(),
    referrer_uid
  );

  return new;
end;
$$;

-- ---------- 4. First deposit completes pending referrals ----------

create or replace function public.complete_referrals_on_first_deposit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  -- Only act on the user's very first submission.
  if exists (
    select 1 from public.submissions s
    where s.user_id = new.user_id and s.id <> new.id
  ) then
    return new;
  end if;

  for r in
    select id, referrer_user_id, referred_username
    from public.referrals
    where referred_user_id = new.user_id and status = 'pending'
  loop
    update public.referrals
    set status = 'approved', updated_at = now()
    where id = r.id;

    insert into public.notifications (user_id, title, message)
    values (
      r.referrer_user_id,
      'Referral deposit received',
      'Your referred player ' || coalesce(r.referred_username, '') ||
      ' made their first deposit. Your referral bonus is ready to load on the game you selected.'
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_referrals_first_deposit on public.submissions;
create trigger trg_referrals_first_deposit
  after insert on public.submissions
  for each row
  execute function public.complete_referrals_on_first_deposit();
