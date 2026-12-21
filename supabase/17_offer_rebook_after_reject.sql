-- =========================================================
-- 17. Allow re-booking an offer after a rejected booking
--
-- Migration 16 enforced one booking per player per offer with a
-- unique index on (offer_id, user_id). That also blocked a player
-- from booking again after an admin REJECTED their booking.
--
-- Replace it with a partial unique index covering only
-- non-rejected bookings: rejected bookings stay in the history
-- (visible to admins), but the player can book the offer again.
-- No data is dropped; only the index changes.
-- =========================================================

drop index if exists public.uniq_offer_claims_offer_user;

create unique index if not exists uniq_offer_claims_offer_user_active
  on public.offer_claims (offer_id, user_id)
  where offer_id is not null and status <> 'rejected';
