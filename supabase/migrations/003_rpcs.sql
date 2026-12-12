-- BIGUER · 003 RPCs: place_order, track_order, set_order_status, staff admin, report_summary
-- Prices always come from menu_items. Status only changes here.

create or replace function private.status_rank(s public.order_status) returns int
language sql immutable set search_path = '' as $$
  select case s when 'new' then 0 when 'confirmed' then 1 when 'preparing' then 2 when 'on_grill' then 3
                when 'ready' then 4 when 'out_for_delivery' then 5 when 'delivered' then 6 else 99 end $$;

-- BG- + 5 chars from an alphabet without 0/O/1/I/L
create or replace function private.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text;
begin
  loop
    c := 'BG-';
    for i in 1..5 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.orders where code = c);
  end loop;
  return c;
end $$;

-- ================= place_order =================
create or replace function public.place_order(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tz constant text := 'America/La_Paz';
  me public.staff; is_public boolean; ex public.orders; st public.stores;
  ch public.order_channel; sv public.service_type; ph text; nm text; sched timestamptz;
  cust uuid; it jsonb; mi public.menu_items; q int; sub numeric(10,2) := 0; lines jsonb := '[]'::jsonb;
  o public.orders; v_day date := (now() at time zone tz)::date; n int; ref text := nullif(trim(payload->>'client_ref'), '');
begin
  -- 1. idempotency
  if ref is not null then
    select * into ex from public.orders where client_ref = ref;
    if found then
      return jsonb_build_object('ok', true, 'duplicate', true, 'code', ex.code, 'order_no', ex.order_no, 'tracking_token', ex.tracking_token,
        'subtotal', ex.subtotal, 'delivery_fee', ex.delivery_fee, 'total', ex.total, 'status', ex.status);
    end if;
  end if;

  -- 2. caller
  me := private.my_staff();
  is_public := me.user_id is null;
  begin ch := coalesce(nullif(payload->>'channel', ''), 'web')::public.order_channel; exception when others then raise exception 'invalid_channel'; end;
  if is_public and ch not in ('web', 'bigia') then raise exception 'invalid_channel'; end if;

  -- 3. store
  select * into st from public.stores s where (s.id = payload->>'store' or lower(s.name) = lower(payload->>'store')) and s.active;
  if not found then raise exception 'unknown_store'; end if;
  if not is_public and me.role not in ('owner', 'admin') and me.store_id <> st.id then raise exception 'forbidden_store'; end if;
  begin sv := coalesce(nullif(payload->>'service', ''), 'pickup')::public.service_type; exception when others then raise exception 'invalid_service'; end;
  if is_public then
    if st.is_paused and (st.paused_until is null or st.paused_until > now()) then raise exception 'store_paused'; end if;
    if sv = 'delivery' and not st.accepts_delivery then raise exception 'delivery_unavailable'; end if;
    if sv = 'pickup' and not st.accepts_pickup then raise exception 'pickup_unavailable'; end if;
    if sv = 'dine_in' then raise exception 'pickup_unavailable'; end if;
  end if;

  -- 4. customer data
  ph := public.normalize_phone(payload->>'customer_phone');
  if is_public and ph is null then raise exception 'invalid_phone'; end if;
  nm := nullif(trim(left(payload->>'customer_name', 80)), '');
  if nm is null and is_public then raise exception 'missing_name'; end if;
  if sv = 'delivery' and nullif(trim(payload->>'address'), '') is null and (payload->>'lat') is null then raise exception 'missing_address'; end if;

  -- 5. schedule: HH:MM today (local) or ISO timestamp
  if nullif(payload->>'scheduled_for', '') is not null then
    if payload->>'scheduled_for' ~ '^\d{1,2}:\d{2}$' then
      sched := ((v_day::text || ' ' || (payload->>'scheduled_for'))::timestamp) at time zone tz;
    else
      begin sched := (payload->>'scheduled_for')::timestamptz; exception when others then raise exception 'invalid_schedule'; end;
    end if;
  end if;

  -- 6. anti-abuse
  if is_public then
    if (select count(*) from public.orders where customer_phone = ph and channel in ('web', 'bigia') and created_at > now() - interval '10 minutes') >= 5 then
      raise exception 'rate_limited';
    end if;
    if exists (select 1 from public.customers where phone = ph and blocked) then raise exception 'customer_blocked'; end if;
  end if;

  -- 7. items, priced from menu_items
  if jsonb_typeof(payload->'items') <> 'array' or jsonb_array_length(payload->'items') not between 1 and 30 then raise exception 'invalid_items'; end if;
  for it in select * from jsonb_array_elements(payload->'items') loop
    select * into mi from public.menu_items where id = it->>'id' and active;
    if not found then raise exception 'unknown_item:%', it->>'id'; end if;
    if exists (select 1 from public.store_item_availability a where a.store_id = st.id and a.item_id = mi.id and not a.available) then
      raise exception 'sold_out:%', mi.name;
    end if;
    q := least(50, greatest(1, coalesce((it->>'qty')::int, 1)));
    sub := sub + mi.price * q;
    lines := lines || jsonb_build_object('id', mi.id, 'name', mi.name, 'unit_price', mi.price, 'qty', q, 'line_total', mi.price * q, 'notes', left(it->>'notes', 120));
  end loop;

  -- 8. customer + address
  if ph is not null then
    insert into public.customers (phone, name, preferred_store, nit_ci, razon_social)
    values (ph, nm, st.id, nullif(payload->>'nit_ci', ''), nullif(payload->>'razon_social', ''))
    on conflict (phone) do update set name = coalesce(excluded.name, public.customers.name), preferred_store = excluded.preferred_store,
      nit_ci = coalesce(excluded.nit_ci, public.customers.nit_ci), razon_social = coalesce(excluded.razon_social, public.customers.razon_social)
    returning id into cust;
    if nullif(trim(payload->>'address'), '') is not null then
      insert into public.customer_addresses (customer_id, address, reference, lat, lng)
      values (cust, left(trim(payload->>'address'), 200), left(payload->>'reference', 200), (payload->>'lat')::float8, (payload->>'lng')::float8)
      on conflict (customer_id, address) do update set last_used_at = now(), reference = coalesce(excluded.reference, public.customer_addresses.reference);
    end if;
  end if;

  -- 10. per-store daily number
  insert into public.store_daily_counters (store_id, day, last_no) values (st.id, v_day, 1)
  on conflict (store_id, day) do update set last_no = public.store_daily_counters.last_no + 1 returning last_no into n;

  insert into public.orders (code, client_ref, store_id, customer_id, channel, service, scheduled_for, customer_name, customer_phone, address, reference,
                             lat, lng, notes, subtotal, delivery_fee, created_by, order_no, business_day, possible_duplicate, nit_ci, razon_social)
  values (private.new_code(), ref, st.id, cust, ch, sv, sched, nm, ph, nullif(left(payload->>'address', 200), ''), nullif(left(payload->>'reference', 200), ''),
          (payload->>'lat')::float8, (payload->>'lng')::float8, nullif(left(payload->>'notes', 300), ''), sub,
          case when sv = 'delivery' then coalesce(st.delivery_fee, 0) else 0 end, me.user_id, n, v_day,
          -- 9. possible duplicate: same phone + store + subtotal in the last 3 minutes
          ph is not null and exists (select 1 from public.orders x where x.customer_phone = ph and x.store_id = st.id and x.subtotal = sub and x.created_at > now() - interval '3 minutes'),
          nullif(payload->>'nit_ci', ''), nullif(payload->>'razon_social', ''))
  returning * into o;

  insert into public.order_items (order_id, item_id, name, unit_price, qty, line_total, notes)
  select o.id, l->>'id', l->>'name', (l->>'unit_price')::numeric, (l->>'qty')::int, (l->>'line_total')::numeric, l->>'notes' from jsonb_array_elements(lines) l;
  insert into public.order_events (order_id, status, note, actor) values (o.id, 'new', 'Pedido recibido por ' || ch::text, me.user_id);

  return jsonb_build_object('ok', true, 'code', o.code, 'order_no', o.order_no, 'tracking_token', o.tracking_token, 'subtotal', o.subtotal,
    'delivery_fee', o.delivery_fee, 'total', o.total, 'status', o.status, 'store', st.name, 'store_whatsapp', st.whatsapp, 'items', lines);
end $$;

-- ================= track_order (public, no phone / no address) =================
create or replace function public.track_order(token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when o.id is null then jsonb_build_object('error', 'not_found') else jsonb_build_object(
    'code', o.code, 'order_no', o.order_no, 'status', o.status, 'service', o.service,
    'first_name', split_part(coalesce(o.customer_name, ''), ' ', 1),
    'created_at', o.created_at, 'scheduled_for', o.scheduled_for, 'total', o.total, 'delivery_fee', o.delivery_fee,
    'cancel_reason', (select label from public.cancel_reasons r where r.code = o.cancel_reason),
    'store', (select jsonb_build_object('name', s.name, 'whatsapp', s.whatsapp, 'prep_minutes', s.prep_minutes) from public.stores s where s.id = o.store_id),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty) order by i.id), '[]') from public.order_items i where i.order_id = o.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'at', e.created_at) order by e.created_at), '[]') from public.order_events e where e.order_id = o.id)
  ) end
  from (select 1) one left join public.orders o on o.tracking_token = token $$;

