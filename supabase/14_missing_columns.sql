-- =========================================================
-- BLUE WHALE CASINO (BLUEWHALE FINAL) — MIGRATION 14
-- Columns the app uses that the original migrations never
-- created (the old production database had them added later
-- by hand). Without these, PostgREST returns PGRST204
-- "Could not find the 'x' column ... in the schema cache" and
-- admin actions fail (e.g. sending a message reply, uploading
-- the cashout/Request Rules image, saving payment methods).
-- Safe to re-run.
-- =========================================================

alter table public.messages add column if not exists image_url text;
alter table public.notifications add column if not exists image_url text;
alter table public.payment_methods add column if not exists payment_url text;
alter table public.request_rules add column if not exists image_url text;
alter table public.requests add column if not exists completion_screenshot_url text;
alter table public.requests add column if not exists payment_qr_image_url text;
alter table public.requests add column if not exists tip numeric default 0;
alter table public.submission_game_results add column if not exists updated_at timestamptz not null default now();

-- =========================================================
-- END OF MIGRATION 14
-- =========================================================