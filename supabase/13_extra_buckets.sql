-- =========================================================
-- BLUE WHALE CASINO (BLUEWHALE FINAL) — MIGRATION 13
-- Extra storage buckets the app uses beyond 03_storage.sql:
--   message-image       (private  — chat images, read via signed URLs)
--   request-payment-qr  (public   — customer-attached payment QR on requests)
--   request-rules       (public   — cashout rules / poster image)
--   game-image          (public   — game link thumbnails)
-- Safe to re-run.
-- =========================================================

insert into storage.buckets (id, name, public)
values ('message-image', 'message-image', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('request-payment-qr', 'request-payment-qr', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('request-rules', 'request-rules', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('game-image', 'game-image', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------
-- message-image: PRIVATE. Path convention "<user_id>/<file>".
-- Staff upload into the customer's folder, so the customer can
-- always read their own thread's images; staff read everything.
-- ---------------------------------------------------------
drop policy if exists "message_image_select" on storage.objects;
create policy "message_image_select" on storage.objects
  for select using (
    bucket_id = 'message-image'
    and (
      public.is_admin()
      or public.has_sub_agent_permission('manage_messages')
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

drop policy if exists "message_image_insert" on storage.objects;
create policy "message_image_insert" on storage.objects
  for insert with check (
    bucket_id = 'message-image'
    and (
      public.is_admin()
      or public.has_sub_agent_permission('manage_messages')
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

drop policy if exists "message_image_delete" on storage.objects;
create policy "message_image_delete" on storage.objects
  for delete using (
    bucket_id = 'message-image'
    and (
      public.is_admin()
      or public.has_sub_agent_permission('manage_messages')
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- ---------------------------------------------------------
-- request-payment-qr: public read; any signed-in customer may
-- attach their payment QR; staff/admin can manage.
-- ---------------------------------------------------------
drop policy if exists "request_payment_qr_public_read" on storage.objects;
create policy "request_payment_qr_public_read" on storage.objects
  for select using (bucket_id = 'request-payment-qr');

drop policy if exists "request_payment_qr_auth_insert" on storage.objects;
create policy "request_payment_qr_auth_insert" on storage.objects
  for insert with check (
    bucket_id = 'request-payment-qr'
    and auth.role() = 'authenticated'
  );

drop policy if exists "request_payment_qr_admin_update" on storage.objects;
create policy "request_payment_qr_admin_update" on storage.objects
  for update using (
    bucket_id = 'request-payment-qr'
    and (public.is_admin() or public.has_sub_agent_permission('manage_requests'))
  );

drop policy if exists "request_payment_qr_admin_delete" on storage.objects;
create policy "request_payment_qr_admin_delete" on storage.objects
  for delete using (
    bucket_id = 'request-payment-qr'
    and (public.is_admin() or public.has_sub_agent_permission('manage_requests'))
  );

-- ---------------------------------------------------------
-- request-rules: public read (cashout poster); admin-only write.
-- ---------------------------------------------------------
drop policy if exists "request_rules_public_read" on storage.objects;
create policy "request_rules_public_read" on storage.objects
  for select using (bucket_id = 'request-rules');

drop policy if exists "request_rules_admin_write" on storage.objects;
create policy "request_rules_admin_write" on storage.objects
  for insert with check (bucket_id = 'request-rules' and public.is_admin());

drop policy if exists "request_rules_admin_update" on storage.objects;
create policy "request_rules_admin_update" on storage.objects
  for update using (bucket_id = 'request-rules' and public.is_admin());

drop policy if exists "request_rules_admin_delete" on storage.objects;
create policy "request_rules_admin_delete" on storage.objects
  for delete using (bucket_id = 'request-rules' and public.is_admin());

-- ---------------------------------------------------------
-- game-image: public read (game thumbnails); admin or
-- sub-agents with manage_games may write.
-- ---------------------------------------------------------
drop policy if exists "game_image_public_read" on storage.objects;
create policy "game_image_public_read" on storage.objects
  for select using (bucket_id = 'game-image');

drop policy if exists "game_image_staff_write" on storage.objects;
create policy "game_image_staff_write" on storage.objects
  for insert with check (
    bucket_id = 'game-image'
    and (public.is_admin() or public.has_sub_agent_permission('manage_games'))
  );

drop policy if exists "game_image_staff_update" on storage.objects;
create policy "game_image_staff_update" on storage.objects
  for update using (
    bucket_id = 'game-image'
    and (public.is_admin() or public.has_sub_agent_permission('manage_games'))
  );

drop policy if exists "game_image_staff_delete" on storage.objects;
create policy "game_image_staff_delete" on storage.objects
  for delete using (
    bucket_id = 'game-image'
    and (public.is_admin() or public.has_sub_agent_permission('manage_games'))
  );
