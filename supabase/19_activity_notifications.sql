-- =========================================================
-- 19. Activity notifications (freeplay, signup, referral)
--
-- Admins were already notified for new submissions, new
-- cashout requests and new messages. These triggers add the
-- missing events: offer bookings (freeplay), new customer
-- signups and new referral submissions. Each one notifies
-- every admin plus enabled sub-agents holding the matching
-- permission, matching the pattern used in migration 10.
--
-- Additive only: new functions + new triggers, no changes to
-- existing tables, policies or triggers.
-- =========================================================


-- ---------- 1. Offer booking (freeplay) ----------
create or replace function public.notify_admins_new_offer_claim()
returns trigger as $$
declare
  claimant_name text;
  game_name text;
  offer_title text;
begin
  select p.username into claimant_name
  from public.profiles p
  where p.user_id = new.user_id;

  select name into game_name
  from public.products
  where id = new.product_id;

  select title into offer_title
  from public.offers
  where id = new.offer_id;

  if offer_title is null and new.claimable_offer_id is not null then
    select title into offer_title
    from public.claimable_offers
    where id = new.claimable_offer_id;
  end if;

  insert into public.notifications (user_id, title, message)
  select p.user_id, 'New offer booking received',
         coalesce(claimant_name, 'A player') || ' booked '
         || coalesce(offer_title, 'an offer')
         || ' on ' || coalesce(game_name, 'a game') || '.'
  from public.profiles p
  where p.role = 'admin';

  insert into public.notifications (user_id, title, message)
  select sa.auth_user_id, 'New offer booking received',
         coalesce(claimant_name, 'A player') || ' booked '
         || coalesce(offer_title, 'an offer')
         || ' on ' || coalesce(game_name, 'a game') || '.'
  from public.sub_agents sa
  where sa.enabled = true
    and sa.auth_user_id is not null
    and 'manage_offer_claims' = any(sa.permissions);

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_notify_admins_new_offer_claim on public.offer_claims;
create trigger trg_notify_admins_new_offer_claim
  after insert on public.offer_claims
  for each row execute function public.notify_admins_new_offer_claim();


-- ---------- 2. New customer signup ----------
create or replace function public.notify_admins_new_customer()
returns trigger as $$
begin
  if new.role = 'customer' then
    insert into public.notifications (user_id, title, message)
    select p.user_id, 'New customer signup',
           'New customer: ' || new.username
           || ' (' || coalesce(new.email, 'no email') || ')'
    from public.profiles p
    where p.role = 'admin';

    insert into public.notifications (user_id, title, message)
    select sa.auth_user_id, 'New customer signup',
           'New customer: ' || new.username
           || ' (' || coalesce(new.email, 'no email') || ')'
    from public.sub_agents sa
    where sa.enabled = true
      and sa.auth_user_id is not null
      and 'manage_notifications' = any(sa.permissions);
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_notify_admins_new_customer on public.profiles;
create trigger trg_notify_admins_new_customer
  after insert on public.profiles
  for each row execute function public.notify_admins_new_customer();


-- ---------- 3. New referral submission ----------
create or replace function public.notify_admins_new_referral()
returns trigger as $$
declare
  referrer_name text;
  platform_name text;
begin
  select p.username into referrer_name
  from public.profiles p
  where p.user_id = new.referrer_user_id;

  select name into platform_name
  from public.products
  where id = new.platform_id;

  insert into public.notifications (user_id, title, message)
  select p.user_id, 'New referral submitted',
         coalesce(referrer_name, 'A player')
         || ' referred ' || new.referred_username
         || ' on ' || coalesce(platform_name, 'a platform') || '.'
  from public.profiles p
  where p.role = 'admin';

  insert into public.notifications (user_id, title, message)
  select sa.auth_user_id, 'New referral submitted',
         coalesce(referrer_name, 'A player')
         || ' referred ' || new.referred_username
         || ' on ' || coalesce(platform_name, 'a platform') || '.'
  from public.sub_agents sa
  where sa.enabled = true
    and sa.auth_user_id is not null
    and 'manage_notifications' = any(sa.permissions);

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_notify_admins_new_referral on public.referrals;
create trigger trg_notify_admins_new_referral
  after insert on public.referrals
  for each row execute function public.notify_admins_new_referral();
