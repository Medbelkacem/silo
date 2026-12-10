import { describe, expect, it } from "vitest";
import { MACHINES, assertTransition, canRetryDelivery, canTransition, nextParcelStateAfterFailure } from "./transitions";

describe("transition maps", () => {
  it("every target state is itself a known state", () => {
    for (const [name, map] of Object.entries(MACHINES)) {
      const states = new Set(Object.keys(map));
      for (const [from, tos] of Object.entries(map as Record<string, readonly string[]>)) {
        for (const to of tos) expect(states.has(to), `${name}: ${from} -> ${to}`).toBe(true);
      }
    }
  });

  it("order follows the brief", () => {
    expect(canTransition("order", "PLACED", "CONFIRMED")).toBe(true);
    expect(canTransition("order", "PLACED", "IN_DELIVERY")).toBe(false);
    expect(canTransition("order", "CONFIRMED", "CANCELLED")).toBe(true);
    expect(canTransition("order", "IN_DELIVERY", "RETURNED")).toBe(true);
    expect(canTransition("order", "COMPLETED", "RETURNED")).toBe(false);
  });

  it("booking becomes ACTIVE only after ACCEPTED", () => {
    expect(canTransition("booking", "REQUESTED", "ACTIVE")).toBe(false);
    expect(canTransition("booking", "ACCEPTED", "ACTIVE")).toBe(true);
    expect(canTransition("booking", "ACTIVE", "ENDED")).toBe(true);
  });

  it("parcel can be unassigned, not picked up twice", () => {
    expect(canTransition("parcel", "ASSIGNED", "CREATED")).toBe(true);
    expect(canTransition("parcel", "PICKED_UP", "ASSIGNED")).toBe(false);
    expect(canTransition("parcel", "DELIVERED", "DELIVERY_FAILED")).toBe(false);
    expect(() => assertTransition("parcel", "CREATED", "DELIVERED")).toThrow();
  });

  it("third failed attempt sends the parcel back", () => {
    expect(nextParcelStateAfterFailure(1)).toBe("DELIVERY_FAILED");
    expect(nextParcelStateAfterFailure(2)).toBe("DELIVERY_FAILED");
    expect(nextParcelStateAfterFailure(3)).toBe("RETURN_IN_TRANSIT");
    expect(canRetryDelivery(2)).toBe(true);
    expect(canRetryDelivery(3)).toBe(false);
  });

  it("terminal states have no exits", () => {
    for (const s of ["DELIVERED", "RETURNED", "CANCELLED"] as const) expect(MACHINES.parcel[s]).toHaveLength(0);
    expect(MACHINES.offer.ACCEPTED).toHaveLength(0);
    expect(MACHINES.stockTransfer.RECEIVED).toHaveLength(0);
  });
});
