/**
 * In-browser store for the mock API. Starts EMPTY — there is no seed and never will be.
 * Persisted to localStorage so create flows survive a reload (DECISIONS.md #3).
 */
import type { Organization, User } from "@/lib/api/types";

export type MockMembership = { userId: string; orgId: string; role: "OWNER" | "MEMBER" | "COURIER" };
export type MockOtp = { phone: string; code: string; expiresAt: number; attempts: number; sentAt: number[] };
export type MockSession = { token: string; userId: string; activeOrgId: string | null };
export type AuditEvent = { id: string; at: string; actorUserId: string | null; entity: string; entityId: string; action: string; data?: unknown };

export type MockDb = {
  users: User[];
  orgs: Organization[];
  memberships: MockMembership[];
  otps: MockOtp[];
  sessions: MockSession[];
  events: AuditEvent[];
  /** Every other collection, keyed by name. Created lazily, always empty at start. */
  collections: Record<string, Array<{ id: string; orgId?: string } & Record<string, unknown>>>;
};

const KEY = "silo-mock-db";
const SESSION_KEY = "silo-mock-session";

function empty(): MockDb {
  return { users: [], orgs: [], memberships: [], otps: [], sessions: [], events: [], collections: {} };
}

let cache: MockDb | null = null;

export function db(): MockDb {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    cache = empty();
  }
  return cache!;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db()));
  } catch {
    /* storage full or blocked: keep in memory */
  }
}

export function resetDb() {
  cache = empty();
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export function currentToken(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(SESSION_KEY, token);
    else localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export function uid(prefix: string) {
  const rnd = crypto.getRandomValues(new Uint8Array(8));
  return prefix + "_" + Array.from(rnd, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Append-only event log (rule 4). Never mutated after write. */
export function appendEvent(e: Omit<AuditEvent, "id" | "at">) {
  db().events.push(Object.freeze({ ...e, id: uid("evt"), at: new Date().toISOString() }) as AuditEvent);
}

export function collection(name: string) {
  const d = db();
  return (d.collections[name] ??= []);
}
