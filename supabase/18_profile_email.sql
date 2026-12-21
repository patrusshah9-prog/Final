-- =========================================================
-- 18. Record the player's email on profiles
--
-- Admins need the player's email next to offer bookings in
-- /admin/offer-claims (to contact them about freeplay).
-- profiles had no email column; auth.users has it. This
-- migration copies it over and keeps it populated for all
-- future signups. No columns dropped or renamed; RLS unchanged.
-- =========================================================

alter table public.profiles
  add column if not exists email text;

-- Backfill every existing profile (customers + admins) from auth.users.
update public.profiles p
set email = u.email
from auth.users u
where u.id = p.user_id
  and p.email is null;

-- New signups carry their email from now on. This replaces
-- handle_new_user() with the same logic plus the email column.
create or replace function public.handle_new_user()
returns trigger as $$
declare
  base_username text;
  final_username text;
  suffix int := 0;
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

  insert into public.profiles (user_id, username, display_name, role, email)
  values (
    new.id,
    final_username,
    coalesce(new.raw_user_meta_data ->> 'display_name', base_username),
    'customer',
    new.email
  );

  return new;
end;
$$ language plpgsql security definer set search_path = public;
