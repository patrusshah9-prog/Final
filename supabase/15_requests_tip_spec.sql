-- =========================================================
-- BLUE WHALE CASINO (BLUEWHALE FINAL) — MIGRATION 15
-- The missing columns called out in the fix order (messages
-- image_url, notifications image_url, request_rules image_url,
-- payment_methods payment_url, requests tip / payment_qr_image_url /
-- completion_screenshot_url) are already added by migration 14.
-- This migration only refines requests.tip to the exact spec the
-- code uses — numeric(12,2) NOT NULL DEFAULT 0 (migration 14
-- created it as nullable numeric).
-- Safe to re-run; idempotent on fresh databases too.
-- =========================================================

alter table public.requests add column if not exists tip numeric(12,2) not null default 0;
alter table public.requests alter column tip type numeric(12,2);
alter table public.requests alter column tip set not null;
alter table public.requests alter column tip set default 0;

-- =========================================================
-- END OF MIGRATION 15
-- =========================================================