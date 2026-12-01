import { AppError } from "@/lib/api/errors";
import { parseJson, publicRoute } from "@/lib/api/route";
import { parseAmountInput } from "@/lib/calculations/format";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { quoteRequestSchema } from "@/lib/validation/schemas";
import { getVerifiedDexes } from "@/services/quotes/dex-status";
import { legOptions, quoteMany } from "@/services/quotes";
import { requireVerifiedToken } from "@/services/tokens";

/** Live exact-input quotes for a token pair across every verified DEX pool on the chain. */
export const POST = publicRoute({ rateLimit: { name: "quotes", rule: RATE_LIMITS.quote } }, async ({ req }) => {
  const body = await parseJson(req, quoteRequestSchema);
  if (body.tokenIn.toLowerCase() === body.tokenOut.toLowerCase()) throw new AppError("VALIDATION_FAILED", "Tokens must differ.");
  const [tokenIn, tokenOut] = await Promise.all([requireVerifiedToken(body.chainId, body.tokenIn), requireVerifiedToken(body.chainId, body.tokenOut)]);
  const amountIn = parseAmountInput(body.amount, tokenIn.decimals);
  if (!amountIn) throw new AppError("VALIDATION_FAILED", "Amount must be a positive number.");
  let dexes = await getVerifiedDexes(body.chainId);
  if (body.dexIds) dexes = dexes.filter((d) => body.dexIds!.includes(d.id));
  if (!dexes.length) throw new AppError("UNAVAILABLE", "No verified DEX integrations available for this request.");
  const batch = await quoteMany(
    body.chainId,
    legOptions(dexes).map((o) => ({ ...o, tokenIn: tokenIn.address, tokenOut: tokenOut.address, amountIn })),
  );
  return {
    chainId: body.chainId,
    blockNumber: batch.blockNumber,
    quotedAt: batch.quotedAt,
    tokenIn: { address: tokenIn.address, symbol: tokenIn.symbol, decimals: tokenIn.decimals },
    tokenOut: { address: tokenOut.address, symbol: tokenOut.symbol, decimals: tokenOut.decimals },
    amountIn,
    quotes: batch.results.map((r) =>
      r.ok
        ? { ok: true as const, ...r.quote }
        : { ok: false as const, dexId: r.request.dex.id, dexName: r.request.dex.name, fee: r.request.fee, reason: r.reason },
    ),
  };
});
