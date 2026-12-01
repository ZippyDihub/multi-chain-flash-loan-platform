"use client";

import { isApiErrorBody, type ErrorCode } from "./errors";

export class ApiError extends Error {
  readonly code: ErrorCode | "NETWORK";
  readonly status: number;
  readonly details?: unknown;
  constructor(code: ErrorCode | "NETWORK", message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Typed fetch wrapper for FlashForge API routes. Throws ApiError with the server's safe message. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: init.body === undefined ? undefined : { "content-type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError("NETWORK", "Network error — check your connection.", 0);
  }
  if (res.status === 204) return undefined as T;
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) {
    if (isApiErrorBody(body)) throw new ApiError(body.error.code, body.error.message, res.status, body.error.details);
    throw new ApiError("INTERNAL", `Request failed (${res.status}).`, res.status);
  }
  return body as T;
}
