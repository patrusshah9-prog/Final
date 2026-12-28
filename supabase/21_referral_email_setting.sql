-- 21_referral_email_setting.sql
-- Site-wide key/value settings, admin-managed.
--
-- referral_email_mode controls what the referrer receives in their Gmail
-- when a player signs up through their referral link:
--   'credentials' — email includes the new player's account (email) and password
--   'loaded'      — email only says the account was loaded (no credentials)
--   'off'         — no email to the referrer (in-app notification still fires)

create table if not exists public.site_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (key, value) values ('referral_email_mode', 'credentials')
on conflict (key) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists "site_settings_admin_all" on public.site_settings;
create policy "site_settings_admin_all" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());
