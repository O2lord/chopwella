-- Full schema in one file. Replaces the 23 earlier migrations (originals are in supabase/migrations_old).
-- Each table and function is written once, in its final form.

-- =====================================================================
-- Tables
-- =====================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) between 2 and 80),
  phone text check (phone ~ '^\+234[0-9]{10}$'),
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  avatar_path text check (avatar_path like id::text || '/%'),
  created_at timestamptz not null default now()
);

-- Roles are data: a person can hold several, and each role has a list of permissions.
-- The permission keys are listed in lib/permissions.ts.
-- The built-in admin role has every permission except deliveries.receive, so it has no rows.
create table public.roles (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 2 and 40),
  built_in boolean not null default false, -- cannot be renamed or deleted
  created_at timestamptz not null default now()
);
create unique index roles_name on public.roles (lower(name));

create table public.role_permissions (
  role_id text not null references public.roles on delete cascade,
  permission text not null,
  primary key (role_id, permission)
);

create table public.user_roles (
  user_id uuid not null references public.profiles on delete cascade,
  role_id text not null references public.roles on delete cascade,
  primary key (user_id, role_id)
);

create table public.categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  sort_order int not null default 0
);

create table public.menu_items (
  id bigint generated always as identity primary key,
  category_id bigint not null references public.categories,
  name text not null unique,
  description text,
  image_path text,
  active boolean not null default true,
  on_plan boolean not null default false -- foods the kitchen promises to cook for meal plans
);

create table public.menu_variants (
  id bigint generated always as identity primary key,
  menu_item_id bigint not null references public.menu_items on delete cascade,
  name text not null,
  price int not null check (price > 0),
  stock_units int not null default 1 check (stock_units > 0),
  active boolean not null default true,
  unique (menu_item_id, name)
);

create table public.daily_menu (
  service_date date not null,
  menu_item_id bigint not null references public.menu_items on delete cascade,
  available boolean not null default false,
  units_left int check (units_left >= 0), -- null = unlimited
  primary key (service_date, menu_item_id)
);

-- Delivery costs delivery_fee for every started delivery_km from the kitchen.
create table public.settings (
  id boolean primary key default true check (id), -- single row
  delivery_fee int not null default 500 check (delivery_fee >= 0),
  accepting_orders boolean not null default false,
  delivery_km int not null default 5 check (delivery_km > 0),
  kitchen_lat double precision check (kitchen_lat between -90 and 90),
  kitchen_lng double precision check (kitchen_lng between -180 and 180),
  check ((kitchen_lat is null) = (kitchen_lng is null))
);

create table public.addresses (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  landmark text not null,
  name text not null default '' check (char_length(name) <= 40), -- such as Home or Office
  created_at timestamptz not null default now()
);

create table public.companies (
  id bigint generated always as identity primary key,
  name text not null unique,
  discount_percent int not null check (discount_percent between 1 and 100),
  active boolean not null default true
);

create table public.company_members (
  company_id bigint not null references public.companies on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  primary key (company_id, user_id)
);

create table public.company_allowlist (
  company_id bigint not null references public.companies on delete cascade,
  email text not null check (email = lower(email)),
  primary key (company_id, email)
);

create table public.promo_codes (
  id bigint generated always as identity primary key,
  code text not null unique check (code = upper(code)),
  percent int check (percent between 1 and 100),
  amount int check (amount > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  max_uses int check (max_uses > 0),
  per_user_limit int not null default 1 check (per_user_limit > 0),
  min_order int not null default 0,
  active boolean not null default true,
  check ((percent is null) <> (amount is null))
);

create table public.orders (
  id bigint generated always as identity primary key,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  user_id uuid not null references public.profiles,
  status text not null default 'awaiting_payment' check (status in
    ('awaiting_payment','paid','preparing','ready','en_route','delivered','expired','cancelled')),
  subtotal int not null,
  delivery_fee int not null,
  total int not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  landmark text not null,
  phone text not null,
  service_date date not null,
  created_at timestamptz not null default now(),
  rider_id uuid references public.profiles,
  en_route_at timestamptz,
  confirmed_by text check (confirmed_by in ('customer','auto')),
  discount int not null default 0,
  discount_source text,
  promo_id bigint references public.promo_codes,
  daily_no int,
  request_id uuid unique, -- orders placed from Claude, so a double tap makes one order
  deliver_at time, -- set for meal plan orders
  credit_used int not null default 0
);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders on delete cascade,
  variant_id bigint not null references public.menu_variants,
  name text not null,
  unit_price int not null,
  qty int not null check (qty > 0),
  stock_units int not null
);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders on delete cascade,
  from_status text not null,
  to_status text not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create table public.payments (
  order_id bigint primary key references public.orders on delete cascade,
  payment_reference text not null unique,
  transaction_reference text not null,
  account_number text not null,
  account_name text not null,
  bank_name text not null,
  amount_due int not null,
  amount_paid numeric not null default 0,
  status text not null default 'pending' check (status in ('pending','paid','needs_review','expired')),
  expires_at timestamptz not null
);

create table public.daily_counters (day date primary key, last int not null);

create table public.meal_plans (
  id bigint generated always as identity primary key,
  code text not null unique default 'MP' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  user_id uuid not null references public.profiles on delete cascade,
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment','active','expired','cancelled')),
  subtotal int not null default 0,
  discount int not null default 0,
  discount_percent int not null default 0,
  delivery_fee int not null, -- per delivery
  total int not null default 0,
  lat double precision not null,
  lng double precision not null,
  landmark text not null default '',
  phone text not null,
  created_at timestamptz not null default now(),
  credit_used int not null default 0,
  name text not null default '' check (char_length(name) <= 40)
);

