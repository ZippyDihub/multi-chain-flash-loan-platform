import { UnavailableState } from "@/components/shared/states";
import { SUPABASE_SETUP_MESSAGE } from "@/lib/env";

export function SupabaseMissing() {
  return <UnavailableState title="Authentication is not configured" message={SUPABASE_SETUP_MESSAGE} />;
}
