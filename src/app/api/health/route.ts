import { publicRoute } from "@/lib/api/route";

/** Liveness probe. Reveals nothing about configuration. */
export const GET = publicRoute({}, async () => ({ status: "ok", time: new Date().toISOString() }));
