"use client";
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { api, ApiError } from "./client";
import { Session, Page, AnyRecord, type Register } from "./types";

export const qk = {
  session: ["session"] as const,
  list: (path: string) => ["list", path] as const,
  detail: (path: string) => ["detail", path] as const,
};

export function useSession() {
  return useQuery({
    queryKey: qk.session,
    queryFn: async () => {
      try {
        return await api("/auth/session", { schema: Session });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          const r = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" }).catch(() => null);
          if (r?.ok) return api("/auth/session", { schema: Session });
          return null;
        }
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export function useList(path: string) {
  return useQuery({ queryKey: qk.list(path), queryFn: () => api(path, { schema: Page(AnyRecord) }) });
}

export function useTyped<S extends z.ZodTypeAny>(path: string | null, schema: S, opts: { refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: ["typed", path],
    queryFn: () => api(path!, { schema }) as Promise<z.infer<S>>,
    enabled: !!path,
    refetchInterval: opts.refetchInterval,
  });
}

/** POST/DELETE helper that refreshes every query on success. */
export function useAction<T = unknown>(opts: { invalidate?: QueryKey[]; onSuccess?: (data: T) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body, method = "POST" }: { path: string; body?: unknown; method?: "POST" | "DELETE" }) =>
      api(path, { method, body }) as Promise<T>,
    onSuccess: async (data) => {
      await qc.invalidateQueries();
      opts.onSuccess?.(data);
    },
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { email: string; password: string }) => api("/auth/login", { method: "POST", body: v, schema: Session }),
    onSuccess: (s) => qc.setQueryData(qk.session, s),
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: Register) => api("/auth/register", { method: "POST", body: v, schema: Session }),
    onSuccess: (s) => qc.setQueryData(qk.session, s),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(qk.session, null);
      router.push("/");
    },
  });
}
