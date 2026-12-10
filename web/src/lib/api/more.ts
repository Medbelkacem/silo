import { z } from "zod";

export const OfferT = z.object({
  id: z.string(), requestId: z.string(), status: z.string(), unitPriceDa: z.number(), qty: z.number().nullable(), totalDa: z.number(),
  message: z.string(), createdAt: z.string(),
  seller: z.object({ id: z.string(), name: z.string(), wilaya: z.number() }),
  product: z.object({ id: z.string(), name: z.string(), unit: z.string() }).nullable(),
  space: z.object({ id: z.string(), title: z.string(), wilaya: z.number(), commune: z.string() }).nullable(),
  request: z.object({ id: z.string(), title: z.string(), buyer: z.string(), status: z.string() }).optional(),
});
export type OfferT = z.infer<typeof OfferT>;

export const RequestT = z.object({
  id: z.string(), kind: z.enum(["PRODUCT", "SPACE"]), title: z.string(), description: z.string(), categoryId: z.string().nullable(),
  qty: z.number().nullable(), targetPriceDa: z.number().nullable(), wilaya: z.number(), neededBy: z.string().nullable(),
  surfaceM2: z.number().nullable(), spaceType: z.string().nullable(), budgetDa: z.number().nullable(), status: z.string(),
  createdAt: z.string(), buyer: z.object({ id: z.string(), name: z.string() }), offerCount: z.number(), matchedCount: z.number(),
  offers: z.array(OfferT).optional(),
});
export type RequestT = z.infer<typeof RequestT>;

export const BookingT = z.object({
  id: z.string(), status: z.string(), createdAt: z.string(), startDate: z.string(), endDate: z.string(), months: z.number(),
  surfaceM2: z.number().nullable(), pallets: z.number().nullable(), priceDa: z.number(), totalDa: z.number(), message: z.string(),
  agreement: z.string().nullable(), locationId: z.string().nullable(),
  space: z.object({ id: z.string(), title: z.string(), type: z.string(), wilaya: z.number(), commune: z.string(), address: z.string().nullable(), host: z.string(), hostId: z.string() }),
  merchant: z.object({ id: z.string(), name: z.string() }),
});
export type BookingT = z.infer<typeof BookingT>;

export const TransferT = z.object({
  id: z.string(), reference: z.string(), status: z.string(), createdAt: z.string(), bookingId: z.string(),
  space: z.object({ id: z.string(), title: z.string(), commune: z.string(), wilaya: z.number() }), merchant: z.string(),
  from: z.object({ name: z.string(), wilaya: z.number(), commune: z.string() }),
  items: z.array(z.object({ productId: z.string(), name: z.string(), qtySent: z.number(), qtyReceived: z.number().nullable() })),
});
export type TransferT = z.infer<typeof TransferT>;

export const LineT = z.object({
  id: z.string(), kind: z.string(), amountDa: z.number(), status: z.string(), note: z.string(), dueDate: z.string().nullable(),
  paidAt: z.string().nullable(), orderId: z.string().nullable(), bookingId: z.string().nullable(), createdAt: z.string(),
  party: z.object({ id: z.string(), name: z.string() }), payer: z.object({ id: z.string(), name: z.string() }),
});
export const DisputeT = z.object({
  id: z.string(), status: z.string(), reason: z.string(), resolution: z.string().nullable(), createdAt: z.string(),
  orderId: z.string().nullable(), bookingId: z.string().nullable(), subject: z.string().nullable(), openedBy: z.string(),
});
export const list = <T extends z.ZodTypeAny>(t: T) => z.object({ items: z.array(t), total: z.number() });
