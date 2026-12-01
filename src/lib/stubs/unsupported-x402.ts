// Stub for optional `@x402/*` peers of @coinbase/cdp-sdk (pulled in transitively by
// wagmi's Base Account connector). FlashForge never uses x402 payments; any attempt
// to call into these modules throws instead of silently doing nothing.
function unsupported(): never {
  throw new Error("x402 payments are not supported by FlashForge.");
}

export const toClientEvmSigner = unsupported;
export default unsupported;
