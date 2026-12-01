import { redirect } from "next/navigation";
import { SetupRequired } from "@/components/dashboard/setup-required";
import { AppShell } from "@/components/layout/app-shell";
import { isSupportedChainId, type SupportedChainId } from "@/config/chains";
import { NetworkProvider } from "@/hooks/use-network";
import { isSupabaseConfigured } from "@/lib/env";
import { getAuthenticatedUser, isAdminUser } from "@/lib/supabase/server";

// Always render per request: depends on the session cookie and runtime configuration.
export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) return <SetupRequired />;
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login?next=/dashboard");

  const [{ data: prefs }, { data: profile }, admin] = await Promise.all([
    auth.supabase.from("user_preferences").select("default_chain_id").eq("user_id", auth.user.id).maybeSingle(),
    auth.supabase.from("profiles").select("display_name").eq("id", auth.user.id).maybeSingle(),
    isAdminUser(auth.user.id),
  ]);
  const initialChain: SupportedChainId = prefs && isSupportedChainId(prefs.default_chain_id) ? prefs.default_chain_id : 1;

  return (
    <NetworkProvider initialChainId={initialChain}>
      <AppShell email={auth.user.email ?? null} displayName={profile?.display_name ?? null} isAdmin={admin}>
        {children}
      </AppShell>
    </NetworkProvider>
  );
}
