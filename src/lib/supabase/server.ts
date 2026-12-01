import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { getSupabaseSecretKey } from "@/lib/env.server";
import type { Database } from "@/types/database";

export type UserClient = SupabaseClient<Database>;

/**
 * Request-scoped Supabase client acting AS the signed-in user (RLS applies).
 * Returns null when Supabase is not configured.
 */
export async function createSupabaseServerClient(): Promise<UserClient | null> {
  if (!isSupabaseConfigured) return null;
  const cookieStore = await cookies();
  return createServerClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component where cookies are read-only. The
          // proxy refreshes the session cookie, so this is safe to skip.
        }
      },
    },
  });
}

/**
 * Returns the authenticated user, validated with the Supabase Auth server
 * (`getUser` re-verifies the JWT; never trust `getSession` alone on the server).
 * Memoized per request with React `cache`, so a layout and its page share one
 * Auth round-trip instead of each making their own.
 */
export const getAuthenticatedUser = cache(async (): Promise<{ supabase: UserClient; user: User } | null> => {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { supabase, user: data.user };
});

let adminClient: SupabaseClient<Database> | null = null;

/**
 * Privileged client using the secret (or legacy service-role) key. It bypasses
 * RLS and MUST only be used after the caller's identity and ownership have
 * been verified server-side, to write server-verified records (simulations,
 * executions, wallet links, nonces). Never import from client code.
 */
export function getSupabaseAdminClient(): SupabaseClient<Database> | null {
  const key = getSupabaseSecretKey();
  if (!isSupabaseConfigured || !key) return null;
  adminClient ??= createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return adminClient;
}

export const isAdminUser = cache(async (userId: string): Promise<boolean> => {
  const admin = getSupabaseAdminClient();
  if (!admin) return false;
  const { data, error } = await admin.from("app_admins").select("user_id").eq("user_id", userId).maybeSingle();
  return !error && Boolean(data);
});
