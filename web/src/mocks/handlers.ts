import { http, HttpResponse, delay } from "msw";
import { normalizePhone } from "@/lib/format";
import type { Organization, RoleFlag, Session } from "@/lib/api/types";
import { CreateOrg } from "@/lib/api/types";
import { appendEvent, collection, currentToken, db, save, setToken, uid } from "./db";

const A = (p: string) => `*/api${p}`;
const err = (status: number, code: string, message: string) => HttpResponse.json({ code, message }, { status });

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_PER_10MIN = 3;
const OTP_MAX_ATTEMPTS = 5;

const ADMIN_PHONES = (process.env.NEXT_PUBLIC_MOCK_ADMIN_PHONES ?? "")
  .split(",")
  .map((p) => normalizePhone(p.trim()))
  .filter(Boolean) as string[];

function sessionFor(token: string | null): Session | null {
  if (!token) return null;
  const d = db();
  const s = d.sessions.find((x) => x.token === token);
  if (!s) return null;
  const user = d.users.find((u) => u.id === s.userId);
  if (!user) return null;
  const memberships = d.memberships
    .filter((m) => m.userId === user.id)
    .map((m) => ({ orgId: m.orgId, orgName: d.orgs.find((o) => o.id === m.orgId)?.name ?? "", role: m.role }));
  const org = d.orgs.find((o) => o.id === s.activeOrgId) ?? null;
  return { user, org, memberships };
}

function requireSession() {
  const s = sessionFor(currentToken());
  if (!s) throw err(401, "unauthenticated", "Connexion requise");
  return s;
}

function applyRoles(org: Organization, roles: RoleFlag[]) {
  if (roles.includes("buyer")) org.isBuyer = true;
  if (roles.includes("seller")) org.isSeller = true;
  if (roles.includes("host")) org.isHost = true;
  if (roles.includes("company")) org.isCompany = true;
}

/**
 * Role-area collections (`/api/buyer/orders`, `/api/seller/products`, ...). Scoped to the
 * active organization and empty at start; later milestones replace them with real routes.
 */
const AREAS = new Set(["buyer", "seller", "host", "company", "courier"]);

const scopedList = http.get(A("/:area/:name"), ({ params }) => {
  if (!AREAS.has(String(params.area))) return undefined;
  try {
    const s = requireSession();
    const items = collection(`${params.area}/${params.name}`).filter((r) => !r.orgId || r.orgId === s.org?.id);
    return HttpResponse.json({ items, total: items.length });
  } catch (e) {
    return e as Response;
  }
});

const scopedDetail = http.get(A("/:area/:name/:id"), ({ params }) => {
  if (!AREAS.has(String(params.area))) return undefined;
  try {
    const s = requireSession();
    const it = collection(`${params.area}/${params.name}`).find((r) => r.id === params.id && (!r.orgId || r.orgId === s.org?.id));
    return it ? HttpResponse.json(it) : err(404, "not_found", "Introuvable");
  } catch (e) {
    return e as Response;
  }
});

export const ADMIN_COLLECTIONS = ["verifications", "categories", "listings", "disputes", "users", "audit"] as const;

const adminList = ADMIN_COLLECTIONS.map((name) =>
  http.get(A(`/admin/${name}`), () => {
    try {
      const s = requireSession();
      if (!s.user.isAdmin) return err(403, "forbidden", "Réservé à l'équipe Silo");
      const d = db();
      let items: unknown[] = collection(`admin-${name}`);
      if (name === "verifications") items = d.orgs.filter((o) => o.verification === "PENDING");
      if (name === "users") items = d.users;
      if (name === "audit") items = [...d.events].reverse();
      return HttpResponse.json({ items, total: items.length });
    } catch (e) {
      return e as Response;
    }
  }),
);

