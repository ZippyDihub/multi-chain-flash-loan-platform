/**
 * Typed Supabase schema, mirroring supabase/supabase.sql.
 * Regenerate with `npx supabase gen types typescript --project-id <id>` after
 * schema changes (output shape is compatible with this file).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type ExecutionStatus = "prepared" | "submitted" | "confirmed" | "reverted" | "failed" | "expired";
export type SimulationOutcome = "profitable" | "unprofitable" | "unavailable" | "error";
export type DexIdColumn = "uniswap-v3" | "pancakeswap-v3" | "sushiswap-v2" | "pancakeswap-v2";
export type ExecutionEventType =
  | "prepared"
  | "submitted"
  | "confirmed"
  | "reverted"
  | "failed"
  | "expired"
  | "log"
  | "verification";

export type ProfileRow = {
  id: string;
  display_name: string | null;
  created_at: string;
  updated_at: string;
};

export type UserPreferencesRow = {
  user_id: string;
  default_chain_id: number;
  slippage_bps: number;
  min_profit_bps: number;
  updated_at: string;
};

export type SiweNonceRow = {
  nonce: string;
  user_id: string;
  address: string;
  chain_id: number;
  message: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
};

export type WalletLinkRow = {
  id: string;
  user_id: string;
  address: string;
  verified_chain_id: number;
  verified_at: string;
  created_at: string;
};

export type StrategyRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  chain_id: number;
  asset_address: string;
  asset_symbol: string;
  asset_decimals: number;
  intermediate_address: string;
  intermediate_symbol: string;
  intermediate_decimals: number;
  amount_raw: string;
  leg1_dex: DexIdColumn;
  leg1_fee: number;
  leg2_dex: DexIdColumn;
  leg2_fee: number;
  slippage_bps: number;
  min_profit_raw: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

export type StrategySimulationRow = {
  id: string;
  strategy_id: string;
  user_id: string;
  chain_id: number;
  block_number: string | null;
  outcome: SimulationOutcome;
  method: "quote" | "eth_call";
  net_profit_raw: string | null;
  result: Json;
  created_at: string;
};

export type StrategyTemplateRow = {
  id: string;
  name: string;
  summary: string;
  rationale: string;
  category: "stablecoin" | "blue-chip" | "cross-dex";
  risk_level: "lower" | "medium" | "higher";
  sort_order: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type StrategyTemplateVariantRow = {
  template_id: string;
  chain_id: number;
  asset_symbol: string;
  intermediate_symbol: string;
  amount: string;
  leg1_dex: DexIdColumn;
  leg1_fee: number;
  leg2_dex: DexIdColumn;
  leg2_fee: number;
  slippage_bps: number;
  min_profit: string;
  note: string | null;
};

export type ExecutionRow = {
  id: string;
  user_id: string;
  strategy_id: string | null;
  strategy_name: string;
  chain_id: number;
  receiver_address: string;
  wallet_address: string;
  status: ExecutionStatus;
  calldata_hash: string;
  tx_hash: string | null;
  asset_address: string;
  asset_symbol: string;
  asset_decimals: number;
  intermediate_symbol: string;
  amount_raw: string;
  estimated_net_profit_raw: string | null;
  realized_profit_raw: string | null;
  block_number: string | null;
  gas_used: string | null;
  effective_gas_price: string | null;
  gas_cost_wei: string | null;
  failure_reason: string | null;
  strategy_snapshot: Json;
  estimate: Json;
  expires_at: string;
  submitted_at: string | null;
  finalized_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ExecutionEventRow = {
  id: number;
  execution_id: string;
  user_id: string;
  type: ExecutionEventType;
  message: string;
  data: Json | null;
  created_at: string;
};

type Opt<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, Opt<ProfileRow, "display_name" | "created_at" | "updated_at">>;
      user_preferences: Table<
        UserPreferencesRow,
        Opt<UserPreferencesRow, "default_chain_id" | "slippage_bps" | "min_profit_bps" | "updated_at">
      >;
      app_admins: Table<{ user_id: string; created_at: string }, { user_id: string; created_at?: string }>;
      siwe_nonces: Table<SiweNonceRow, Opt<SiweNonceRow, "used_at" | "created_at">>;
      wallet_links: Table<WalletLinkRow, Opt<WalletLinkRow, "id" | "verified_at" | "created_at">>;
      saved_strategies: Table<
        StrategyRow,
        Opt<StrategyRow, "id" | "description" | "min_profit_raw" | "archived" | "created_at" | "updated_at">
      >;
      strategy_simulations: Table<
        StrategySimulationRow,
        Opt<StrategySimulationRow, "id" | "block_number" | "net_profit_raw" | "created_at">
      >;
      strategy_templates: Table<StrategyTemplateRow, Opt<StrategyTemplateRow, "sort_order" | "active" | "created_at" | "updated_at">>;
      strategy_template_variants: Table<StrategyTemplateVariantRow, Opt<StrategyTemplateVariantRow, "min_profit" | "note">>;
      executions: Table<
        ExecutionRow,
        Opt<
          ExecutionRow,
          | "id"
          | "strategy_id"
          | "status"
          | "tx_hash"
          | "estimated_net_profit_raw"
          | "realized_profit_raw"
          | "block_number"
          | "gas_used"
          | "effective_gas_price"
          | "gas_cost_wei"
          | "failure_reason"
          | "submitted_at"
          | "finalized_at"
          | "created_at"
          | "updated_at"
        >
      >;
      execution_events: Table<ExecutionEventRow, Opt<ExecutionEventRow, "id" | "data" | "created_at">>;
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
