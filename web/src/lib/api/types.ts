import { z } from "zod";

export const Verification = z.enum(["UNVERIFIED", "PENDING", "VERIFIED", "REJECTED"]);
export type Verification = z.infer<typeof Verification>;

export const Organization = z.object({
  id: z.string(),
  name: z.string(),
  wilaya: z.number().int().min(1).max(58),
  isSeller: z.boolean(),
  isBuyer: z.boolean(),
  isHost: z.boolean(),
  isCompany: z.boolean(),
  verification: Verification,
  createdAt: z.string(),
});
export type Organization = z.infer<typeof Organization>;

export const MembershipRole = z.enum(["OWNER", "MEMBER", "COURIER"]);
export const Membership = z.object({
  orgId: z.string(),
  orgName: z.string(),
  role: MembershipRole,
});
export type Membership = z.infer<typeof Membership>;

export const User = z.object({
  id: z.string(),
  phone: z.string(),
  name: z.string().nullable(),
  isAdmin: z.boolean(),
});
export type User = z.infer<typeof User>;

export const Session = z.object({
  user: User,
  org: Organization.nullable(),
  memberships: z.array(Membership),
});
export type Session = z.infer<typeof Session>;

export const RoleFlag = z.enum(["buyer", "seller", "host", "company", "courier"]);
export type RoleFlag = z.infer<typeof RoleFlag>;

/* ---------- auth ---------- */
export const OtpRequest = z.object({ phone: z.string() });
export const OtpRequestResult = z.object({ sent: z.literal(true), retryInSeconds: z.number(), devCode: z.string().optional() });
export const OtpVerify = z.object({ phone: z.string(), code: z.string().regex(/^\d{6}$/) });
export const OtpVerifyResult = z.object({ isNew: z.boolean(), session: Session });

export const CreateOrg = z.object({
  userName: z.string().min(2).max(80),
  orgName: z.string().min(2).max(120),
  wilaya: z.number().int().min(1).max(58),
  roles: z.array(RoleFlag).min(1),
});
export type CreateOrg = z.infer<typeof CreateOrg>;

/* ---------- search ---------- */
export const AvailabilityBand = z.enum(["AVAILABLE", "LIMITED", "OUT"]);
export const PriceTier = z.object({ minQty: z.number().int().positive(), unitPriceDa: z.number().int().nonnegative() });

export const ProductHit = z.object({
  id: z.string(),
  name: z.string(),
  photo: z.string().nullable(),
  seller: z.object({ id: z.string(), name: z.string(), verified: z.boolean() }),
  categoryId: z.string(),
  tiers: z.array(PriceTier),
  minOrderQty: z.number().int().positive(),
  band: AvailabilityBand,
  exactStock: z.number().int().nullable(),
  wilaya: z.number().int(),
  deliveryDays: z.number().int().nullable(),
});
export type ProductHit = z.infer<typeof ProductHit>;

export const SpaceHit = z.object({
  id: z.string(),
  title: z.string(),
  photo: z.string().nullable(),
  host: z.object({ id: z.string(), name: z.string(), verified: z.boolean() }),
  type: z.string(),
  surfaceM2: z.number().nullable(),
  palletPositions: z.number().int().nullable(),
  pricePerMonthDa: z.number().int(),
  services: z.array(z.string()),
  wilaya: z.number().int(),
  commune: z.string(),
  distanceKm: z.number().nullable(),
  geo: z.object({ lat: z.number(), lng: z.number() }).nullable(),
});
export type SpaceHit = z.infer<typeof SpaceHit>;

export const Page = <T extends z.ZodTypeAny>(item: T) => z.object({ items: z.array(item), total: z.number().int() });

export const ProductFilters = z.object({
  q: z.string().optional(),
  wilaya: z.coerce.number().int().optional(),
  category: z.string().optional(),
  priceMin: z.coerce.number().int().optional(),
  priceMax: z.coerce.number().int().optional(),
  minOrderMax: z.coerce.number().int().optional(),
  band: AvailabilityBand.optional(),
  verified: z.coerce.boolean().optional(),
  sort: z.enum(["relevance", "price", "distance", "availability"]).optional(),
});
export type ProductFilters = z.infer<typeof ProductFilters>;

export const SpaceFilters = z.object({
  q: z.string().optional(),
  wilaya: z.coerce.number().int().optional(),
  commune: z.string().optional(),
  surfaceMin: z.coerce.number().optional(),
  palletsMin: z.coerce.number().int().optional(),
  type: z.string().optional(),
  priceMax: z.coerce.number().int().optional(),
  services: z.string().optional(), // comma separated
  minTermMax: z.coerce.number().int().optional(),
  availableBy: z.string().optional(),
  sort: z.enum(["relevance", "price", "distance", "surface"]).optional(),
});
export type SpaceFilters = z.infer<typeof SpaceFilters>;

/** Generic row for the shell's list pages until each entity gets its own view. */
export const AnyRecord = z.record(z.string(), z.unknown()).and(z.object({ id: z.string() }));
export type AnyRecord = z.infer<typeof AnyRecord>;
