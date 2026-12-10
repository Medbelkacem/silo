import type { z } from "zod";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

type Opts<S extends z.ZodTypeAny | undefined> = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  schema?: S;
  signal?: AbortSignal;
};

/** In dev the MSW worker must be running before the first call (see Providers). */
let ready: Promise<void> = Promise.resolve();
export function setApiReady(p: Promise<void>) {
  ready = p;
}

export async function api<S extends z.ZodTypeAny | undefined = undefined>(
  path: string,
  opts: Opts<S> = {},
): Promise<S extends z.ZodTypeAny ? z.infer<S> : unknown> {
  await ready;
  const url = new URL(API_BASE + path, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    method: opts.method ?? "GET",
    credentials: "include",
    headers: opts.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.code ?? "error", data?.message ?? res.statusText, data?.details);
  }
  return (opts.schema ? opts.schema.parse(data) : data) as never;
}