export const handlers = [
  /* ---------- auth (console SMS provider) ---------- */
  http.post(A("/auth/otp/request"), async ({ request }) => {
    await delay(250);
    const body = (await request.json()) as { phone?: string };
    const phone = normalizePhone(body.phone ?? "");
    if (!phone) return err(422, "invalid_phone", "Numéro invalide");
    const d = db();
    const now = Date.now();
    let otp = d.otps.find((o) => o.phone === phone);
    const recent = (otp?.sentAt ?? []).filter((t) => now - t < 10 * 60_000);
    if (recent.length >= OTP_MAX_PER_10MIN) return err(429, "rate_limited", "Trop de demandes, réessayez plus tard");
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    if (!otp) d.otps.push((otp = { phone, code, expiresAt: 0, attempts: 0, sentAt: [] }));
    Object.assign(otp, { code, expiresAt: now + OTP_TTL_MS, attempts: 0, sentAt: [...recent, now] });
    save();
    console.info(`[silo console SMS] ${phone}: votre code Silo est ${code}`);
    return HttpResponse.json({ sent: true, retryInSeconds: 60, devCode: code });
  }),

  http.post(A("/auth/otp/verify"), async ({ request }) => {
    await delay(250);
    const body = (await request.json()) as { phone?: string; code?: string };
    const phone = normalizePhone(body.phone ?? "");
    const d = db();
    const otp = d.otps.find((o) => o.phone === phone);
    if (!phone || !otp || otp.expiresAt < Date.now()) return err(400, "otp_expired", "Code expiré, demandez-en un nouveau");
    if (otp.attempts >= OTP_MAX_ATTEMPTS) return err(429, "otp_locked", "Trop d'essais, demandez un nouveau code");
    if (otp.code !== body.code) {
      otp.attempts++;
      save();
      return err(400, "otp_invalid", "Code incorrect");
    }
    d.otps = d.otps.filter((o) => o !== otp);
    let user = d.users.find((u) => u.phone === phone);
    const isNew = !user;
    if (!user) {
      user = { id: uid("usr"), phone, name: null, isAdmin: ADMIN_PHONES.includes(phone) };
      d.users.push(user);
      appendEvent({ actorUserId: user.id, entity: "user", entityId: user.id, action: "SIGNED_UP" });
    }
    const firstOrg = d.memberships.find((m) => m.userId === user!.id && m.role !== "COURIER")?.orgId ?? null;
    const token = uid("ses");
    d.sessions.push({ token, userId: user.id, activeOrgId: firstOrg });
    setToken(token);
    save();
    return HttpResponse.json({ isNew, session: sessionFor(token) });
  }),

  http.get(A("/auth/session"), () => {
    const s = sessionFor(currentToken());
    return s ? HttpResponse.json(s) : err(401, "unauthenticated", "Connexion requise");
  }),

  http.post(A("/auth/logout"), () => {
    const t = currentToken();
    const d = db();
    d.sessions = d.sessions.filter((s) => s.token !== t);
    setToken(null);
    save();
    return HttpResponse.json({ ok: true });
  }),

  /* ---------- organizations ---------- */
  http.post(A("/orgs"), async ({ request }) => {
    try {
      const s = requireSession();
      const parsed = CreateOrg.safeParse(await request.json());
      if (!parsed.success) return err(422, "invalid", "Champs invalides");
      const { userName, orgName, wilaya, roles } = parsed.data;
      const d = db();
      const user = d.users.find((u) => u.id === s.user.id)!;
      user.name = userName;
      const orgRoles = roles.filter((r) => r !== "courier");
      if (orgRoles.length === 0) {
        // Courier only: no organization; a delivery company links them later.
        save();
        return HttpResponse.json(sessionFor(currentToken()));
      }
      const org: Organization = {
        id: uid("org"), name: orgName, wilaya,
        isBuyer: false, isSeller: false, isHost: false, isCompany: false,
        verification: "UNVERIFIED", createdAt: new Date().toISOString(),
      };
      applyRoles(org, orgRoles);
      d.orgs.push(org);
      d.memberships.push({ userId: user.id, orgId: org.id, role: "OWNER" });
      d.sessions.find((x) => x.token === currentToken())!.activeOrgId = org.id;
      appendEvent({ actorUserId: user.id, entity: "organization", entityId: org.id, action: "CREATED", data: { roles: orgRoles } });
      save();
      return HttpResponse.json(sessionFor(currentToken()));
    } catch (e) {
      return e as Response;
    }
  }),

  http.post(A("/orgs/active"), async ({ request }) => {
    try {
      const s = requireSession();
      const { orgId } = (await request.json()) as { orgId: string };
      if (!s.memberships.some((m) => m.orgId === orgId)) return err(403, "forbidden", "Accès refusé");
      db().sessions.find((x) => x.token === currentToken())!.activeOrgId = orgId;
      save();
      return HttpResponse.json(sessionFor(currentToken()));
    } catch (e) {
      return e as Response;
    }
  }),

  http.post(A("/orgs/current/roles"), async ({ request }) => {
    try {
      const s = requireSession();
      if (!s.org) return err(409, "no_org", "Aucune organisation active");
      const { role } = (await request.json()) as { role: RoleFlag };
      const org = db().orgs.find((o) => o.id === s.org!.id)!;
      applyRoles(org, [role]);
      appendEvent({ actorUserId: s.user.id, entity: "organization", entityId: org.id, action: "ROLE_ADDED", data: { role } });
      save();
      return HttpResponse.json(sessionFor(currentToken()));
    } catch (e) {
      return e as Response;
    }
  }),

  /* ---------- search (public) ---------- */
  http.get(A("/search/products"), async () => {
    await delay(200);
    const items = collection("search-products");
    return HttpResponse.json({ items, total: items.length });
  }),
  http.get(A("/search/spaces"), async () => {
    await delay(200);
    const items = collection("search-spaces");
    return HttpResponse.json({ items, total: items.length });
  }),

  /* ---------- public detail ---------- */
  http.get(A("/products/:id"), () => err(404, "not_found", "Produit introuvable")),
  http.get(A("/spaces/:id"), () => err(404, "not_found", "Espace introuvable")),
  http.get(A("/track/:token"), () => err(404, "not_found", "Suivi introuvable")),

  ...adminList,
  scopedList,
  scopedDetail,
];
