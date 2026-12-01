import "server-only";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { isSupabaseConfigured, SUPABASE_SETUP_MESSAGE } from "@/lib/env";
import { logger } from "@/lib/logger";
import { checkRateLimit, RATE_LIMITS, type RateLimitRule } from "@/lib/security/rate-limit";
import { serialize } from "@/lib/serialize";
import { getAuthenticatedUser, isAdminUser, type UserClient } from "@/lib/supabase/server";
import { AppError, type ApiErrorBody } from "./errors";

interface BaseCtx<P> {
  req: NextRequest;
  params: P;
  requestId: string;
}
export interface PublicCtx<P> extends BaseCtx<P> {
  user: null;
}
export interface AuthedCtx<P> extends BaseCtx<P> {
  user: User;
  supabase: UserClient;
}

type RouteOpts = { rateLimit?: { name: string; rule: RateLimitRule } };

function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

function errorResponse(err: AppError, requestId: string): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}), requestId } },
    { status: err.status, headers: { "x-request-id": requestId, "cache-control": "no-store" } },
  );
}

function normalize(e: unknown, requestId: string, route: string): AppError {
  if (e instanceof AppError) return e;
  if (e instanceof ZodError) {
    return new AppError(
      "VALIDATION_FAILED",
      "Request validation failed.",
      e.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  logger.error("unhandled route error", { route, requestId, error: e });
  return new AppError("INTERNAL", process.env.NODE_ENV === "production" ? "Internal server error." : `Internal error: ${(e as Error)?.message ?? e}`);
}

type RouteContext<P> = { params: Promise<P> };

function wrap<P>(
  mode: "public" | "user" | "admin",
  opts: RouteOpts,
  handler: (ctx: never) => Promise<unknown>,
) {
  return async (req: NextRequest, context: RouteContext<P>): Promise<NextResponse> => {
    const requestId = crypto.randomUUID();
    const route = req.nextUrl.pathname;
    try {
      const params = (await context?.params) ?? ({} as P);
      let ctx: PublicCtx<P> | AuthedCtx<P>;
      if (mode === "public") {
        ctx = { req, params, requestId, user: null };
      } else {
        if (!isSupabaseConfigured) throw new AppError("NOT_CONFIGURED", SUPABASE_SETUP_MESSAGE);
        // Per-IP limit BEFORE authentication, so unauthenticated floods cannot
        // bypass rate limiting or force an Auth round-trip per request.
        const pre = checkRateLimit(`preauth:${clientIp(req)}`, RATE_LIMITS.preAuth);
        if (!pre.ok) throw new AppError("RATE_LIMITED", "Too many requests. Slow down and retry shortly.");
        const auth = await getAuthenticatedUser();
        if (!auth) throw new AppError("UNAUTHORIZED", "Sign in to continue.");
        if (mode === "admin" && !(await isAdminUser(auth.user.id))) throw new AppError("FORBIDDEN", "Administrator access required.");
        ctx = { req, params, requestId, user: auth.user, supabase: auth.supabase };
      }
      if (opts.rateLimit) {
        const subject = ctx.user ? `u:${ctx.user.id}` : `ip:${clientIp(req)}`;
        const r = checkRateLimit(`${opts.rateLimit.name}:${subject}`, opts.rateLimit.rule);
        if (!r.ok) {
          const retry = Math.max(1, Math.ceil((r.resetAt - Date.now()) / 1000));
          const res = errorResponse(new AppError("RATE_LIMITED", `Too many requests. Retry in ${retry}s.`), requestId);
          res.headers.set("retry-after", String(retry));
          return res;
        }
      }
      const result = await handler(ctx as never);
      if (result instanceof NextResponse) return result;
      return NextResponse.json(serialize(result), { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
    } catch (e) {
      const err = normalize(e, requestId, route);
      if (err.status >= 500 && err.code !== "INTERNAL") logger.warn("route error", { route, requestId, code: err.code, message: err.message });
      return errorResponse(err, requestId);
    }
  };
}

export const publicRoute = <P = Record<string, never>>(opts: RouteOpts, handler: (ctx: PublicCtx<P>) => Promise<unknown>) =>
  wrap<P>("public", opts, handler as (ctx: never) => Promise<unknown>);

export const userRoute = <P = Record<string, never>>(opts: RouteOpts, handler: (ctx: AuthedCtx<P>) => Promise<unknown>) =>
  wrap<P>("user", opts, handler as (ctx: never) => Promise<unknown>);

export const adminRoute = <P = Record<string, never>>(opts: RouteOpts, handler: (ctx: AuthedCtx<P>) => Promise<unknown>) =>
  wrap<P>("admin", opts, handler as (ctx: never) => Promise<unknown>);

export async function parseJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError("BAD_REQUEST", "Body must be valid JSON.");
  }
  return schema.parse(body);
}

export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
}
