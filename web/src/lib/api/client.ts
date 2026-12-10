import type { z } from "zod";

export const API_BASE = "/api";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: { field: string; message: string }[]) {
    super(message);
  }
}

type Opts<S extends z.ZodTypeAny | undefined> = {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  schema?: S;
  signal?: AbortSignal;
};

let refreshing: Promise<boolean> | null = null;
function refresh(): Promise<boolean> {
  refreshing ??= fetch(`${API_BASE}/auth/refresh`, { method: "POST", credentials: "include" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

export async function api<S extends z.ZodTypeAny | undefined = undefined>(
  path: string,
  opts: Opts<S> = {},
): Promise<S extends z.ZodTypeAny ? z.infer<S> : unknown> {
  const url = new URL(API_BASE + path, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const send = () =>
    fetch(url, {
      method: opts.method ?? "GET",
      credentials: "include",
      headers: opts.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  let res = await send();
  if (res.status === 401 && !path.startsWith("/auth/") && (await refresh())) res = await send();
  const text = await res.text();
  let data: { code?: string; message?: string; details?: { field: string; message: string }[] } | null = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) throw new ApiError(res.status, data?.code ?? "error", data?.message ?? res.statusText, data?.details);
  return (opts.schema ? opts.schema.parse(data) : data) as never;
}
