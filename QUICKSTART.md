# FlashForge — Quick Start

Get FlashForge running locally in about 10 minutes. No Docker needed.

## 1. Requirements

- **Node.js 20.9 or newer** (check with `node -v`)
- A free **Supabase** account → <https://supabase.com>
- RPC URLs for the networks you want (e.g. from Alchemy or Ankr) — at least one

## 2. Install

```bash
cd multi-chain-flash-loan-platform
npm install
npm run contracts:install
```

## 3. Create the Supabase database

1. In the Supabase Dashboard, create a new project.
2. Open **SQL Editor → New query**.
3. Open the file `supabase/supabase.sql`, copy **all** of it, paste it into the editor and click **Run**.
   It is **safe to re-run** at any time: it adds anything new, rebuilds the strategy templates,
   and never deletes your data (accounts, strategies, executions).
4. Go to **Authentication → URL Configuration** and set:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** add `http://localhost:3000/auth/callback`

## 4. Add your settings

Copy the example file:

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in:

| Setting | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same page → publishable key (older projects: put the `anon` key in `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |
| `SUPABASE_SECRET_KEY` | Same page → secret key (older projects: `service_role` key in `SUPABASE_SERVICE_ROLE_KEY`). **Keep private.** |
| `ETHEREUM_RPC_URL`, `POLYGON_RPC_URL`, `BNB_CHAIN_RPC_URL`, `ARBITRUM_RPC_URL` | Your RPC provider dashboard. Leave blank any network you don't need. |
| `*_RPC_URL_FALLBACK` (one per network) | Optional backup RPC used automatically if the primary fails. `.env.example` already contains free public nodes — keep them unless you have a second paid provider. |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Optional — <https://cloud.reown.com>. Without it, browser wallets like MetaMask still work. |

Leave the `FLASHFORGE_RECEIVER_*` lines empty for now (see step 7).

## 5. Start the app

```bash
npm run dev
```

Open <http://localhost:3000>.

## 6. First steps in the app

1. Click **Open dashboard → Create account**, confirm your email, and sign in.
2. Click **Connect wallet** (top right) and pick a supported network.
3. Go to **Settings → Wallets → Link connected wallet** and sign the message (free, no transaction).
4. Go to **Opportunities**, pick an asset and amount, and click **Scan routes** to see live quotes.
5. Go to **Create Strategy** and pick a **template**. Switch network in the builder to load that
   network's tuned values. Open **How to choose** under any field for an explanation, adjust,
   press **Estimate**, then **Save & simulate**.

Optional: to see the admin **Diagnostics** page, run this in the Supabase SQL Editor with your email:

```sql
insert into public.app_admins (user_id) select id from auth.users where email = 'you@example.com';
```

## 7. Enable real execution (optional — spends real gas)

Quotes, scans and simulations work without this. To execute strategies you deploy the receiver
contract yourself — **one network at a time**.

1. Create `contracts/.env` (copy `contracts/.env.example`) and set:
   - `DEPLOYER_PRIVATE_KEY` — a fresh wallet holding only a little gas money
   - the RPC URL for the network you deploy to, e.g. `POLYGON_RPC_URL`
   - optional: `OWNER_ADDRESS` (multisig recommended), `ETHERSCAN_API_KEY` (auto-verification)
2. From the project root, run the command for that network:

   | Network | Deploy | Verify later (if needed) |
   |---|---|---|
   | Polygon | `npm run deploy:polygon` | `npm run verify:polygon` |
   | Ethereum | `npm run deploy:ethereum` | `npm run verify:ethereum` |
   | BNB Chain | `npm run deploy:bnb` | `npm run verify:bnb` |
   | Arbitrum | `npm run deploy:arbitrum` | `npm run verify:arbitrum` |

3. The script shows the network, deployer, balance and estimated cost, then asks you to **type the
   network name** to confirm. Nothing is sent before that.
4. When it finishes it saves `contracts/deployments/<network>.json` and prints a line such as
   `FLASHFORGE_RECEIVER_POLYGON=0x...` — add it to `.env.local` and restart `npm run dev`.

Review the contract and the risks in `SECURITY.md` first — it has not been externally audited.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app in development mode |
| `npm run build` then `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | Code checks |
| `npm run verify:deployments` | Check all protocol addresses on-chain (reads RPC URLs from `.env.local`) |
| `npm run contracts:compile` | Compile the smart contract |
| `npm run deploy:<network>` | Deploy the contract to one network (polygon, ethereum, bnb, arbitrum) |
| `npm run verify:<network>` | Verify a deployed contract's source on the block explorer |

## If something doesn't work

| You see | Do this |
|---|---|
| "Connect your Supabase project" | Supabase values missing in `.env.local` — add them and restart `npm run dev`. |
| "Could not load your data" | `supabase/supabase.sql` wasn't run — run it in the SQL Editor. |
| "RPC endpoint not configured" | Add that network's RPC URL to `.env.local` and restart. |
| "This wallet is not linked" | Settings → Wallets → Link connected wallet. |
| "Wrong network" on the wallet button | Switch to Ethereum, Polygon, BNB Chain or Arbitrum. |
| Simulation says `InsufficientProfit` | Normal — that route isn't profitable right now. |

More detail: `README.md`.
