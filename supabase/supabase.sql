-- ===========================================================================
-- FlashForge — complete Supabase database setup (single file)
--
-- HOW TO RUN: Supabase Dashboard → SQL Editor → New query → paste this whole
-- file → Run.
--
-- SAFE TO RE-RUN. Re-running adds anything new (tables, policies), re-applies
-- triggers and policies, and rebuilds the curated STRATEGY TEMPLATES section at
-- the end of this file. It never drops or deletes user data (accounts,
-- strategies, simulations, executions, wallet links).
-- ===========================================================================
--
-- Security model
--   * Every table has Row Level Security enabled.
--   * Users may read their own rows. They may write ONLY user-authored data
--     (profiles, preferences, strategies).
--   * Data that must be trustworthy — simulations, executions, execution
--     events, wallet links, SIWE nonces — is written exclusively by the
--     Next.js server using the secret/service-role key AFTER it has verified the
--     data (on-chain receipt, signature, live quotes). No INSERT/UPDATE policies
--     exist for those tables, so the anon/authenticated roles cannot forge them.
--   * Strategy templates (end of file) are read-only for signed-in users.
--   * Financial and token amounts are stored as base-10 integer strings
--     (token base units) to avoid any floating-point or JSON-number precision loss.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers & domains
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
begin
  -- Supported chain allowlist, enforced in the database as well as in app code.
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'supported_chain_id') then
    create domain public.supported_chain_id as integer check (value in (1, 137, 56, 42161));
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'evm_address') then
    create domain public.evm_address as text check (value ~ '^0x[0-9a-f]{40}$');   -- stored lower-case
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'uint_string') then
    create domain public.uint_string as text check (value ~ '^[0-9]{1,78}$');       -- uint256 in base units
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname = 'int_string') then
    create domain public.int_string as text check (value ~ '^-?[0-9]{1,78}$');     -- signed amount in base units
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles & preferences
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  default_chain_id public.supported_chain_id not null default 1,
  slippage_bps integer not null default 50 check (slippage_bps between 1 and 500),
  min_profit_bps integer not null default 0 check (min_profit_bps between 0 and 1000),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists user_preferences_updated_at on public.user_preferences;
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- Create profile + preferences rows automatically for new auth users.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: users who signed up before this file was (re-)run.
insert into public.profiles (id) select id from auth.users on conflict do nothing;
insert into public.user_preferences (user_id) select id from auth.users on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Administrators (server-managed only; no client policies)
-- ---------------------------------------------------------------------------
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Wallet linking (Sign-In with Ethereum / EIP-4361)
-- ---------------------------------------------------------------------------
create table if not exists public.siwe_nonces (
  nonce text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  address public.evm_address not null,
  chain_id public.supported_chain_id not null,
  message text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
-- Nonce length rule (re-applied on every run; 16–128 alphanumeric characters).
alter table public.siwe_nonces drop constraint if exists siwe_nonces_nonce_check;
alter table public.siwe_nonces add constraint siwe_nonces_nonce_check
  check (char_length(nonce) between 16 and 128 and nonce ~ '^[A-Za-z0-9]+$');
create index if not exists siwe_nonces_user_idx on public.siwe_nonces (user_id, created_at desc);

create table if not exists public.wallet_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  address public.evm_address not null,
  verified_chain_id public.supported_chain_id not null,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, address)
);
create index if not exists wallet_links_address_idx on public.wallet_links (address);

-- ---------------------------------------------------------------------------
-- Strategies (user-authored)
-- ---------------------------------------------------------------------------
create table if not exists public.saved_strategies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  chain_id public.supported_chain_id not null,
  asset_address public.evm_address not null,
  asset_symbol text not null check (char_length(asset_symbol) between 1 and 16),
  asset_decimals smallint not null check (asset_decimals between 0 and 36),
  intermediate_address public.evm_address not null,
  intermediate_symbol text not null check (char_length(intermediate_symbol) between 1 and 16),
  intermediate_decimals smallint not null check (intermediate_decimals between 0 and 36),
  amount_raw public.uint_string not null,
  leg1_dex text not null check (leg1_dex in ('uniswap-v3', 'pancakeswap-v3', 'sushiswap-v2', 'pancakeswap-v2')),
  leg1_fee integer not null check (leg1_fee between 0 and 1000000),
  leg2_dex text not null check (leg2_dex in ('uniswap-v3', 'pancakeswap-v3', 'sushiswap-v2', 'pancakeswap-v2')),
  leg2_fee integer not null check (leg2_fee between 0 and 1000000),
  slippage_bps integer not null check (slippage_bps between 1 and 500),
  min_profit_raw public.uint_string not null default '0',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (asset_address <> intermediate_address)
);
create index if not exists saved_strategies_user_idx on public.saved_strategies (user_id, updated_at desc);
drop trigger if exists saved_strategies_updated_at on public.saved_strategies;
create trigger saved_strategies_updated_at before update on public.saved_strategies
  for each row execute function public.set_updated_at();

