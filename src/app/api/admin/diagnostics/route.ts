import { adminRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { getDiagnostics } from "@/services/diagnostics";

/** Operational health for administrators (membership in app_admins, verified server-side). */
export const GET = adminRoute({ rateLimit: { name: "diagnostics", rule: RATE_LIMITS.scan } }, async () => getDiagnostics());
