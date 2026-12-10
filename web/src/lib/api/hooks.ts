"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api, ApiError } from "./client";
import { Session, Page, AnyRecord, OtpRequestResult, OtpVerifyResult, type CreateOrg, type RoleFlag } from "./types";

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
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export function useList(path: string) {
  return useQuery({ queryKey: qk.list(path), queryFn: () => api(path, { schema: Page(AnyRecord) }) });
}

export function useDetail(path: string) {
  return useQuery({ queryKey: qk.detail(path), queryFn: () => api(path, { schema: AnyRecord }) });
}

export function useRequestOtp() {
  return useMutation({ mutationFn: (phone: string) => api("/auth/otp/request", { method: "POST", body: { phone }, schema: OtpRequestResult }) });
}

export function useVerifyOtp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { phone: string; code: string }) => api("/auth/otp/verify", { method: "POST", body: v, schema: OtpVerifyResult }),
    onSuccess: (r) => qc.setQueryData(qk.session, r.session),
  });
}

export function useCreateOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: CreateOrg) => api("/orgs", { method: "POST", body: v, schema: Session }),
    onSuccess: (s) => qc.setQueryData(qk.session, s),
  });
}

export function useAddRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (role: RoleFlag) => api("/orgs/current/roles", { method: "POST", body: { role }, schema: Session }),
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
