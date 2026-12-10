/**
 * State machines — one transition map per entity (brief §9). The backend mirrors this
 * file in api/app/domain/transitions.py; both are tested against the same table.
 */
export const REQUEST = {
  OPEN: ["MATCHED", "EXPIRED", "CLOSED"],
  MATCHED: ["CLOSED", "EXPIRED"],
  EXPIRED: [],
  CLOSED: [],
} as const;

export const OFFER = {
  SENT: ["ACCEPTED", "DECLINED", "WITHDRAWN", "EXPIRED"],
  ACCEPTED: [],
  DECLINED: [],
  WITHDRAWN: [],
  EXPIRED: [],
} as const;

export const ORDER = {
  PLACED: ["CONFIRMED", "REJECTED", "CANCELLED"],
  CONFIRMED: ["IN_DELIVERY", "CANCELLED"],
  IN_DELIVERY: ["COMPLETED", "RETURNED"],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
  RETURNED: [],
} as const;

export const BOOKING = {
  REQUESTED: ["ACCEPTED", "DECLINED", "CANCELLED"],
  ACCEPTED: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["ENDED", "CANCELLED"],
  DECLINED: [],
  CANCELLED: [],
  ENDED: [],
} as const;

export const STOCK_TRANSFER = {
  CREATED: ["IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["RECEIVED", "CANCELLED"],
  RECEIVED: [],
  CANCELLED: [],
} as const;

export const PARCEL = {
  CREATED: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["PICKED_UP", "CREATED", "CANCELLED"],
  PICKED_UP: ["OUT_FOR_DELIVERY", "AT_PICKUP_POINT"],
  OUT_FOR_DELIVERY: ["DELIVERED", "DELIVERY_FAILED", "AT_PICKUP_POINT"],
  AT_PICKUP_POINT: ["DELIVERED", "RETURN_IN_TRANSIT"],
  DELIVERY_FAILED: ["OUT_FOR_DELIVERY", "RETURN_IN_TRANSIT"],
  RETURN_IN_TRANSIT: ["RETURNED"],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
} as const;

export const MACHINES = {
  request: REQUEST,
  offer: OFFER,
  order: ORDER,
  booking: BOOKING,
  stockTransfer: STOCK_TRANSFER,
  parcel: PARCEL,
} as const;

export type Machine = keyof typeof MACHINES;
export type StateOf<M extends Machine> = keyof (typeof MACHINES)[M] & string;

export const MAX_DELIVERY_ATTEMPTS = 3;

export function canTransition<M extends Machine>(machine: M, from: StateOf<M>, to: StateOf<M>): boolean {
  const map = MACHINES[machine] as unknown as Record<string, readonly string[]>;
  return (map[from] ?? []).includes(to);
}

/**
 * Parcel guard: after a failure, a new attempt is allowed only while attempts < 3;
 * the third failure moves the parcel to RETURN_IN_TRANSIT automatically.
 */
export function nextParcelStateAfterFailure(failedAttempts: number): "DELIVERY_FAILED" | "RETURN_IN_TRANSIT" {
  return failedAttempts >= MAX_DELIVERY_ATTEMPTS ? "RETURN_IN_TRANSIT" : "DELIVERY_FAILED";
}

export function canRetryDelivery(failedAttempts: number): boolean {
  return failedAttempts < MAX_DELIVERY_ATTEMPTS;
}

export class TransitionError extends Error {
  constructor(machine: string, from: string, to: string) {
    super(`${machine}: ${from} -> ${to} is not allowed`);
  }
}

export function assertTransition<M extends Machine>(machine: M, from: StateOf<M>, to: StateOf<M>) {
  if (!canTransition(machine, from, to)) throw new TransitionError(machine, from, to);
}
