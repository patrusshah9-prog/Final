-- =========================================================
-- 16. Offer booking (make regular offers bookable)
--
-- Regular offers (public.offers, managed in /admin/offers) become
-- bookable by players: one booking per player per offer, with the
-- game the player wants to claim the offer on recorded.
--
-- offer_claims previously only targeted claimable_offers. A claim
-- now targets EITHER a claimable_offer (legacy special-offer flow)
-- OR a regular offer. No columns dropped or renamed; RLS policies
-- are unchanged (the existing insert/select/update policies already
-- cover the new column: customers may only insert pending claims
-- for themselves).
-- =========================================================

-- A claim can target a regular offer.
alter table public.offer_claims
  add column if not exists offer_id uuid
  references public.offers(id) on delete cascade;

-- ...so the special-offer reference is no longer mandatory.
alter table public.offer_claims
  alter column claimable_offer_id drop not null;

-- Exactly one target must be set on every claim.
alter table public.offer_claims
  add constraint offer_claims_exactly_one_target
  check ((claimable_offer_id is not null) <> (offer_id is not null));

-- One booking per player per offer (enforced in the database;
-- the UI surfaces the resulting 23505 as "already booked").
create unique index if not exists uniq_offer_claims_offer_user
  on public.offer_claims (offer_id, user_id)
  where offer_id is not null;

create index if not exists idx_offer_claims_offer
  on public.offer_claims (offer_id);

-- Referenced by OfferCard / OffersManager code but missing from the
-- database (schema drift). Additive, with a safe default.
alter table public.offers
  add column if not exists button_text text not null default 'Claim Now';
