-- BIGUER · 002 operations, helpers, triggers, row-level security
-- ---------- operational columns ----------
alter table public.stores
  add column paused_until     timestamptz,
  add column accepts_delivery boolean not null default false,   -- delivery not confirmed by the owner yet
  add column accepts_pickup   boolean not null default true,
  add column prep_minutes     int not null default 20 check (prep_minutes between 1 and 180);

alter table public.customers
  add column alt_phone     text,
  add column nit_ci        text,         -- NIT / CI para la factura
  add column razon_social  text,
  add column allergies     text,
  add column blocked       boolean not null default false,
  add column opt_in_at     timestamptz,
  add column opt_in_source text;

alter table public.customer_addresses
  add column barrio text,                -- barrio / urbanización
  add column anillo text;                -- Santa Cruz rings: "entre 5to y 6to anillo"

alter table public.orders
  add column tracking_token     uuid not null unique default gen_random_uuid(),
  add column order_no           int,
  add column business_day       date,
  add column possible_duplicate boolean not null default false,
  add column nit_ci             text,
  add column razon_social       text,
  add column courier            text,     -- 'own' or a delivery app
  add column courier_ref        text,
  add column courier_cost       numeric(10,2),
  add column started_at         timestamptz,
  add column cooking_at         timestamptz;
create index orders_day_store on public.orders (business_day, store_id);

-- foreign-key indexes (performance advisor)
create index sia_item on public.store_item_availability (item_id);
create index staff_store on public.staff (store_id);
create index customers_pref_store on public.customers (preferred_store);
create index orders_rider on public.orders (rider_id);
create index order_items_item on public.order_items (item_id);

create table public.store_daily_counters (
  store_id text not null references public.stores(id) on delete cascade,
  day      date not null,
  last_no  int not null default 0,
  primary key (store_id, day)
);

create table public.cancel_reasons (
  code       text primary key,
  label      text not null,
  needs_note boolean not null default false,
  sort       int not null default 0
);
insert into public.cancel_reasons (code, label, needs_note, sort) values
  ('changed_mind',      'El cliente se arrepintió',             false, 1),
  ('no_answer',         'El cliente no responde',               false, 2),
  ('duplicate',         'Pedido duplicado',                     false, 3),
  ('fake',              'Pedido falso / broma',                 false, 4),
  ('out_of_zone',       'Fuera de zona',                        false, 5),
  ('sold_out',          'Se agotó un producto',                 false, 6),
  ('store_closed',      'Sucursal cerrada o saturada',          false, 7),
  ('delay',             'Demora excesiva',                      false, 8),
  ('taking_error',      'Error al tomar el pedido',             false, 9),
  ('payment',           'Pago no confirmado',                   false, 10),
  ('wrong_address',     'Dirección incorrecta',                 false, 11),
  ('absent',            'Cliente ausente en la entrega',        false, 12),
  ('courier',           'Problema con el repartidor',           false, 13),
  ('other',             'Otro motivo',                          true,  99);

-- ---------- private helpers (not exposed through the API) ----------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.my_staff() returns public.staff
language sql stable security definer set search_path = '' as $$
  select s from public.staff s where s.user_id = (select auth.uid()) and s.active $$;

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active) $$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active and s.role in ('owner', 'admin')) $$;

create or replace function private.has_role(roles public.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active and s.role = any (roles)) $$;

create or replace function private.can_store(store text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.active
                 and (s.role in ('owner', 'admin') or s.store_id = store)) $$;

grant execute on all functions in schema private to authenticated;

-- +591 followed by the 8 digits; null if it doesn't look like a Bolivian number
create or replace function public.normalize_phone(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if d like '591%' and length(d) = 11 then d := substr(d, 4); end if;
  if length(d) = 8 and d ~ '^[2-7]' then return '+591' || d; end if;
  return null;
end $$;

-- ---------- triggers ----------
create or replace function private.order_totals() returns trigger
language plpgsql set search_path = '' as $$
begin new.total := greatest(0, coalesce(new.subtotal, 0) + coalesce(new.delivery_fee, 0) - coalesce(new.discount, 0)); return new; end $$;
create trigger orders_totals before insert or update of subtotal, delivery_fee, discount on public.orders
  for each row execute function private.order_totals();

create or replace function private.refresh_customer_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c uuid := coalesce(new.customer_id, old.customer_id);
begin
  if c is null then return null; end if;
  update public.customers cu set
    orders_count   = x.n, total_spent = x.spent, first_order_at = x.first_at, last_order_at = x.last_at
  from (select count(*)::int n, coalesce(sum(total), 0) spent, min(created_at) first_at, max(created_at) last_at
        from public.orders where customer_id = c and status <> 'cancelled') x
  where cu.id = c;
  return null;
end $$;
create trigger orders_customer_stats after insert or update of status, total, customer_id on public.orders
  for each row execute function private.refresh_customer_stats();

create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rec jsonb; id text;
begin
  if tg_op = 'DELETE' then rec := to_jsonb(old); else rec := to_jsonb(new); end if;
  id := coalesce(rec->>'id', rec->>'user_id', (rec->>'store_id') || '/' || (rec->>'item_id'));
  if tg_op = 'UPDATE' then
    if tg_table_name = 'orders' then
      rec := jsonb_build_object('before', jsonb_build_object('status', old.status, 'cancel_reason', old.cancel_reason, 'discount', old.discount, 'delivery_fee', old.delivery_fee,
                                  'payment_method', old.payment_method, 'payment_status', old.payment_status, 'total', old.total, 'rider_id', old.rider_id),
                                'after',  jsonb_build_object('status', new.status, 'cancel_reason', new.cancel_reason, 'discount', new.discount, 'delivery_fee', new.delivery_fee,
                                  'payment_method', new.payment_method, 'payment_status', new.payment_status, 'total', new.total, 'rider_id', new.rider_id),
                                'code', new.code);
      if rec->'before' = rec->'after' then return null; end if;
    else
      rec := jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new));
    end if;
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, data) values ((select auth.uid()), lower(tg_op), tg_table_name, id, rec);
  return null;
