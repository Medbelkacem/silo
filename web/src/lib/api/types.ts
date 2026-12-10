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
  email: z.string(),
  name: z.string(),
  isAdmin: z.boolean(),
  isCourier: z.boolean(),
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
export const Register = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(2).max(80),
  orgName: z.string().max(120).optional(),
  wilaya: z.number().int().min(1).max(58).optional(),
  roles: z.array(RoleFlag).min(1),
});
export type Register = z.infer<typeof Register>;

/* ---------- search ---------- */
export const AvailabilityBand = z.enum(["AVAILABLE", "LIMITED", "OUT"]);
export const PriceTier = z.object({ minQty: z.number().int().positive(), unitPriceDa: z.number().int().nonnegative() });

export const ProductHit = z.object({
  id: z.string(),
  name: z.string(),
  photo: z.string().nullable(),
  seller: z.object({ id: z.string(), name: z.string(), verified: z.boolean(), rating: z.object({ count: z.number(), average: z.number().nullable() }).nullable().optional() }),
  categoryId: z.string(),
  tiers: z.array(PriceTier),
  minOrderQty: z.number().int().positive(),
  band: AvailabilityBand,
  exactStock: z.number().int().nullable(),
  wilaya: z.number().int(),
  deliveryDays: z.number().int().nullable(),
  distanceKm: z.number().nullable().optional(),
  isDemo: z.boolean().optional(),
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
  isDemo: z.boolean().optional(),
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

export const ProductDetail = ProductHit.extend({
  description: z.string(),
  brand: z.string(),
  sku: z.string(),
  unit: z.string(),
  weightG: z.number(),
  contents: z.string(),
  wilayas: z.array(z.number()),
  locations: z.array(z.object({ id: z.string(), wilaya: z.number(), commune: z.string() })),
});
export type ProductDetail = z.infer<typeof ProductDetail>;

export const SpaceDetail = SpaceHit.extend({ description: z.string(), minTermMonths: z.number(), status: z.string().optional() });
export type SpaceDetail = z.infer<typeof SpaceDetail>;

export const Quote = z.object({
  unitPriceDa: z.number().nullable(),
  goodsTotalDa: z.number().nullable(),
  companies: z.array(z.object({
    companyId: z.string(), companyName: z.string(), feeDa: z.number(), delayDays: z.number(), locationId: z.string(),
    pickup: z.object({ wilaya: z.number(), commune: z.string() }),
    distanceKm: z.number().nullable().optional(),
  })),
});
export type Quote = z.infer<typeof Quote>;

export const Parcel = z.object({
  id: z.string(),
  trackingCode: z.string(),
  trackingToken: z.string().nullable(),
  status: z.string(),
  failedAttempts: z.number(),
  codeLocked: z.boolean(),
  codAmountDa: z.number(),
  collectedDa: z.number().nullable(),
  collectionGapReason: z.string().nullable(),
  cashReceivedAt: z.string().nullable(),
  courier: z.object({ id: z.string(), name: z.string() }).nullable(),
});
export type Parcel = z.infer<typeof Parcel>;

export const Order = z.object({
  id: z.string(),
  number: z.string(),
  status: z.string(),
  createdAt: z.string(),
  destination: z.enum(["ME", "CUSTOMER"]),
  recipientName: z.string().nullable(),
  recipientPhone: z.string().nullable(),
  address: z.string().nullable(),
  landmark: z.string().nullable(),
  wilaya: z.number(),
  commune: z.string(),
  goodsTotalDa: z.number(),
  deliveryFeeDa: z.number(),
  resaleTotalDa: z.number().nullable(),
  codDa: z.number().nullable(),
  rejectReason: z.string().nullable(),
  items: z.array(z.object({ productId: z.string(), name: z.string(), qty: z.number(), unitPriceDa: z.number() })),
  buyer: z.object({ id: z.string(), name: z.string() }),
  seller: z.object({ id: z.string(), name: z.string() }),
  company: z.object({ id: z.string(), name: z.string() }),
  pickup: z.object({ wilaya: z.number(), commune: z.string(), name: z.string(), address: z.string().nullable() }),
  parcel: Parcel.nullable(),
  events: z.array(z.object({ action: z.string(), at: z.string(), data: z.unknown().optional() })).optional(),
});
export type Order = z.infer<typeof Order>;

export const SellerProduct = z.object({
  id: z.string(), sku: z.string(), name: z.string(), description: z.string(), brand: z.string(), categoryId: z.string(),
  photo: z.string().nullable(), weightG: z.number(), contents: z.string(), unit: z.string(), minOrderQty: z.number(),
  showExactStock: z.boolean(), status: z.string(), isDemo: z.boolean(),
  tiers: z.array(PriceTier),
  stock: z.array(z.object({ locationId: z.string(), name: z.string(), wilaya: z.number(), commune: z.string(), stockQty: z.number(), reservedQty: z.number() })),
});
export type SellerProduct = z.infer<typeof SellerProduct>;

export const Track = z.object({
  trackingCode: z.string(), status: z.string(), failedAttempts: z.number(), recipientName: z.string(), commune: z.string(),
  wilaya: z.number(), codDa: z.number(), company: z.string(), courier: z.string().nullable(), code: z.string().nullable(),
  events: z.array(z.object({ action: z.string(), at: z.string() })),
});
export type Track = z.infer<typeof Track>;

export const Offer = z.object({
  parcelId: z.string(),
  createdAt: z.string(),
  company: z.string(),
  pickup: z.object({ wilaya: z.number(), commune: z.string() }),
  dropoff: z.object({ wilaya: z.number(), commune: z.string() }),
  items: z.array(z.object({ name: z.string(), qty: z.number() })),
  feeDa: z.number(),
  codDa: z.number(),
});
export type Offer = z.infer<typeof Offer>;
