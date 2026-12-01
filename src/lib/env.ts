/**
 * Public (browser-safe) environment configuration.
 *
 * Only NEXT_PUBLIC_* values may be referenced here. They are read with literal
 * `process.env.NEXT_PUBLIC_X` expressions so that Next.js can inline them into
 * the client bundle. Server-only secrets live in `env.server.ts`.
 */
import { z } from "zod";

const publicSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20).optional(),
  NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: z.string().min(8).optional(),
});

const empty = (v: string | undefined) => (v && v.trim() !== "" ? v.trim() : undefined);

const parsed = publicSchema.safeParse({
  NEXT_PUBLIC_APP_URL: empty(process.env.NEXT_PUBLIC_APP_URL),
  NEXT_PUBLIC_SUPABASE_URL: empty(process.env.NEXT_PUBLIC_SUPABASE_URL),
  // Modern projects use publishable keys (sb_publishable_…); legacy projects use the anon JWT.
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
    empty(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ?? empty(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: empty(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID),
});

if (!parsed.success) {
  // Do not echo values — only which keys are malformed.
  const keys = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error(`Invalid public environment configuration: ${keys}. See .env.example.`);
}

export const publicEnv = parsed.data;

export const isSupabaseConfigured = Boolean(
  publicEnv.NEXT_PUBLIC_SUPABASE_URL && publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

export const SUPABASE_SETUP_MESSAGE =
  "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) in .env.local, then restart the dev server.";