-- Simulation results (server-written only)
create table if not exists public.strategy_simulations (
  id uuid primary key default gen_random_uuid(),
  strategy_id uuid not null references public.saved_strategies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  chain_id public.supported_chain_id not null,
  block_number public.uint_string,
  outcome text not null check (outcome in ('profitable', 'unprofitable', 'unavailable', 'error')),
  method text not null check (method in ('quote', 'eth_call')),
  net_profit_raw public.int_string,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists strategy_simulations_strategy_idx on public.strategy_simulations (strategy_id, created_at desc);
create index if not exists strategy_simulations_user_idx on public.strategy_simulations (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Executions (server-written only; status derived from on-chain receipts)
-- ---------------------------------------------------------------------------
create table if not exists public.executions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  strategy_id uuid references public.saved_strategies (id) on delete set null,
  strategy_name text not null,
  chain_id public.supported_chain_id not null,
  receiver_address public.evm_address not null,
  wallet_address public.evm_address not null,
  status text not null default 'prepared'
    check (status in ('prepared', 'submitted', 'confirmed', 'reverted', 'failed', 'expired')),
  calldata_hash text not null check (calldata_hash ~ '^0x[0-9a-f]{64}$'),
  tx_hash text unique check (tx_hash is null or tx_hash ~ '^0x[0-9a-f]{64}$'),
  asset_address public.evm_address not null,
  asset_symbol text not null,
  asset_decimals smallint not null,
  intermediate_symbol text not null,
  amount_raw public.uint_string not null,
  estimated_net_profit_raw public.int_string,
  realized_profit_raw public.int_string,
  block_number public.uint_string,
  gas_used public.uint_string,
  effective_gas_price public.uint_string,
  gas_cost_wei public.uint_string,
  failure_reason text,
  strategy_snapshot jsonb not null,
  estimate jsonb not null,
  expires_at timestamptz not null,
  submitted_at timestamptz,
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists executions_user_idx on public.executions (user_id, created_at desc);
create index if not exists executions_strategy_idx on public.executions (strategy_id, created_at desc);
create index if not exists executions_status_idx on public.executions (status) where status in ('prepared', 'submitted');
drop trigger if exists executions_updated_at on public.executions;
create trigger executions_updated_at before update on public.executions
  for each row execute function public.set_updated_at();

create table if not exists public.execution_events (
  id bigint generated always as identity primary key,
  execution_id uuid not null references public.executions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('prepared', 'submitted', 'confirmed', 'reverted', 'failed', 'expired', 'log', 'verification')),
  message text not null,
  data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists execution_events_execution_idx on public.execution_events (execution_id, created_at);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.app_admins enable row level security;
alter table public.siwe_nonces enable row level security;
alter table public.wallet_links enable row level security;
alter table public.saved_strategies enable row level security;
alter table public.strategy_simulations enable row level security;
alter table public.executions enable row level security;
alter table public.execution_events enable row level security;

-- profiles: owner read/update
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- preferences: owner read/insert/update
drop policy if exists "prefs_select_own" on public.user_preferences;
create policy "prefs_select_own" on public.user_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "prefs_insert_own" on public.user_preferences;
create policy "prefs_insert_own" on public.user_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "prefs_update_own" on public.user_preferences;
create policy "prefs_update_own" on public.user_preferences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- strategies: full owner CRUD
drop policy if exists "strategies_select_own" on public.saved_strategies;
create policy "strategies_select_own" on public.saved_strategies
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "strategies_insert_own" on public.saved_strategies;
create policy "strategies_insert_own" on public.saved_strategies
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "strategies_update_own" on public.saved_strategies;
create policy "strategies_update_own" on public.saved_strategies
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "strategies_delete_own" on public.saved_strategies;
create policy "strategies_delete_own" on public.saved_strategies
  for delete to authenticated using ((select auth.uid()) = user_id);

-- server-verified data: owner read-only (writes via secret key only)
drop policy if exists "wallet_links_select_own" on public.wallet_links;
create policy "wallet_links_select_own" on public.wallet_links
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "wallet_links_delete_own" on public.wallet_links;
create policy "wallet_links_delete_own" on public.wallet_links
  for delete to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "simulations_select_own" on public.strategy_simulations;
create policy "simulations_select_own" on public.strategy_simulations
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "executions_select_own" on public.executions;
create policy "executions_select_own" on public.executions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "execution_events_select_own" on public.execution_events;
create policy "execution_events_select_own" on public.execution_events
  for select to authenticated using ((select auth.uid()) = user_id);

-- app_admins & siwe_nonces: no policies => inaccessible to anon/authenticated.

-- Defense in depth: the anon role never needs table access.
revoke all on all tables in schema public from anon;

-- ===========================================================================
-- STRATEGY TEMPLATES (curated starting points, read-only for users)
-- ===========================================================================
-- How templates work
--   * A TEMPLATE is a network-independent strategy pattern (e.g. "Stablecoin loop").
--   * Each template has one VARIANT per network it supports. A variant names
--     tokens by SYMBOL (e.g. 'USDC'); the app resolves the symbol to the
--     verified token address/decimals for that network (src/config/tokens.ts).
--     No addresses live here, so templates stay valid across networks.
--   * In the builder, switching network while a template is applied loads that
--     network's variant automatically.
--   * Templates are shown on every network that has a variant. A network is
--     "execution ready" once you deploy the FlashForge receiver there and set
--     FLASHFORGE_RECEIVER_<NETWORK> — no change to this file is needed.
--   * Variants that do not match the app configuration (unknown symbol, DEX not
--     on that network, invalid fee tier) are hidden by the app, never guessed.
--
-- Editing
--   * This section is CURATED CONTENT and is rebuilt on every run of this file
--     (tables are dropped and recreated — they hold no user data). Edit the rows
--     below and re-run. Saved user strategies are separate and never touched.
--   * Templates are starting points, NOT profit promises. Routes were chosen from
--     live scans (Oct 2026) as the smallest-loss route per pair; at that time all
--     were still unprofitable after the Aave premium and gas.
--
-- ---------------------------------------------------------------------------
-- strategy_templates — one row per strategy pattern
-- ---------------------------------------------------------------------------
--   id          Unique slug (lowercase letters, digits, dashes). Used in URLs.
--   name        Title shown on the template card.
--   summary     One-line description (max 200 chars).
--   rationale   Why the pattern is set up this way (max 600 chars).
--   category    'stablecoin' : two dollar-pegged tokens. Smallest price risk,
--                              tiniest spreads, lowest fee tiers.
--               'blue-chip'  : major assets (WETH, WBTC, WBNB, WPOL) vs. each
--                              other or stables. Larger spreads, more volatility.
--               'cross-dex'  : same pair on two different exchanges.
--   risk_level  'lower' | 'medium' | 'higher' — label only, shown to users.
--   sort_order  Lower numbers appear first.
--   active      false hides the template without deleting it.
-- ---------------------------------------------------------------------------
-- strategy_template_variants — one row per (template, network)
-- ---------------------------------------------------------------------------
--   chain_id            1 Ethereum · 137 Polygon · 56 BNB Chain · 42161 Arbitrum.
--   asset_symbol        Token borrowed from Aave and returned (profit is paid
--                       in it). Must be an Aave flash-loan-enabled reserve on
--                       that network, e.g. Polygon: WPOL WETH USDC USDT DAI WBTC.
--   intermediate_symbol Token held between the two swaps. Pick one with deep
--                       pools against the asset on BOTH legs.
--   amount              Loan size in whole tokens ('5000' = 5,000 USDC).
--                       Higher → profit scales with size, but price impact grows
--                       faster and the premium grows linearly. Lower → gas
--                       (fixed per tx) eats a bigger share. Keep it well below
--                       ~1–2% of the pools' liquidity.
--   leg1_dex / leg2_dex 'uniswap-v3' | 'pancakeswap-v3' | 'sushiswap-v2' |
--                       'pancakeswap-v2' (only DEXes configured on that network).
--                       Same DEX twice = spread between fee tiers; two DEXes =
--                       spread between exchanges.
--   leg1_fee / leg2_fee Pool fee in hundredths of a bip: 100 = 0.01%,
--                       500 = 0.05%, 3000 = 0.3%, 10000 = 1%
--                       (PancakeSwap V3 uses 2500 = 0.25% instead of 3000).
--                       Use 0 for V2 DEXes (their fee is fixed).
--                       Lower fee → cheaper swap, but the pool may be thinner.
--                       Stable pairs: 100. Major pairs: 500. Others: 3000.
--   slippage_bps        Max allowed shortfall per leg vs. the quote, in basis
--                       points (10 = 0.1%, 50 = 0.5%, max 500 = 5%).
--                       Higher → fills more often but accepts worse prices and
--                       more MEV exposure. Lower → protects price, reverts more
--                       often (gas lost). Stables: 5–10. Majors: 30–50.
--   min_profit          Minimum profit in whole asset tokens after repaying the
--                       loan + premium, BEFORE gas. The contract reverts below it.
--                       Higher → executes only clearly worthwhile spreads
--                       (fewer, safer trades). 0 → may succeed at break-even and
--                       still lose the gas. Rule of thumb: ≥ expected gas cost.
--   note                Optional per-network remark shown in the builder.
-- ===========================================================================

drop table if exists public.strategy_template_variants;
drop table if exists public.strategy_templates;

create table public.strategy_templates (
  id text primary key check (id ~ '^[a-z0-9-]{3,64}$'),
  name text not null check (char_length(name) between 1 and 80),
  summary text not null check (char_length(summary) <= 200),
  rationale text not null check (char_length(rationale) <= 600),
  category text not null check (category in ('stablecoin', 'blue-chip', 'cross-dex')),
  risk_level text not null check (risk_level in ('lower', 'medium', 'higher')),
  sort_order integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.strategy_template_variants (
  template_id text not null references public.strategy_templates (id) on delete cascade,
  chain_id public.supported_chain_id not null,
  asset_symbol text not null check (char_length(asset_symbol) between 1 and 16),
  intermediate_symbol text not null check (char_length(intermediate_symbol) between 1 and 16),
  amount text not null check (amount ~ '^[0-9]+(\.[0-9]+)?$'),
  leg1_dex text not null check (leg1_dex in ('uniswap-v3', 'pancakeswap-v3', 'sushiswap-v2', 'pancakeswap-v2')),
  leg1_fee integer not null check (leg1_fee in (0, 100, 500, 2500, 3000, 10000)),
  leg2_dex text not null check (leg2_dex in ('uniswap-v3', 'pancakeswap-v3', 'sushiswap-v2', 'pancakeswap-v2')),
  leg2_fee integer not null check (leg2_fee in (0, 100, 500, 2500, 3000, 10000)),
  slippage_bps integer not null check (slippage_bps between 1 and 500),
  min_profit text not null default '0' check (min_profit ~ '^[0-9]+(\.[0-9]+)?$'),
  note text check (note is null or char_length(note) <= 300),
  primary key (template_id, chain_id),
  check (asset_symbol <> intermediate_symbol),
  check (not (leg1_dex = leg2_dex and leg1_fee = leg2_fee))
);

alter table public.strategy_templates enable row level security;
alter table public.strategy_template_variants enable row level security;
revoke all on public.strategy_templates, public.strategy_template_variants from anon;
grant select on public.strategy_templates, public.strategy_template_variants to authenticated;

create policy "templates_select_active" on public.strategy_templates
  for select to authenticated using (active);
create policy "template_variants_select" on public.strategy_template_variants
  for select to authenticated using (
    exists (select 1 from public.strategy_templates t where t.id = template_id and t.active)
  );

insert into public.strategy_templates (id, name, summary, rationale, category, risk_level, sort_order) values
  ('stablecoin-loop', 'Stablecoin loop',
   'Borrow a stablecoin, swap into another stablecoin, swap back. Low volatility, tight spreads.',
   'Dollar-pegged pairs barely move, so price risk and slippage are smallest. Uses the deepest stable pools at the lowest fee tier (0.01–0.05%). Spreads are tiny, so it needs a large loan and cheap gas to have a chance.',
   'stablecoin', 'lower', 10),
  ('blue-chip-fee-tier', 'Blue-chip fee-tier spread',
   'Same pair, same DEX, two different fee-tier pools. Captures price gaps between pools.',
   'Major pairs trade in several pools of the same DEX (e.g. 0.05% and 0.3%). After large trades one pool can lag the other for a few blocks. Volatile assets: wider slippage and a smaller loan than the stablecoin loop.',
   'blue-chip', 'medium', 20),
  ('cross-dex-spread', 'Cross-DEX spread',
   'Buy on one exchange, sell on another. Captures price differences between DEXes.',
   'Different exchanges re-price at different speeds; V2 pools especially lag V3 pools. Only offered where both exchanges have deep liquidity for the pair — on Ethereum the alternative DEX pools were too thin, so there is no Ethereum variant.',
   'cross-dex', 'higher', 30);

insert into public.strategy_template_variants
  (template_id, chain_id, asset_symbol, intermediate_symbol, amount, leg1_dex, leg1_fee, leg2_dex, leg2_fee, slippage_bps, min_profit, note) values
  -- Stablecoin loop -----------------------------------------------------------
  ('stablecoin-loop', 137,   'USDC', 'USDC.e', '5000',  'uniswap-v3',     500, 'uniswap-v3',     100, 10, '0.5', 'Native USDC vs bridged USDC.e on Uniswap V3 (Polygon has no second deep V3 DEX).'),
  ('stablecoin-loop', 1,     'USDC', 'USDT',   '50000', 'pancakeswap-v3', 100, 'uniswap-v3',     100, 10, '10',  'Ethereum gas is expensive: larger loan and a 10 USDC minimum profit.'),
  ('stablecoin-loop', 56,    'USDT', 'USDC',   '20000', 'uniswap-v3',     100, 'pancakeswap-v3', 100, 10, '2',   'BSC stablecoins use 18 decimals; amounts here are whole tokens.'),
  ('stablecoin-loop', 42161, 'USDC', 'USDT',   '20000', 'pancakeswap-v3', 100, 'uniswap-v3',     100, 10, '1',   'Arbitrum gas is cheap, so a 1 USDC minimum profit is enough.'),
  -- Blue-chip fee-tier spread ---------------------------------------------------
  ('blue-chip-fee-tier', 137,   'WPOL', 'WETH', '1000', 'uniswap-v3',     500, 'uniswap-v3',     3000, 30, '2',      'WPOL/WETH 0.05% vs 0.3% pools.'),
  ('blue-chip-fee-tier', 1,     'WETH', 'USDC', '10',   'uniswap-v3',     500, 'uniswap-v3',     100,  30, '0.005',  'WETH/USDC 0.05% vs 0.01% pools — the most liquid pair on Ethereum.'),
  ('blue-chip-fee-tier', 56,    'WBNB', 'USDT', '20',   'pancakeswap-v3', 100, 'pancakeswap-v3', 500,  30, '0.003',  'PancakeSwap holds most BNB liquidity.'),
  ('blue-chip-fee-tier', 42161, 'WETH', 'USDC', '5',    'uniswap-v3',     3000,'uniswap-v3',     500,  30, '0.0005', 'WETH/USDC 0.3% vs 0.05% pools.'),
  -- Cross-DEX spread (no Ethereum variant: alternative DEX pools too thin) -----
  ('cross-dex-spread', 137,   'WPOL', 'WETH', '1000', 'uniswap-v3',     500, 'sushiswap-v2', 0,   50, '2',      'Uniswap V3 vs SushiSwap V2 (0.3% fixed fee) — higher fee, so 0.5% slippage.'),
  ('cross-dex-spread', 56,    'WBNB', 'USDT', '20',   'pancakeswap-v3', 100, 'uniswap-v3',   500, 30, '0.003',  'PancakeSwap V3 vs Uniswap V3.'),
  ('cross-dex-spread', 42161, 'WETH', 'WBTC', '5',    'pancakeswap-v3', 100, 'uniswap-v3',   500, 30, '0.0005', 'Two blue chips across PancakeSwap V3 and Uniswap V3.');

-- ---------------------------------------------------------------------------
-- OPTIONAL — grant yourself the admin Diagnostics page
-- ---------------------------------------------------------------------------
-- FlashForge ships no demo data and no default admin account. After you have
-- signed up in the app, you may uncomment and run this (with your own email):
--
-- insert into public.app_admins (user_id)
-- select id from auth.users where email = 'you@example.com'
-- on conflict do nothing;
