/**
 * Minimal structured JSON logger. Redacts anything that looks like a secret
 * (keys named *key*, *secret*, *token*, *password*, *authorization*, and RPC
 * URLs, which frequently embed API keys).
 */
type Level = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEY = /key|secret|token|password|authorization|cookie|signature|rpc_?url/i;
const URL_WITH_PATH = /https?:\/\/[^\s"']+/g;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[depth]";
  if (typeof value === "string") return value.replace(URL_WITH_PATH, (u) => {
    try {
      return `${new URL(u).origin}/[redacted]`;
    } catch {
      return "[url]";
    }
  });
  if (value instanceof Error) return { name: value.name, message: redact(value.message, depth + 1) };
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : typeof v === "bigint" ? v.toString() : redact(v, depth + 1);
    }
    return out;
  }
  return typeof value === "bigint" ? value.toString() : value;
}

function emit(level: Level, msg: string, ctx?: Record<string, unknown>) {
  if (level === "debug" && process.env.NODE_ENV === "production") return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...(ctx ? (redact(ctx) as object) : {}) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, ctx?: Record<string, unknown>) => emit("debug", msg, ctx),
  info: (msg: string, ctx?: Record<string, unknown>) => emit("info", msg, ctx),
  warn: (msg: string, ctx?: Record<string, unknown>) => emit("warn", msg, ctx),
  error: (msg: string, ctx?: Record<string, unknown>) => emit("error", msg, ctx),
};