-- ================= set_order_status (staff) =================
create or replace function public.set_order_status(p_order uuid, p_status public.order_status, p_note text default null, p_cancel_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); o public.orders; mgr boolean; cr public.cancel_reasons;
begin
  if me.user_id is null then raise exception 'not_staff'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  if me.role not in ('owner', 'admin') and me.store_id <> o.store_id then raise exception 'forbidden_store'; end if;
  if o.status = p_status then return jsonb_build_object('ok', true, 'status', o.status); end if;
  mgr := me.role in ('owner', 'admin', 'manager');

  if o.status in ('delivered', 'cancelled') and not mgr then raise exception 'closed_needs_manager'; end if;
  if p_status = 'out_for_delivery' and o.service <> 'delivery' then raise exception 'not_delivery'; end if;
  if me.role = 'kitchen' and p_status not in ('confirmed', 'preparing', 'on_grill', 'ready') then raise exception 'role_forbidden'; end if;
  if me.role = 'rider' and p_status not in ('out_for_delivery', 'delivered') then raise exception 'role_forbidden'; end if;
  if p_status = 'cancelled' then
    select * into cr from public.cancel_reasons where code = p_cancel_reason;
    if not found then raise exception 'cancel_reason_required'; end if;
    if cr.needs_note and nullif(trim(p_note), '') is null then raise exception 'cancel_note_required'; end if;
    if private.status_rank(o.status) >= 2 and o.status <> 'cancelled' and not mgr then raise exception 'cancel_needs_manager'; end if;
  elsif o.status <> 'cancelled' and private.status_rank(p_status) < private.status_rank(o.status) and not mgr then
    raise exception 'recall_needs_manager';
  end if;

  update public.orders set
    status        = p_status,
    cancel_reason = case when p_status = 'cancelled' then p_cancel_reason else cancel_reason end,
    confirmed_at  = case when p_status = 'confirmed'        then coalesce(confirmed_at, now())  else confirmed_at end,
    started_at    = case when p_status = 'preparing'        then coalesce(started_at, now())    else started_at end,
    cooking_at    = case when p_status = 'on_grill'         then coalesce(cooking_at, now())    else cooking_at end,
    ready_at      = case when p_status = 'ready'            then coalesce(ready_at, now())      else ready_at end,
    dispatched_at = case when p_status = 'out_for_delivery' then coalesce(dispatched_at, now()) else dispatched_at end,
    delivered_at  = case when p_status = 'delivered'        then coalesce(delivered_at, now())  else delivered_at end,
    cancelled_at  = case when p_status = 'cancelled'        then coalesce(cancelled_at, now())  else cancelled_at end,
    rider_id      = case when me.role = 'rider' then me.user_id else rider_id end
  where id = p_order;
  insert into public.order_events (order_id, status, note, actor) values (p_order, p_status, nullif(left(p_note, 300), ''), me.user_id);
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

