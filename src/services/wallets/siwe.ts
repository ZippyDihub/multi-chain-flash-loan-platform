import "server-only";
import { randomBytes } from "node:crypto";
import { getAddress, isAddressEqual, type Address, type Hex } from "viem";
import { createSiweMessage, parseSiweMessage } from "viem/siwe";
import { isSupportedChainId, type SupportedChainId } from "@/config/chains";
import { AppError } from "@/lib/api/errors";
import { publicEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { getSupabaseAdminClient, type UserClient } from "@/lib/supabase/server";
import { getPublicClient } from "@/lib/web3/server-client";

const NONCE_TTL_MS = 10 * 60_000;

/**
 * 48-char hex nonce (192 bits of entropy). EIP-4361 requires >= 8 alphanumeric
 * characters; the siwe_nonces table accepts 16–64. (viem's generateSiweNonce
 * returns 96 characters, which the table rejects.)
 */
function createNonce(): string {
  return randomBytes(24).toString("hex");
}
const STATEMENT = "Link this wallet to my FlashForge account. This signature does not authorize any transaction or token approval.";

function requireAdmin() {
  const admin = getSupabaseAdminClient();
  if (!admin) throw new AppError("NOT_CONFIGURED", "SUPABASE_SECRET_KEY is required for wallet linking.");
  return admin;
}

function appOrigin() {
  const url = new URL(publicEnv.NEXT_PUBLIC_APP_URL);
  return { domain: url.host, uri: url.origin };
}

/** Issues a single-use EIP-4361 message bound to the user, address, chain and app domain. */
export async function createLinkChallenge(userId: string, address: Address, chainId: SupportedChainId) {
  const admin = requireAdmin();
  const nonce = createNonce();
  const issuedAt = new Date();
  const expirationTime = new Date(issuedAt.getTime() + NONCE_TTL_MS);
  const { domain, uri } = appOrigin();
  const message = createSiweMessage({
    domain,
    uri,
    address: getAddress(address),
    chainId,
    nonce,
    version: "1",
    statement: STATEMENT,
    issuedAt,
    expirationTime,
  });
  // Housekeeping: drop this user's challenges that expired more than a day ago.
  await admin.from("siwe_nonces").delete().eq("user_id", userId).lt("expires_at", new Date(Date.now() - 86_400_000).toISOString());
  const { error } = await admin.from("siwe_nonces").insert({
    nonce,
    user_id: userId,
    address: address.toLowerCase(),
    chain_id: chainId,
    message,
    expires_at: expirationTime.toISOString(),
  });
  if (error) {
    logger.error("siwe challenge insert failed", { code: error.code, detail: error.message });
    throw new AppError("INTERNAL", "Could not create a signing challenge.");
  }
  return { message, expiresAt: expirationTime.toISOString() };
}

/**
 * Verifies a signed challenge: the nonce must exist, belong to this user,
 * be unused and unexpired, and the message must match what the server issued
 * byte-for-byte. Supports EOAs and ERC-1271/6492 smart wallets via viem.
 * The nonce is consumed atomically (replay protection).
 */
export async function verifyLinkChallenge(userId: string, message: string, signature: Hex) {
  const admin = requireAdmin();
  const parsed = parseSiweMessage(message);
  if (!parsed.nonce || !parsed.address || !parsed.chainId) throw new AppError("VALIDATION_FAILED", "Malformed sign-in message.");
  if (!isSupportedChainId(parsed.chainId)) throw new AppError("UNSUPPORTED_CHAIN", "Unsupported network in message.");

  const { data: row, error } = await admin.from("siwe_nonces").select("*").eq("nonce", parsed.nonce).maybeSingle();
  if (error) throw new AppError("INTERNAL", "Challenge lookup failed.");
  if (!row || row.user_id !== userId) throw new AppError("UNAUTHORIZED", "Unknown or foreign challenge.");
  if (row.used_at) throw new AppError("UNAUTHORIZED", "This challenge was already used.");
  if (new Date(row.expires_at).getTime() < Date.now()) throw new AppError("UNAUTHORIZED", "This challenge has expired. Request a new one.");
  if (row.message !== message) throw new AppError("UNAUTHORIZED", "Message does not match the issued challenge.");
  if (!isAddressEqual(getAddress(row.address), parsed.address)) throw new AppError("UNAUTHORIZED", "Address mismatch.");

  // Consume first (single use), conditioned on still being unused.
  const { data: consumed, error: consumeErr } = await admin
    .from("siwe_nonces")
    .update({ used_at: new Date().toISOString() })
    .eq("nonce", row.nonce)
    .is("used_at", null)
    .select("nonce");
  if (consumeErr || !consumed?.length) throw new AppError("UNAUTHORIZED", "This challenge was already used.");

  const client = getPublicClient(parsed.chainId as SupportedChainId);
  const { domain } = appOrigin();
  const valid = await client.verifySiweMessage({ message, signature, domain, nonce: row.nonce, address: parsed.address });
  if (!valid) throw new AppError("UNAUTHORIZED", "Signature verification failed.");

  const { data: link, error: linkErr } = await admin
    .from("wallet_links")
    .upsert(
      { user_id: userId, address: parsed.address.toLowerCase(), verified_chain_id: parsed.chainId, verified_at: new Date().toISOString() },
      { onConflict: "user_id,address" },
    )
    .select("*")
    .single();
  if (linkErr) {
    logger.error("wallet link upsert failed", { code: linkErr.code, detail: linkErr.message });
    throw new AppError("INTERNAL", "Saving the wallet link failed.");
  }
  return link;
}

export async function listWalletLinks(supabase: UserClient) {
  const { data, error } = await supabase.from("wallet_links").select("*").order("created_at", { ascending: false });
  if (error) throw new AppError("INTERNAL", "Loading linked wallets failed.");
  return data;
}

export async function unlinkWallet(supabase: UserClient, id: string) {
  const { error } = await supabase.from("wallet_links").delete().eq("id", id);
  if (error) throw new AppError("INTERNAL", "Unlinking wallet failed.");
}
