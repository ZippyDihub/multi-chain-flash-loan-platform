/**
 * Shared request schemas. Used by API route handlers (authoritative) and by
 * client forms (UX). Amounts arrive as human decimal strings and are converted
 * to base units on the server using verified on-chain token decimals.
 */
import { z } from "zod";
import { isSupportedChainId, type SupportedChainId } from "@/config/chains";
import { DEX_IDS, type DexId } from "@/config/dex";

export const chainIdSchema = z.coerce
  .number()
  .int()
  .refine((v): v is SupportedChainId => isSupportedChainId(v), { message: "Unsupported network. Allowed: 1, 137, 56, 42161." })
  .transform((v) => v as SupportedChainId);

const addressSchema = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{40}$/, "Invalid address")
  .transform((v) => v as `0x${string}`);

const txHashSchema = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{64}$/, "Invalid transaction hash")
  .transform((v) => v.toLowerCase() as `0x${string}`);

export const decimalAmountSchema = z
  .string()
  .trim()
  .min(1, "Required")
  .max(40, "Too long")
  .regex(/^\d+(\.\d+)?$/, "Enter a positive decimal number");

const dexIdSchema = z.enum(DEX_IDS as [DexId, ...DexId[]]);

const legSchema = z.object({
  dex: dexIdSchema,
  fee: z.coerce.number().int().min(0).max(1_000_000),
});

export const slippageBpsSchema = z.coerce.number().int().min(1, "Minimum 0.01%").max(500, "Maximum 5%");

export const strategyInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(80),
    description: z.string().trim().max(500).optional().nullable(),
    chainId: chainIdSchema,
    assetAddress: addressSchema,
    intermediateAddress: addressSchema,
    amount: decimalAmountSchema,
    leg1: legSchema,
    leg2: legSchema,
    slippageBps: slippageBpsSchema,
    minProfit: decimalAmountSchema,
  })
  .refine((v) => v.assetAddress.toLowerCase() !== v.intermediateAddress.toLowerCase(), {
    path: ["intermediateAddress"],
    message: "Intermediate token must differ from the borrowed asset",
  })
  .refine((v) => !(v.leg1.dex === v.leg2.dex && v.leg1.fee === v.leg2.fee), {
    path: ["leg2"],
    message: "Leg 2 must use a different pool than leg 1",
  });

export const strategyPatchSchema = z.object({ archived: z.boolean() }).strict();

export const quoteRequestSchema = z.object({
  chainId: chainIdSchema,
  tokenIn: addressSchema,
  tokenOut: addressSchema,
  amount: decimalAmountSchema,
  dexIds: z.array(dexIdSchema).max(4).optional(),
});

export const scanRequestSchema = z.object({
  chainId: chainIdSchema,
  asset: addressSchema,
  amount: decimalAmountSchema,
  slippageBps: slippageBpsSchema.default(50),
  intermediates: z.array(addressSchema).max(10).optional(),
  dexIds: z.array(dexIdSchema).max(4).optional(),
});

export const availabilityQuerySchema = z.object({
  chainId: chainIdSchema,
  asset: addressSchema,
  amount: decimalAmountSchema,
});

export const simulateRequestSchema = z.object({
  walletAddress: addressSchema.optional(),
});

export const prepareRequestSchema = z.object({
  strategyId: z.uuid(),
  walletAddress: addressSchema,
  /** User explicitly accepts sending a transaction that is expected to revert (gas only). */
  force: z.boolean().optional(),
});

export const submitRequestSchema = z.object({ txHash: txHashSchema });

export const preferencesSchema = z.object({
  defaultChainId: chainIdSchema,
  slippageBps: slippageBpsSchema,
  minProfitBps: z.coerce.number().int().min(0).max(1000),
});

export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(60).nullable(),
});

export const siweNonceRequestSchema = z.object({ address: addressSchema, chainId: chainIdSchema });
export const siweVerifySchema = z.object({
  message: z.string().min(50).max(2000),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/).max(4000),
});

export const executionListQuerySchema = z.object({
  chainId: chainIdSchema.optional(),
  status: z.enum(["prepared", "submitted", "confirmed", "reverted", "failed", "expired"]).optional(),
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const emailSchema = z.email("Enter a valid email").max(254);
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(72, "Maximum 72 characters")
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/\d/, "Include a number");
