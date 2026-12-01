import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/security/redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Completes Supabase email flows (sign-up confirmation, magic link, password
 * recovery). Supports both the PKCE `code` exchange and `token_hash` OTP links.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNextPath(url.searchParams.get("next"));
  const supabase = await createSupabaseServerClient();
  const fail = (msg: string) => NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(msg)}`, url.origin));
  if (!supabase) return fail("Authentication is not configured.");

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail("This link is invalid or has expired.");
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail("This link is invalid or has expired.");
  } else {
    return fail("Missing authentication code.");
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
