import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { userRoute } from "@/lib/api/route";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { unlinkWallet } from "@/services/wallets/siwe";

export const DELETE = userRoute<{ id: string }>({ rateLimit: { name: "wallets-write", rule: RATE_LIMITS.write } }, async ({ supabase, params }) => {
  if (!z.uuid().safeParse(params.id).success) throw new AppError("NOT_FOUND", "Wallet link not found.");
  await unlinkWallet(supabase, params.id);
  return new NextResponse(null, { status: 204 });
});
