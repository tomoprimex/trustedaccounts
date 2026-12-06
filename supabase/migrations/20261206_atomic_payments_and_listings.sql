-- =====================================================================
-- TrustedAccounts: atomic money movement + listing review
-- Run once in Supabase → SQL Editor BEFORE deploying the matching code.
-- Safe to re-run (idempotent).
--
--  1. Wallet credits/debits, deposit completion, order fulfilment and wallet
--     purchases now run inside single Postgres transactions, so a crash or
--     network error can never take money without delivering (or vice versa),
--     and one account can never be sold twice.
--  2. Columns the app already writes but the database was missing
--     (purchases.ercas_reference, profiles.phone / avatar_url).
--  3. Real columns for listing attributes (account type, country, HOT flag,
--     review note) instead of text stuffed into the description.
-- =====================================================================

-- ---------- 2. missing columns ----------
alter table public.purchases add column if not exists ercas_reference text;
create index if not exists purchases_ercas_reference_idx on public.purchases(ercas_reference);
create index if not exists purchases_paystack_reference_idx on public.purchases(paystack_reference);

alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists avatar_url text;

-- ---------- 3. listing attributes ----------
alter table public.accounts add column if not exists account_type text;
alter table public.accounts add column if not exists country text;
alter table public.accounts add column if not exists is_hot boolean not null default false;
alter table public.accounts add column if not exists review_note text;
alter table public.accounts add column if not exists reviewed_at timestamptz;

-- Older listings stored "Type: x" / "Country: y" lines in the description: move them into the columns.
update public.accounts
set account_type = coalesce(account_type, lower(substring(description from 'Type: ([A-Za-z]+)'))),
    country      = coalesce(country,      lower(substring(description from 'Country: ([A-Za-z]+)'))),
    description  = nullif(btrim(regexp_replace(description, '\n?(Type|Country): [^\n]*', '', 'g'), E' \n'), '')
where description ~ '(Type|Country): ';

-- Rebuild the public marketplace view so it picks up the new columns (still no secrets).
do $$
declare
  cols text;
begin
  select string_agg(format('a.%I', column_name), ', ' order by ordinal_position)
    into cols
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'accounts'
    and column_name not in ('email', 'password', 'phone', 'seller_id', 'review_note', 'reviewed_at')
    and column_name !~* '(password|secret|token|cookie|backup|recovery|2fa|two_fa|otp|session)';

  execute 'drop view if exists public.marketplace_accounts';
  execute format(
    $v$create view public.marketplace_accounts as
       select %s,
              case when a.email like '%%@%%'
                   then left(a.email, 2) || '•••@' || split_part(a.email, '@', 2)
              end as email_hint
       from public.accounts a
       where a.status = 'available'$v$,
    cols
  );
end $$;

grant select on public.marketplace_accounts to anon, authenticated;

-- ---------- 1. atomic money movement ----------

-- Adds p_delta (may be negative) to a user's wallet. Raises INSUFFICIENT_FUNDS instead of going below zero.
create or replace function public.wallet_apply(p_user uuid, p_delta integer)
returns integer
language plpgsql
set search_path = public
as $$
declare
  new_balance integer;
begin
  if p_delta >= 0 then
    insert into public.wallets (user_id, balance_cents, currency)
    values (p_user, p_delta, 'NGN')
    on conflict (user_id) do update set balance_cents = public.wallets.balance_cents + excluded.balance_cents
    returning balance_cents into new_balance;
  else
    update public.wallets
       set balance_cents = balance_cents + p_delta
     where user_id = p_user and balance_cents + p_delta >= 0
    returning balance_cents into new_balance;
    if new_balance is null then
      raise exception 'INSUFFICIENT_FUNDS';
    end if;
  end if;

  -- Mirror column kept for older UI; wallets is the source of truth.
  update public.profiles set wallet_balance_cents = new_balance where id = p_user;
  return new_balance;
end;
$$;

-- Marks a deposit completed and credits the wallet in the same transaction.
create or replace function public.complete_deposit(p_deposit uuid, p_paid integer)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  d public.deposits%rowtype;
begin
  select * into d from public.deposits where id = p_deposit for update;
  if not found then
    return jsonb_build_object('status', 'failed', 'message', 'Deposit not found');
  end if;
  if d.status = 'completed' then
    return jsonb_build_object('status', 'success', 'amount', d.amount_cents);
  end if;
  if p_paid < d.amount_cents then
    update public.deposits set status = 'failed' where id = d.id and status = 'pending';
    return jsonb_build_object('status', 'failed', 'message', 'Amount paid is less than the deposit amount');
  end if;

  update public.deposits set status = 'completed' where id = d.id;
  perform public.wallet_apply(d.user_id, d.amount_cents);
  return jsonb_build_object('status', 'success', 'amount', d.amount_cents);
