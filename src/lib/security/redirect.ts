/** Only allow same-origin, path-relative redirects (prevents open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  try {
    const u = new URL(next, "http://local");
    if (u.origin !== "http://local") return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