-- One row per delivery. Names and prices are copied, so later menu changes don't touch a plan.
create table public.plan_meals (
  id bigint generated always as identity primary key,
  plan_id bigint not null references public.meal_plans on delete cascade,
  meal_date date not null,
  slot int not null check (slot in (0, 1)),
  delivery_time time not null,
  items jsonb not null,
  order_id bigint references public.orders on delete set null,
  skipped_at timestamptz,
  unique (plan_id, meal_date, slot)
);

create table public.plan_payments (
  plan_id bigint primary key references public.meal_plans on delete cascade,
  payment_reference text not null unique,
  transaction_reference text not null,
  account_number text not null,
  account_name text not null,
  bank_name text not null,
  amount_due int not null,
  amount_paid numeric not null default 0,
  status text not null default 'pending' check (status in ('pending','paid','needs_review','expired')),
  expires_at timestamptz not null
);

create table public.credits (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount int not null, -- positive is earned, negative is spent
  reason text not null,
  plan_meal_id bigint unique references public.plan_meals on delete set null,
  created_at timestamptz not null default now()
);

-- One-minute request counters for the MCP route. In the database because serverless keeps no memory.
create table public.mcp_rate (
  user_id uuid not null,
  bucket text not null,
  minute timestamptz not null,
  hits int not null,
  primary key (user_id, bucket)
);

-- =====================================================================
-- Seed rows the app needs
-- =====================================================================

insert into public.settings default values;
insert into public.companies (name, discount_percent) values ('betacare', 5);

insert into public.roles (id, name, built_in) values
  ('customer', 'customer', true), ('admin', 'admin', true), ('chef', 'chef', false), ('rider', 'rider', false);

insert into public.role_permissions (role_id, permission)
select 'customer', unnest(array[
  'menu.view', 'plan.view', 'plan.create', 'plan.skip', 'checkout.view', 'orders.place',
  'orders.view', 'orders.pay', 'orders.confirm',
  'profile.edit', 'profile.locations', 'profile.discount', 'profile.apps'])
union all select 'chef', unnest(array[
  'kitchen.view', 'kitchen.shop', 'kitchen.menu', 'kitchen.plan_foods', 'kitchen.cancel_plan',
  'board.view', 'board.completed', 'board.prepare', 'board.dispatch'])
union all select 'rider', unnest(array['deliveries.view', 'deliveries.history', 'deliveries.receive']);

-- =====================================================================
-- Access and account functions
-- =====================================================================

create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_roles (user_id, role_id) values (new.id, 'customer');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.has_perm(p_permission text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles u
    left join public.role_permissions p on p.role_id = u.role_id and p.permission = p_permission
    where u.user_id = (select auth.uid())
      and (p.permission is not null or (u.role_id = 'admin' and p_permission <> 'deliveries.receive'))
  );
$$;

-- What the signed-in person holds.
create function public.my_access()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'role_ids', coalesce((select jsonb_agg(u.role_id) from public.user_roles u where u.user_id = (select auth.uid())), '[]'),
    'role_names', coalesce((select jsonb_agg(r.name order by r.name) from public.user_roles u
      join public.roles r on r.id = u.role_id where u.user_id = (select auth.uid())), '[]'),
    'permissions', coalesce((select jsonb_agg(distinct p.permission) from public.user_roles u
      join public.role_permissions p on p.role_id = u.role_id where u.user_id = (select auth.uid())), '[]')
  );
$$;

-- Saves a role and its permissions together. p_id is null for a new role.
create function public.save_role(p_id text, p_name text, p_permissions text[])
returns text language plpgsql security definer set search_path = ''
as $$
declare v_id text := p_id;
begin
  if v_id = 'admin' then raise exception 'The admin role cannot be changed.'; end if;
  if v_id is null then
    insert into public.roles (name) values (trim(p_name)) returning id into v_id;
  else
    update public.roles set name = case when built_in then name else trim(p_name) end where id = v_id;
    if not found then raise exception 'Role not found.'; end if;
  end if;
  delete from public.role_permissions where role_id = v_id;
  insert into public.role_permissions (role_id, permission) select distinct v_id, unnest(p_permissions);
  return v_id;
end;
$$;