end;
$$;

-- Fulfils a paid order: marks the account sold, or credits the wallet if it is no longer available.
create or replace function public.fulfill_order(p_order uuid, p_paid integer)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  o public.orders%rowtype;
  a public.accounts%rowtype;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then
    return jsonb_build_object('status', 'failed', 'message', 'Order not found');
  end if;
  if o.status = 'completed' then
    return jsonb_build_object('status', 'success', 'amount', o.amount_cents);
  end if;
  if o.status = 'refunded' then
    return jsonb_build_object('status', 'refunded', 'amount', o.amount_cents);
  end if;
  -- 'failed' can still be fulfilled if the gateway later confirms payment;
  -- 'processing' covers orders left half-done by the previous code.
  if o.status not in ('pending', 'failed', 'processing') then
    return jsonb_build_object('status', 'pending');
  end if;
  if p_paid < o.amount_cents then
    update public.orders set status = 'failed', notes = 'Underpaid' where id = o.id and status = 'pending';
    return jsonb_build_object('status', 'failed', 'message', 'Amount paid is less than the order amount');
  end if;

  select * into a from public.accounts where id = o.account_id for update;
  if not found or a.status <> 'available' then
    -- Someone else bought it first: never lose the customer's money.
    perform public.wallet_apply(o.customer_id, o.amount_cents);
    update public.orders
       set status = 'refunded',
           notes = 'Account was no longer available when payment was confirmed. Amount credited to wallet.'
     where id = o.id;
    return jsonb_build_object('status', 'refunded', 'amount', o.amount_cents);
  end if;

  update public.accounts set status = 'sold' where id = a.id;
  update public.orders set status = 'completed', delivery_status = 'delivered' where id = o.id;
  insert into public.revenue (order_id, amount_cents, currency, platform, date)
  select o.id, o.amount_cents, 'NGN', a.platform, current_date
  where not exists (select 1 from public.revenue r where r.order_id = o.id);
  return jsonb_build_object('status', 'success', 'amount', o.amount_cents);
end;
$$;

-- Buys an account with wallet balance: debit, order, sale and revenue all succeed or none do.
create or replace function public.purchase_with_wallet(
  p_user uuid,
  p_account uuid,
  p_order_number text,
  p_reference text
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  a public.accounts%rowtype;
  v_order uuid;
begin
  select * into a from public.accounts where id = p_account for update;
  if not found then
    raise exception 'ACCOUNT_NOT_FOUND';
  end if;
  if a.status <> 'available' then
    raise exception 'ACCOUNT_UNAVAILABLE';
  end if;
  if coalesce(a.price_cents, 0) <= 0 then
    raise exception 'INVALID_PRICE';
  end if;

  perform public.wallet_apply(p_user, -a.price_cents);

  insert into public.orders (
    order_number, customer_id, account_id, amount_cents, currency,
    status, delivery_status, payment_method, payment_reference
  )
  values (
    p_order_number, p_user, a.id, a.price_cents, 'NGN',
    'completed', 'delivered', 'wallet', p_reference
  )
  returning id into v_order;

  update public.accounts set status = 'sold' where id = a.id;
  insert into public.revenue (order_id, amount_cents, currency, platform, date)
  values (v_order, a.price_cents, 'NGN', a.platform, current_date);

  return jsonb_build_object('order_id', v_order, 'amount', a.price_cents);
end;
$$;

-- These move money: only the server (service role) may call them, never the browser.
revoke all on function public.wallet_apply(uuid, integer) from public, anon, authenticated;
revoke all on function public.complete_deposit(uuid, integer) from public, anon, authenticated;
revoke all on function public.fulfill_order(uuid, integer) from public, anon, authenticated;
revoke all on function public.purchase_with_wallet(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.wallet_apply(uuid, integer) to service_role;
grant execute on function public.complete_deposit(uuid, integer) to service_role;
grant execute on function public.fulfill_order(uuid, integer) to service_role;
grant execute on function public.purchase_with_wallet(uuid, uuid, text, text) to service_role;

-- Make PostgREST see the new functions and columns immediately.
notify pgrst, 'reload schema';