end $$;
create trigger audit_stores after insert or update or delete on public.stores for each row execute function private.audit();
create trigger audit_menu   after insert or update or delete on public.menu_items for each row execute function private.audit();
create trigger audit_avail  after insert or update or delete on public.store_item_availability for each row execute function private.audit();
create trigger audit_staff  after insert or update or delete on public.staff for each row execute function private.audit();
create trigger audit_orders after update on public.orders for each row execute function private.audit();

-- ---------- row-level security ----------
alter table public.stores                  enable row level security;
alter table public.menu_items              enable row level security;
alter table public.store_item_availability enable row level security;
alter table public.staff                   enable row level security;
alter table public.customers               enable row level security;
alter table public.customer_addresses      enable row level security;
alter table public.orders                  enable row level security;
alter table public.order_items             enable row level security;
alter table public.order_events            enable row level security;
alter table public.audit_log               enable row level security;
alter table public.store_daily_counters    enable row level security;
alter table public.cancel_reasons          enable row level security;

-- public catalogue (no personal data)
create policy stores_read  on public.stores                  for select to anon, authenticated using (true);
create policy menu_read    on public.menu_items              for select to anon, authenticated using (true);
create policy avail_read   on public.store_item_availability for select to anon, authenticated using (true);
create policy reasons_read on public.cancel_reasons          for select to anon, authenticated using (true);

create policy stores_insert on public.stores for insert to authenticated with check ((select private.is_admin()));
create policy stores_update on public.stores for update to authenticated
  using ((select private.is_admin()) or ((select private.has_role(array['manager']::public.staff_role[])) and (select private.can_store(id))))
  with check ((select private.is_admin()) or ((select private.has_role(array['manager']::public.staff_role[])) and (select private.can_store(id))));

create policy menu_write on public.menu_items for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy avail_write on public.store_item_availability for all to authenticated
  using ((select private.has_role(array['owner','admin','manager','cashier','kitchen']::public.staff_role[])) and (select private.can_store(store_id)))
  with check ((select private.has_role(array['owner','admin','manager','cashier','kitchen']::public.staff_role[])) and (select private.can_store(store_id)));

create policy staff_read on public.staff for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin())
         or ((select private.has_role(array['manager']::public.staff_role[])) and (select private.can_store(store_id))));

create policy customers_rw on public.customers for all to authenticated
  using ((select private.has_role(array['owner','admin','manager','cashier']::public.staff_role[])))
  with check ((select private.has_role(array['owner','admin','manager','cashier']::public.staff_role[])));
create policy addresses_rw on public.customer_addresses for all to authenticated
  using ((select private.has_role(array['owner','admin','manager','cashier']::public.staff_role[])))
  with check ((select private.has_role(array['owner','admin','manager','cashier']::public.staff_role[])));
create policy addresses_rider on public.customer_addresses for select to authenticated
  using ((select private.has_role(array['rider']::public.staff_role[])));

create policy orders_read on public.orders for select to authenticated using ((select private.can_store(store_id)));
create policy orders_update on public.orders for update to authenticated using ((select private.can_store(store_id))) with check ((select private.can_store(store_id)));
create policy items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (select private.can_store(o.store_id))));
create policy events_read on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (select private.can_store(o.store_id))));
create policy audit_read on public.audit_log for select to authenticated using ((select private.is_admin()));
-- store_daily_counters: no policy → no direct access (only security-definer RPCs)

-- ---------- column-level privileges ----------
revoke all on public.customers, public.customer_addresses, public.orders, public.order_items, public.order_events,
              public.audit_log, public.staff, public.store_daily_counters from anon;
revoke insert, update, delete on public.stores, public.menu_items, public.store_item_availability, public.cancel_reasons from anon;
revoke insert, delete, update on public.orders, public.order_items, public.order_events from authenticated;
grant update (payment_method, payment_status, cash_change_for, rider_id, notes, delivery_fee, discount, address, reference,
              courier, courier_ref, courier_cost, nit_ci, razon_social, scheduled_for) on public.orders to authenticated;
revoke insert, update, delete on public.staff, public.audit_log, public.store_daily_counters from authenticated;
revoke insert, update, delete on public.cancel_reasons from authenticated;

-- ---------- realtime ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.order_events, public.stores, public.store_item_availability;
  end if;
end $$;