-- Replaces a person's roles in one step.
create function public.set_user_roles(p_user uuid, p_roles text[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.user_roles where user_id = p_user;
  insert into public.user_roles (user_id, role_id)
  select p_user, r from (select distinct unnest(p_roles) as r) t;
end;
$$;

revoke execute on function public.has_perm(text), public.my_access() from public, anon;
grant execute on function public.has_perm(text), public.my_access() to authenticated, service_role;
revoke execute on function public.save_role(text, text, text[]), public.set_user_roles(uuid, text[]) from public, anon, authenticated;
grant execute on function public.save_role(text, text, text[]), public.set_user_roles(uuid, text[]) to service_role;

-- A company's email list makes registered people active staff straight away.
-- Returns the emails that have no confirmed account.
create function public.add_company_staff(p_company bigint, p_emails text[]) returns text[]
language plpgsql security definer set search_path = ''
as $$
declare v_missing text[];
begin
  insert into public.company_members (company_id, user_id, status)
  select p_company, p.id, 'approved'
  from auth.users u join public.profiles p on p.id = u.id
  where lower(u.email) = any(p_emails) and u.email_confirmed_at is not null
  on conflict (company_id, user_id) do update set status = 'approved';

  select coalesce(array_agg(e), '{}') into v_missing from unnest(p_emails) as e
  where not exists (select 1 from auth.users u join public.profiles p on p.id = u.id
                    where lower(u.email) = e and u.email_confirmed_at is not null);
  return v_missing;
end;
$$;

-- A company's members with their emails, for the admin page.
create function public.company_staff(p_company bigint)
returns table (user_id uuid, full_name text, email text, phone text, status text)
language sql security definer set search_path = ''
as $$
  select m.user_id, p.full_name, u.email::text, p.phone, m.status
  from public.company_members m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.company_id = p_company
  order by p.full_name;
$$;

revoke execute on function public.add_company_staff(bigint, text[]), public.company_staff(bigint) from public, anon, authenticated;
grant execute on function public.add_company_staff(bigint, text[]), public.company_staff(bigint) to service_role;

create function public.mcp_allow(p_user uuid, p_bucket text, p_limit int)
returns boolean language sql security definer set search_path = ''
as $$
  insert into public.mcp_rate as r (user_id, bucket, minute, hits)
  values (p_user, p_bucket, date_trunc('minute', now()), 1)
  on conflict (user_id, bucket) do update
    set hits = case when r.minute = excluded.minute then r.hits + 1 else 1 end,
        minute = excluded.minute
  returning hits <= p_limit;
$$;
revoke execute on function public.mcp_allow(uuid, text, int) from public, anon, authenticated;
grant execute on function public.mcp_allow(uuid, text, int) to service_role;

-- =====================================================================
-- Shop and ordering functions
-- =====================================================================

-- Chefs may open or close the shop but not change the delivery fee.
create function public.set_accepting_orders(p_open boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.has_perm('kitchen.shop') then
    raise exception 'not allowed';
  end if;
  update public.settings set accepting_orders = p_open where id;
end;
$$;

-- Straight-line (haversine) distance. One flat fee until the kitchen is pinned.
create function public.delivery_fee_for(p_lat double precision, p_lng double precision)
returns int
language sql stable security definer set search_path = ''
as $$
  select case when kitchen_lat is null then delivery_fee else
    delivery_fee * greatest(1, ceil(
      2 * 6371 * asin(least(1, sqrt(
        power(sin(radians(p_lat - kitchen_lat) / 2), 2)
        + cos(radians(kitchen_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - kitchen_lng) / 2), 2)
      ))) / delivery_km
    ))::int
  end
  from public.settings where id;
$$;
revoke execute on function public.delivery_fee_for(double precision, double precision) from public, anon, authenticated;
grant execute on function public.delivery_fee_for(double precision, double precision) to service_role;

-- p_items: [{"variant_id": 1, "qty": 2}]
create function public.place_order(p_user uuid, p_items jsonb, p_lat double precision, p_lng double precision, p_landmark text, p_promo text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_date date := (now() at time zone 'Africa/Lagos')::date;
  v_fee int; v_open boolean; v_phone text; v_sub int; v_id bigint; v_code text;
  v_company int; v_promo int := 0; v_discount int := 0; v_source text; v_promo_id bigint;
  p public.promo_codes;
  r record;
begin
  select delivery_fee, accepting_orders into v_fee, v_open from public.settings where id;
  v_fee := public.delivery_fee_for(p_lat, p_lng);
  if not v_open then raise exception 'The kitchen is closed right now.'; end if;
  select phone into v_phone from public.profiles where id = p_user;
  if v_phone is null then raise exception 'Add your phone number first.'; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then raise exception 'Your cart is empty.'; end if;
  if exists (select 1 from jsonb_to_recordset(p_items) as c(variant_id bigint, qty int)
             where c.qty is null or c.qty not between 1 and 20)
     or (select count(*) from jsonb_to_recordset(p_items) as c(variant_id bigint, qty int)
         join public.menu_variants v on v.id = c.variant_id and v.active
         join public.menu_items i on i.id = v.menu_item_id and i.active) <> jsonb_array_length(p_items)
  then raise exception 'Something in your cart is no longer available.'; end if;

  -- Rows are taken in item order so two orders cannot deadlock.
  for r in
    select i.id, i.name, sum(c.qty * v.stock_units)::int as need
    from jsonb_to_recordset(p_items) as c(variant_id bigint, qty int)
    join public.menu_variants v on v.id = c.variant_id
    join public.menu_items i on i.id = v.menu_item_id
    group by i.id, i.name order by i.id
  loop
    update public.daily_menu set units_left = units_left - r.need
    where service_date = v_date and menu_item_id = r.id and available
      and (units_left is null or units_left >= r.need);
    if not found then raise exception '% is sold out or has too few left.', r.name; end if;
  end loop;

  select sum(c.qty * v.price) into v_sub
  from jsonb_to_recordset(p_items) as c(variant_id bigint, qty int)
  join public.menu_variants v on v.id = c.variant_id;

  -- Company discount: approved member, or a confirmed email on the allowlist.
  select max(co.discount_percent) into v_company from public.companies co
  where co.active and (
    exists (select 1 from public.company_members m
            where m.company_id = co.id and m.user_id = p_user and m.status = 'approved')
    or exists (select 1 from public.company_allowlist a
               join auth.users u on lower(u.email) = a.email and u.email_confirmed_at is not null
               where a.company_id = co.id and u.id = p_user));
  if v_company is not null then
    v_discount := v_sub * v_company / 100;
    v_source := 'company';
  end if;

  if coalesce(trim(p_promo), '') <> '' then
    -- The row lock stops two orders taking the last use.
    select * into p from public.promo_codes where code = upper(trim(p_promo)) for update;
    if p.id is null or not p.active or now() < p.starts_at or now() > coalesce(p.ends_at, now())
    then raise exception 'That promo code is not valid.'; end if;
    if v_sub < p.min_order then raise exception 'Order at least ₦% of food to use this code.', p.min_order; end if;
    -- Expired and cancelled orders do not count as a use.
    if (select count(*) from public.orders where promo_id = p.id and status not in ('expired','cancelled')) >= p.max_uses
       or (select count(*) from public.orders where promo_id = p.id and user_id = p_user and status not in ('expired','cancelled')) >= p.per_user_limit
    then raise exception 'That promo code has been used up.'; end if;
    v_promo := least(v_sub, coalesce(p.amount, v_sub * p.percent / 100));
    if v_promo > v_discount then
      v_discount := v_promo; v_source := 'promo'; v_promo_id := p.id;
    end if;
  end if;

  insert into public.orders (user_id, subtotal, discount, discount_source, promo_id, delivery_fee, total, lat, lng, landmark, phone, service_date)
  values (p_user, v_sub, v_discount, v_source, v_promo_id, v_fee, v_sub - v_discount + v_fee, p_lat, p_lng, trim(coalesce(p_landmark, '')), v_phone, v_date)
  returning id, code into v_id, v_code;

  insert into public.order_items (order_id, variant_id, name, unit_price, qty, stock_units)
  select v_id, v.id, i.name || ' (' || v.name || ')', v.price, c.qty, v.stock_units
  from jsonb_to_recordset(p_items) as c(variant_id bigint, qty int)
  join public.menu_variants v on v.id = c.variant_id
  join public.menu_items i on i.id = v.menu_item_id;

  return v_code;
end;
$$;

-- Works out the discount by running place_order() and then undoing it,
-- so the preview always follows the same rules as the real order.
create function public.quote_discount(p_user uuid, p_items jsonb, p_promo text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare v_code text; v_discount int;
begin
  v_code := public.place_order(p_user, p_items, 0, 0, '', p_promo);
  select discount into v_discount from public.orders where code = v_code;
  raise exception using errcode = 'CWQTE', message = v_discount::text;
exception when sqlstate 'CWQTE' then
  return sqlerrm::int;
end;
$$;

-- Wraps place_order() without changing it. Raising an error undoes the order and its stock.
create function public.place_order_once(
  p_request uuid, p_expected_total int, p_user uuid, p_items jsonb,
  p_lat double precision, p_lng double precision, p_landmark text, p_promo text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_code text; v_total int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_request::text, 0));
  select code into v_code from public.orders where request_id = p_request and user_id = p_user;
  if found then return v_code; end if;
  v_code := public.place_order(p_user, p_items, p_lat, p_lng, p_landmark, p_promo);
  update public.orders set request_id = p_request where code = v_code returning total into v_total;
  if v_total <> p_expected_total then
    raise exception 'The price has changed. Ask for a new preview.';
  end if;
  return v_code;
end;
$$;

revoke execute on function public.place_order(uuid, jsonb, double precision, double precision, text, text),
  public.quote_discount(uuid, jsonb, text),
  public.place_order_once(uuid, int, uuid, jsonb, double precision, double precision, text, text)
  from public, anon, authenticated;
grant execute on function public.place_order(uuid, jsonb, double precision, double precision, text, text),
  public.quote_discount(uuid, jsonb, text),
  public.place_order_once(uuid, int, uuid, jsonb, double precision, double precision, text, text)
  to service_role;

create function public.set_daily_no()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'paid' and new.daily_no is null then
    insert into public.daily_counters as c (day, last)
    values ((now() at time zone 'Africa/Lagos')::date, 1)
    on conflict (day) do update set last = c.last + 1
    returning c.last into new.daily_no;
  end if;
  return new;
end;
$$;

create trigger orders_daily_no before insert or update on public.orders
for each row execute function public.set_daily_no();

-- Safe to call repeatedly with the same payment.
create function public.mark_order_paid(p_ref text, p_amount numeric)
returns void language plpgsql security definer set search_path = ''
as $$
declare p public.payments; o public.orders;
begin
  select * into p from public.payments where payment_reference = p_ref for update;
  if not found or coalesce(p_amount, 0) <= 0 then return; end if;
  select * into o from public.orders where id = p.order_id for update;
  if p_amount >= o.total - o.credit_used and o.status = 'awaiting_payment' then
    update public.orders set status = 'paid' where id = o.id;
    insert into public.order_events (order_id, from_status, to_status) values (o.id, o.status, 'paid');
    update public.payments set status = 'paid', amount_paid = p_amount where order_id = o.id;
  elsif p.status <> 'paid' then
    -- Short payment, or money for an order that already expired or was cancelled.
    update public.payments set status = 'needs_review', amount_paid = p_amount where order_id = o.id;
  end if;
end;
$$;

create function public.expire_order(p_order bigint)
returns void language plpgsql security definer set search_path = ''
as $$
declare o public.orders; r record;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.status <> 'awaiting_payment' then return; end if;
  if exists (select 1 from public.payments where order_id = o.id and amount_paid > 0) then return; end if;
  for r in
    select v.menu_item_id, sum(i.qty * i.stock_units)::int as units
    from public.order_items i join public.menu_variants v on v.id = i.variant_id
    where i.order_id = o.id group by v.menu_item_id order by v.menu_item_id
  loop
    update public.daily_menu set units_left = units_left + r.units
    where service_date = o.service_date and menu_item_id = r.menu_item_id;
  end loop;
  update public.orders set status = 'expired' where id = o.id;
  insert into public.order_events (order_id, from_status, to_status) values (o.id, o.status, 'expired');
  update public.payments set status = 'expired' where order_id = o.id;
end;
$$;

revoke execute on function public.mark_order_paid(text, numeric), public.expire_order(bigint) from public, anon, authenticated;
grant execute on function public.mark_order_paid(text, numeric), public.expire_order(bigint) to service_role;

-- =====================================================================
-- Fulfilment functions
-- =====================================================================

create function public.advance_order(p_order bigint, p_to text, p_rider uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;
  if ((o.status = 'paid' and p_to = 'preparing') or (o.status = 'preparing' and p_to = 'ready'))
     and public.has_perm('board.prepare') then
    update public.orders set status = p_to where id = o.id;
  elsif o.status = 'ready' and p_to = 'en_route' and public.has_perm('board.dispatch') then
    if not exists (select 1 from public.user_roles u join public.role_permissions p on p.role_id = u.role_id
                   where u.user_id = p_rider and p.permission = 'deliveries.receive') then
      raise exception 'Choose a rider.';
    end if;
    update public.orders set status = p_to, rider_id = p_rider, en_route_at = now() where id = o.id;
  elsif o.user_id = auth.uid() and o.status = 'en_route' and p_to = 'delivered' and public.has_perm('orders.confirm') then
    update public.orders set status = p_to, confirmed_by = 'customer' where id = o.id;
  else
    raise exception 'That step is not allowed.';
  end if;
  insert into public.order_events (order_id, from_status, to_status, actor_id)
  values (o.id, o.status, p_to, auth.uid());
end;
$$;

create function public.auto_confirm()
returns void language sql security definer set search_path = ''
as $$
  with done as (
    update public.orders set status = 'delivered', confirmed_by = 'auto'
    where status = 'en_route' and en_route_at < now() - interval '3 hours'
    returning id
  )
  insert into public.order_events (order_id, from_status, to_status)
  select id, 'en_route', 'delivered' from done;
$$;

create function public.list_riders()
returns table (id uuid, full_name text) language sql security definer set search_path = ''
as $$
  select p.id, p.full_name from public.profiles p
  where public.has_perm('board.dispatch') and exists (
    select 1 from public.user_roles u join public.role_permissions r on r.role_id = u.role_id
    where u.user_id = p.id and r.permission = 'deliveries.receive');
$$;

revoke execute on function public.advance_order(bigint, text, uuid), public.list_riders(), public.auto_confirm() from public, anon;
revoke execute on function public.auto_confirm() from authenticated;
grant execute on function public.advance_order(bigint, text, uuid), public.list_riders() to authenticated;
grant execute on function public.auto_confirm() to service_role;

-- =====================================================================
-- Meal plan and credit functions
-- =====================================================================

-- The first day a plan can start: tomorrow, or the day after from 8 pm in Lagos.
create function public.first_plan_date() returns date
language sql stable set search_path = ''
as $$ select ((now() at time zone 'Africa/Lagos') + interval '4 hours')::date + 1 $$;

-- p_meals: [{"date":"2027-01-04","slot":0,"time":"13:00","items":[variant_id, ...]}]
create function public.create_meal_plan(p_user uuid, p_meals jsonb, p_lat double precision, p_lng double precision, p_landmark text)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_phone text; v_id bigint; v_sub int := 0; v_pct int; v_fee int; v_discount int; v_items jsonb; v_cost int;
  m record;
begin
  select phone into v_phone from public.profiles where id = p_user;
  if v_phone is null then raise exception 'Add your phone number first.'; end if;
  if coalesce(jsonb_array_length(p_meals), 0) not between 1 and 168 then raise exception 'Choose food for your plan.'; end if;

  v_fee := public.delivery_fee_for(p_lat, p_lng);
  select coalesce(max(co.discount_percent), 0) into v_pct from public.companies co
  where co.active and exists (select 1 from public.company_members cm
    where cm.company_id = co.id and cm.user_id = p_user and cm.status = 'approved');

  insert into public.meal_plans (user_id, discount_percent, delivery_fee, lat, lng, landmark, phone)
  values (p_user, v_pct, v_fee, p_lat, p_lng, trim(coalesce(p_landmark, '')), v_phone)
  returning id into v_id;

  for m in select * from jsonb_to_recordset(p_meals) as x(date date, slot int, "time" time, items jsonb) loop
    if m.date < public.first_plan_date() or m.date > public.first_plan_date() + 90 then
      raise exception 'A plan day is too early or too far ahead. Refresh and try again.';
    end if;
    if coalesce(jsonb_array_length(m.items), 0) not between 1 and 10 then raise exception 'Each meal needs 1 to 10 foods.'; end if;

    select jsonb_agg(jsonb_build_object('variant_id', v.id, 'name', i.name || ' (' || v.name || ')',
             'unit_price', v.price, 'stock_units', v.stock_units, 'qty', c.qty)),
           sum(v.price * c.qty)
    into v_items, v_cost
    from (select e::bigint as id, count(*)::int as qty from jsonb_array_elements_text(m.items) e group by 1) c
    join public.menu_variants v on v.id = c.id and v.active
    join public.menu_items i on i.id = v.menu_item_id and i.active and i.on_plan;

    if (select coalesce(sum((x->>'qty')::int), 0) from jsonb_array_elements(v_items) x) <> jsonb_array_length(m.items) then
      raise exception 'A food on your plan is no longer available.';
    end if;
    insert into public.plan_meals (plan_id, meal_date, slot, delivery_time, items)
    values (v_id, m.date, m.slot, m."time", v_items);
    v_sub := v_sub + v_cost;
  end loop;

  v_discount := v_sub * v_pct / 100;
  update public.meal_plans
  set subtotal = v_sub, discount = v_discount, total = v_sub - v_discount + v_fee * jsonb_array_length(p_meals)
  where id = v_id;
  return v_id;
end;
$$;

-- Safe to call repeatedly with the same payment.
create function public.mark_plan_paid(p_ref text, p_amount numeric)
returns void language plpgsql security definer set search_path = ''
as $$
declare p public.plan_payments; m public.meal_plans;
begin
  select * into p from public.plan_payments where payment_reference = p_ref for update;
  if not found or coalesce(p_amount, 0) <= 0 or p.status = 'paid' then return; end if;
  select * into m from public.meal_plans where id = p.plan_id for update;
  -- Short, late for the first day, or for a plan that already expired: an admin must check it.
  if p_amount >= m.total - m.credit_used and m.status = 'awaiting_payment'
     and (select min(meal_date) from public.plan_meals where plan_id = m.id) >= public.first_plan_date() then
    update public.meal_plans set status = 'active' where id = m.id;
    update public.plan_payments set status = 'paid', amount_paid = p_amount where plan_id = m.id;
  else
    update public.plan_payments set status = 'needs_review', amount_paid = p_amount where plan_id = m.id;
  end if;
end;
$$;

create function public.expire_plan(p_plan bigint)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.meal_plans m set status = 'expired'
  where m.id = p_plan and m.status = 'awaiting_payment'
    and not exists (select 1 from public.plan_payments p where p.plan_id = m.id and p.amount_paid > 0);
  if found then update public.plan_payments set status = 'expired' where plan_id = p_plan; end if;
end;
$$;

revoke execute on function public.create_meal_plan(uuid, jsonb, double precision, double precision, text),
  public.mark_plan_paid(text, numeric), public.expire_plan(bigint) from public, anon, authenticated;
grant execute on function public.create_meal_plan(uuid, jsonb, double precision, double precision, text),
  public.mark_plan_paid(text, numeric), public.expire_plan(bigint) to service_role;

-- Turns today's meals on active plans into paid orders and reserves their stock. Safe to run repeatedly.
create function public.create_plan_orders()
returns int language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_id bigint; v_sub int; v_discount int; v_done int := 0;
  m record; r record;
begin
  for m in
    select pm.id, pm.items, pm.delivery_time, p.user_id, p.discount_percent, p.delivery_fee, p.lat, p.lng, p.landmark, p.phone
    from public.plan_meals pm join public.meal_plans p on p.id = pm.plan_id
    where p.status = 'active' and pm.meal_date = v_today and pm.order_id is null and pm.skipped_at is null
    order by pm.delivery_time, pm.id
    for update of pm skip locked
  loop
    begin -- one bad meal must not stop the rest
      select sum((x->>'unit_price')::int * (x->>'qty')::int) into v_sub from jsonb_array_elements(m.items) x;
      v_discount := v_sub * m.discount_percent / 100;

      insert into public.orders (user_id, status, subtotal, discount, discount_source, delivery_fee, total, lat, lng, landmark, phone, service_date, deliver_at)
      values (m.user_id, 'paid', v_sub, v_discount, case when v_discount > 0 then 'company' end, m.delivery_fee,
              v_sub - v_discount + m.delivery_fee, m.lat, m.lng, m.landmark, m.phone, v_today, m.delivery_time)
      returning id into v_id;

      insert into public.order_items (order_id, variant_id, name, unit_price, qty, stock_units)
      select v_id, x.variant_id, x.name, x.unit_price, x.qty, x.stock_units
      from jsonb_to_recordset(m.items) as x(variant_id bigint, name text, unit_price int, qty int, stock_units int);

      -- Plan food is promised, so a low limit drops to zero and does not block the order.
      for r in
        select v.menu_item_id, sum(i.qty * i.stock_units)::int as units
        from public.order_items i join public.menu_variants v on v.id = i.variant_id
        where i.order_id = v_id group by v.menu_item_id order by v.menu_item_id
      loop
        update public.daily_menu set units_left = greatest(0, units_left - r.units)
        where service_date = v_today and menu_item_id = r.menu_item_id and units_left is not null;
      end loop;

      update public.plan_meals set order_id = v_id where id = m.id;
      v_done := v_done + 1;
    exception when others then
      raise warning 'Plan meal % failed: %', m.id, sqlerrm;
    end;
  end loop;
  return v_done;
end;
$$;
revoke execute on function public.create_plan_orders() from public, anon, authenticated;
grant execute on function public.create_plan_orders() to service_role;

-- Marks a meal that has no order yet as skipped, and returns what it cost as credit.
create function public.credit_meal(p_meal bigint, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare m record; v_sub int;
begin
  select pm.items, p.user_id, p.discount_percent, p.delivery_fee into m
  from public.plan_meals pm join public.meal_plans p on p.id = pm.plan_id
  where pm.id = p_meal and p.status = 'active' and pm.order_id is null and pm.skipped_at is null
  for update of pm;
  if not found then return; end if;
  select sum((x->>'unit_price')::int * (x->>'qty')::int) into v_sub from jsonb_array_elements(m.items) x;
  update public.plan_meals set skipped_at = now() where id = p_meal;
  insert into public.credits (user_id, amount, reason, plan_meal_id)
  values (m.user_id, v_sub - v_sub * m.discount_percent / 100 + m.delivery_fee, p_reason, p_meal);
end;
$$;

create function public.skip_meals(p_user uuid, p_meals bigint[])
returns void language plpgsql security definer set search_path = ''
as $$
declare v_id bigint;
begin
  if exists (select 1 from unnest(p_meals) as u(id)
    left join public.plan_meals pm on pm.id = u.id
    left join public.meal_plans p on p.id = pm.plan_id and p.user_id = p_user
    where p.id is null or pm.meal_date < public.first_plan_date())
  then raise exception 'It is too late to skip this meal.'; end if;
  foreach v_id in array p_meals loop perform public.credit_meal(v_id, 'Skipped meal'); end loop;
end;
$$;

-- The kitchen cannot deliver: credit every plan meal on that day.
create function public.cancel_plan_day(p_date date)
returns void language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  for r in select id from public.plan_meals where meal_date = p_date and order_id is null loop
    perform public.credit_meal(r.id, 'Kitchen could not deliver');
  end loop;
  -- Meals already on the board are cancelled; the trigger below credits them.
  for r in
    select o.id, o.status from public.orders o join public.plan_meals pm on pm.order_id = o.id
    where pm.meal_date = p_date and o.status in ('paid', 'preparing', 'ready') for update of o
  loop
    update public.orders set status = 'cancelled' where id = r.id;
    insert into public.order_events (order_id, from_status, to_status) values (r.id, r.status, 'cancelled');
  end loop;
end;
$$;

create function public.credit_cancelled_order()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_meal bigint;
begin
  if new.status in ('expired', 'cancelled') and old.status not in ('expired', 'cancelled') then
    if new.deliver_at is not null then
      update public.plan_meals set skipped_at = now() where order_id = new.id returning id into v_meal;
      insert into public.credits (user_id, amount, reason, plan_meal_id)
      values (new.user_id, new.total, 'Cancelled plan meal', v_meal) on conflict (plan_meal_id) do nothing;
    elsif new.credit_used > 0 then
      insert into public.credits (user_id, amount, reason) values (new.user_id, new.credit_used, 'Order ' || new.code || ' not completed');
    end if;
  end if;
  return new;
end;
$$;
create trigger orders_credit after update of status on public.orders
for each row execute function public.credit_cancelled_order();

create function public.credit_expired_plan()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status in ('expired', 'cancelled') and old.status = 'awaiting_payment' and new.credit_used > 0 then
    insert into public.credits (user_id, amount, reason) values (new.user_id, new.credit_used, 'Plan ' || new.code || ' not paid');
  end if;
  return new;
end;
$$;
create trigger plans_credit after update of status on public.meal_plans
for each row execute function public.credit_expired_plan();

-- Spends credit on an unpaid order or plan once, and returns what is left to transfer.
create function public.apply_credit(p_kind text, p_id bigint)
returns int language plpgsql security definer set search_path = ''
as $$
declare v_user uuid; v_total int; v_used int; v_status text; v_balance int;
begin
  if p_kind = 'order' then
    select user_id, total, credit_used, status into v_user, v_total, v_used, v_status from public.orders where id = p_id for update;
  else
    select user_id, total, credit_used, status into v_user, v_total, v_used, v_status from public.meal_plans where id = p_id for update;
  end if;
  if v_status <> 'awaiting_payment' or v_used > 0 then return v_total - v_used; end if;

  perform 1 from public.profiles where id = v_user for update; -- stops spending the same credit twice
  select coalesce(sum(amount), 0) into v_balance from public.credits where user_id = v_user;
  v_used := greatest(0, least(v_balance, v_total));
  -- Leave at least ₦100 to transfer, unless credit covers everything.
  if v_total - v_used between 1 and 99 then v_used := greatest(0, v_total - 100); end if;
  if v_used = 0 then return v_total; end if;

  insert into public.credits (user_id, amount, reason) values (v_user, -v_used, 'Used on ' || p_kind);
  if p_kind = 'order' then
    update public.orders set credit_used = v_used, status = case when v_used = v_total then 'paid' else status end where id = p_id;
    if v_used = v_total then
      insert into public.order_events (order_id, from_status, to_status) values (p_id, 'awaiting_payment', 'paid');
    end if;
  else
    update public.meal_plans set credit_used = v_used, status = case when v_used = v_total then 'active' else status end where id = p_id;
  end if;
  return v_total - v_used;
end;
$$;

revoke execute on function public.credit_meal(bigint, text), public.skip_meals(uuid, bigint[]),
  public.cancel_plan_day(date), public.apply_credit(text, bigint) from public, anon, authenticated;
grant execute on function public.skip_meals(uuid, bigint[]), public.cancel_plan_day(date), public.apply_credit(text, bigint) to service_role;

-- =====================================================================
-- Row level security and grants
-- =====================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','roles','role_permissions','user_roles','categories','menu_items','menu_variants','daily_menu',
    'settings','addresses','companies','company_members','company_allowlist','promo_codes','orders',
    'order_items','order_events','payments','daily_counters','meal_plans','plan_meals','plan_payments',
    'credits','mcp_rate'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant all on public.profiles, public.roles, public.role_permissions, public.user_roles,
  public.categories, public.menu_items, public.menu_variants, public.daily_menu, public.settings,
  public.addresses, public.companies, public.company_members, public.company_allowlist, public.promo_codes,
  public.orders, public.order_items, public.order_events, public.payments,
  public.meal_plans, public.plan_meals, public.plan_payments, public.credits to service_role;

grant select on public.profiles, public.categories, public.menu_items, public.menu_variants,
  public.daily_menu, public.settings, public.orders, public.order_items, public.payments,
  public.companies, public.meal_plans, public.plan_meals, public.plan_payments, public.credits to authenticated;

grant update (full_name, phone, username, avatar_path) on public.profiles to authenticated;
grant insert, update, delete on public.categories, public.menu_items, public.menu_variants, public.settings to authenticated;
grant insert, update on public.daily_menu to authenticated;
grant select, insert, delete on public.addresses to authenticated;
grant select, insert on public.company_members to authenticated;

-- profiles
create policy "read own or with users.view" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.has_perm('users.view'));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- catalogue
create policy "read" on public.categories for select to authenticated using (true);
create policy "read" on public.menu_items for select to authenticated using (true);
create policy "read" on public.menu_variants for select to authenticated using (true);
create policy "read" on public.daily_menu for select to authenticated using (true);
create policy "read" on public.settings for select to authenticated using (true);
create policy "manage categories" on public.categories for all to authenticated
  using (public.has_perm('menu_admin.categories')) with check (public.has_perm('menu_admin.categories'));
create policy "manage items" on public.menu_items for all to authenticated
  using (public.has_perm('menu_admin.items')) with check (public.has_perm('menu_admin.items'));
create policy "manage sizes" on public.menu_variants for all to authenticated
  using (public.has_perm('menu_admin.items')) with check (public.has_perm('menu_admin.items'));
create policy "manage delivery" on public.settings for all to authenticated
  using (public.has_perm('delivery.edit')) with check (public.has_perm('delivery.edit'));
create policy "kitchen write" on public.daily_menu for all to authenticated
  using (public.has_perm('kitchen.menu')) with check (public.has_perm('kitchen.menu'));

-- addresses, companies
create policy "own" on public.addresses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "active" on public.companies for select to authenticated using (active);
create policy "read own" on public.company_members for select to authenticated using (user_id = auth.uid());
create policy "claim own" on public.company_members for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and public.has_perm('profile.discount'));

-- orders and payments
create policy "read own or staff" on public.orders for select to authenticated
  using (
    user_id = (select auth.uid())
    or (status in ('paid', 'preparing', 'ready', 'en_route') and public.has_perm('board.view'))
    or (status = 'delivered' and public.has_perm('board.completed'))
    or (rider_id is not null and public.has_perm('deliveries.view_all'))
  );
create policy "rider reads assigned" on public.orders for select to authenticated
  using (
    rider_id = (select auth.uid())
    and ((status = 'en_route' and public.has_perm('deliveries.view'))
      or (status = 'delivered' and public.has_perm('deliveries.history')))
  );
create policy "read via order" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "read via order" on public.payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- meal plans and credit
create policy "read own" on public.meal_plans for select to authenticated using (user_id = auth.uid());
create policy "read via plan" on public.plan_meals for select to authenticated
  using (exists (select 1 from public.meal_plans p where p.id = plan_id));
create policy "read via plan" on public.plan_payments for select to authenticated
  using (exists (select 1 from public.meal_plans p where p.id = plan_id));
create policy "read own" on public.credits for select to authenticated using (user_id = auth.uid());

-- =====================================================================
-- Storage
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('menu', 'menu', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "manage menu photos" on storage.objects for all to authenticated
  using (bucket_id = 'menu' and public.has_perm('menu_admin.items'))
  with check (bucket_id = 'menu' and public.has_perm('menu_admin.items'));

-- Each user can change only the files in their own folder.
create policy "users manage own avatar" on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Connected apps
-- =====================================================================

-- Tokens held by connected apps carry a client_id claim. They may only do what the MCP tools need:
-- kitchen stock (daily_menu) and the functions already granted. All other direct writes are refused.
do $$
declare t text;
begin
  foreach t in array array['public.profiles', 'public.categories', 'public.menu_items', 'public.menu_variants',
    'public.settings', 'public.addresses', 'public.company_members', 'storage.objects'] loop
    execute format($p$create policy "no app insert" on %s as restrictive for insert to authenticated
      with check ((auth.jwt() ->> 'client_id') is null)$p$, t);
    execute format($p$create policy "no app update" on %s as restrictive for update to authenticated
      using ((auth.jwt() ->> 'client_id') is null)$p$, t);
    execute format($p$create policy "no app delete" on %s as restrictive for delete to authenticated
      using ((auth.jwt() ->> 'client_id') is null)$p$, t);
  end loop;
end $$;

create policy "no app delete" on public.daily_menu as restrictive for delete to authenticated
  using ((auth.jwt() ->> 'client_id') is null);

-- =====================================================================
-- Realtime and scheduled jobs
-- =====================================================================

alter publication supabase_realtime add table public.daily_menu, public.settings, public.orders;

-- Every 30 minutes from 05:00 to 23:30 in Lagos (pg_cron uses UTC).
create extension if not exists pg_cron;
select cron.schedule('plan-orders', '*/30 4-22 * * *', 'select public.create_plan_orders()');
