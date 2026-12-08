-- =====================================================================
-- TrustedAccounts: Trust Coins (manual crypto fulfilment)
-- Users pay Naira through the normal checkout; the admin sends the real
-- token from their phone and marks the order fulfilled.
-- Safe to re-run (idempotent).
-- =====================================================================

create table if not exists public.trust_coin_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  coin_type text not null check (coin_type in ('USDT', 'USDC', 'BTC', 'ETH')),
  amount numeric not null check (amount > 0),
  wallet_address text not null,
  amount_kobo integer not null check (amount_kobo >= 0),
  currency text not null default 'NGN',
  payment_method text,
  payment_reference text unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'processing', 'completed', 'failed', 'cancelled')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trust_coin_orders_user_idx on public.trust_coin_orders(user_id);
create index if not exists trust_coin_orders_status_idx on public.trust_coin_orders(status);
create index if not exists trust_coin_orders_reference_idx on public.trust_coin_orders(payment_reference);

alter table public.trust_coin_orders enable row level security;

-- Users can read their own orders
drop policy if exists "users can read own trust coin orders" on public.trust_coin_orders;
create policy "users can read own trust coin orders"
on public.trust_coin_orders for select
to authenticated
using (user_id = auth.uid());

-- Users can create their own pending orders
drop policy if exists "users can create own trust coin orders" on public.trust_coin_orders;
create policy "users can create own trust coin orders"
on public.trust_coin_orders for insert
to authenticated
with check (user_id = auth.uid() and status = 'pending');

-- Admins can read and update all orders
drop policy if exists "admins can read all trust coin orders" on public.trust_coin_orders;
create policy "admins can read all trust coin orders"
on public.trust_coin_orders for select
to authenticated
using (exists (
  select 1 from public.profiles
  where id = auth.uid() and role = 'admin'
));

drop policy if exists "admins can update trust coin orders" on public.trust_coin_orders;
create policy "admins can update trust coin orders"
on public.trust_coin_orders for update
to authenticated
using (exists (
  select 1 from public.profiles
  where id = auth.uid() and role = 'admin'
))
with check (exists (
  select 1 from public.profiles
  where id = auth.uid() and role = 'admin'
));

-- Buys Trust Coins with wallet balance: debit and order happen atomically.
-- p_amount_kobo is computed server-side from the pricing rules; the wallet
-- is debited and the order is created already paid so the admin can fulfil.
create or replace function public.purchase_trust_coin_with_wallet(
  p_user uuid,
  p_coin_type text,
  p_amount numeric,
  p_wallet_address text,
  p_amount_kobo integer,
  p_reference text
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_order uuid;
begin
  if p_amount_kobo is null or p_amount_kobo <= 0 then
    raise exception 'INVALID_PRICE';
  end if;

  -- Raises INSUFFICIENT_FUNDS via wallet_apply when the balance is too low.
  perform public.wallet_apply(p_user, -p_amount_kobo);

  insert into public.trust_coin_orders (
    user_id, coin_type, amount, wallet_address, amount_kobo, currency,
    payment_method, payment_reference, status
  )
  values (
    p_user, upper(p_coin_type), p_amount, p_wallet_address, p_amount_kobo, 'NGN',
    'wallet', p_reference, 'paid'
  )
  returning id into v_order;

  return jsonb_build_object('order_id', v_order, 'amount', p_amount_kobo);
end;
$$;

revoke all on function public.purchase_trust_coin_with_wallet(uuid, text, numeric, text, integer, text) from public, anon, authenticated;
grant execute on function public.purchase_trust_coin_with_wallet(uuid, text, numeric, text, integer, text) to service_role;

-- updated_at trigger
create or replace function public.update_trust_coin_orders_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists update_trust_coin_orders_updated_at_trigger on public.trust_coin_orders;
create trigger update_trust_coin_orders_updated_at_trigger
before update on public.trust_coin_orders
for each row execute function public.update_trust_coin_orders_updated_at();
