import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { PageTransition } from "@/components/shared/page-transition";
import { SettingsView } from "@/components/settings/settings-view";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const auth = await getAuthenticatedUser();
  if (!auth) redirect("/login");
  const { data: profile } = await auth.supabase.from("profiles").select("display_name").eq("id", auth.user.id).maybeSingle();
  return (
    <PageTransition className="space-y-6">
      <PageHeader title="Settings" description="Profile, security, linked wallets and defaults." />
      <SettingsView email={auth.user.email ?? ""} displayName={profile?.display_name ?? null} />
    </PageTransition>
  );
}