-- ================= staff administration =================
create or replace function public.admin_create_staff(p_email text, p_password text, p_full_name text, p_role public.staff_role,
                                                     p_store text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); uid uuid := gen_random_uuid(); em text := lower(trim(p_email));
begin
  if me.user_id is null or me.role not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  if p_role = 'owner' and me.role <> 'owner' then raise exception 'only_owner'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  if exists (select 1 from auth.users where email = em) then raise exception 'email_taken'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em, extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_full_name), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
  insert into public.staff (user_id, full_name, email, phone, role, store_id) values (uid, trim(p_full_name), em, p_phone, p_role, p_store);
  return uid;
end $$;

create or replace function public.admin_update_staff(p_user uuid, p_role public.staff_role, p_store text, p_active boolean, p_full_name text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); t public.staff;
begin
  if me.user_id is null or me.role not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  select * into t from public.staff where user_id = p_user;
  if not found then raise exception 'not_found'; end if;
  if (t.role = 'owner' or p_role = 'owner') and me.role <> 'owner' then raise exception 'only_owner'; end if;
  if p_user = me.user_id and (p_role <> me.role or not p_active) then raise exception 'cannot_demote_self'; end if;
  update public.staff set role = p_role, store_id = p_store, active = p_active, full_name = coalesce(nullif(trim(p_full_name), ''), full_name) where user_id = p_user;
end $$;

create or replace function public.admin_set_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); t public.staff;
begin
  if me.user_id is null or me.role not in ('owner', 'admin') then raise exception 'forbidden'; end if;
  select * into t from public.staff where user_id = p_user;
  if not found then raise exception 'not_found'; end if;
  if t.role = 'owner' and me.role <> 'owner' then raise exception 'only_owner'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

-- ================= reports =================
create or replace function public.report_summary(p_from date, p_to date, p_store text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me public.staff := private.my_staff(); tz constant text := 'America/La_Paz'; s text := p_store; r jsonb;
begin
  if me.user_id is null or me.role not in ('owner', 'admin', 'manager', 'cashier') then raise exception 'forbidden'; end if;
  if me.role not in ('owner', 'admin') then s := me.store_id; end if;
  with o as (
    select x.*, (x.created_at at time zone tz) as local_at from public.orders x
    where x.business_day between p_from and p_to and (s is null or x.store_id = s)
  ), ok as (select * from o where status <> 'cancelled')
  select jsonb_build_object(
    'orders', (select count(*) from ok),
    'revenue', (select coalesce(sum(total), 0) from ok),
    'avg_ticket', (select round(coalesce(avg(total), 0), 2) from ok),
    'cancelled', (select count(*) from o where status = 'cancelled'),
    'cancelled_pct', (select round(100.0 * count(*) filter (where status = 'cancelled') / greatest(count(*), 1), 1) from o),
    'customers', (select count(distinct customer_id) from ok),
    'new_customers', (select count(*) from public.customers c where (c.first_order_at at time zone tz)::date between p_from and p_to
                        and (s is null or exists (select 1 from ok where ok.customer_id = c.id))),
    'avg_prep_min', (select round(avg(extract(epoch from ready_at - confirmed_at) / 60)::numeric, 1) from ok where ready_at is not null and confirmed_at is not null),
    'avg_out_door_min', (select round(avg(extract(epoch from dispatched_at - created_at) / 60)::numeric, 1) from ok where dispatched_at is not null),
    'avg_delivery_min', (select round(avg(extract(epoch from delivered_at - created_at) / 60)::numeric, 1) from ok where delivered_at is not null and service = 'delivery'),
    'late_pct', (select round(100.0 * count(*) filter (where extract(epoch from coalesce(delivered_at, ready_at) - created_at) > 2700) / greatest(count(*), 1), 1)
                 from ok where coalesce(delivered_at, ready_at) is not null and scheduled_for is null),
    'by_day', (select coalesce(jsonb_agg(d order by d->>'day'), '[]') from (select jsonb_build_object('day', business_day, 'orders', count(*), 'revenue', sum(total)) d from ok group by business_day) z),
    'by_hour', (select coalesce(jsonb_agg(d order by (d->>'hour')::int), '[]') from (select jsonb_build_object('hour', extract(hour from local_at)::int, 'orders', count(*), 'revenue', sum(total)) d from ok group by extract(hour from local_at)) z),
    'by_store', (select coalesce(jsonb_agg(d), '[]') from (select jsonb_build_object('store', store_id, 'orders', count(*), 'revenue', sum(total)) d from ok group by store_id) z),
    'by_channel', (select coalesce(jsonb_agg(d), '[]') from (select jsonb_build_object('channel', channel, 'orders', count(*), 'revenue', sum(total)) d from ok group by channel) z),
    'by_service', (select coalesce(jsonb_agg(d), '[]') from (select jsonb_build_object('service', service, 'orders', count(*), 'revenue', sum(total)) d from ok group by service) z),
    'top_items', (select coalesce(jsonb_agg(d order by (d->>'qty')::int desc), '[]') from (
        select jsonb_build_object('item', i.name, 'qty', sum(i.qty), 'revenue', sum(i.line_total)) d
        from public.order_items i join ok on ok.id = i.order_id group by i.name order by sum(i.qty) desc limit 15) z),
    'cancel_reasons', (select coalesce(jsonb_agg(d), '[]') from (
        select jsonb_build_object('reason', coalesce(r.label, o.cancel_reason, 'Sin motivo'), 'count', count(*)) d
        from o left join public.cancel_reasons r on r.code = o.cancel_reason where o.status = 'cancelled' group by coalesce(r.label, o.cancel_reason, 'Sin motivo')) z)
  ) into r;
  return r;
end $$;

-- ================= grants =================
revoke execute on all functions in schema public from anon, public;
grant execute on function public.place_order(jsonb) to anon, authenticated;
grant execute on function public.track_order(uuid) to anon, authenticated;
grant execute on function public.normalize_phone(text) to anon, authenticated;
grant execute on function public.set_order_status(uuid, public.order_status, text, text) to authenticated;
grant execute on function public.admin_create_staff(text, text, text, public.staff_role, text, text) to authenticated;
grant execute on function public.admin_update_staff(uuid, public.staff_role, text, boolean, text) to authenticated;
grant execute on function public.admin_set_password(uuid, text) to authenticated;
grant execute on function public.report_summary(date, date, text) to authenticated;
alter default privileges in schema public revoke execute on functions from anon, public;
