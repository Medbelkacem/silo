import { describe, expect, it } from "vitest";
import { formatDA, normalizePhone } from "./format";

const plain = (s: string) => s.replace(/ /g, " ");

describe("formatDA", () => {
  it("groups thousands and appends DA", () => {
    expect(plain(formatDA(4500))).toBe("4 500 DA");
    expect(plain(formatDA(182400))).toBe("182 400 DA");
    expect(plain(formatDA(0))).toBe("0 DA");
    expect(plain(formatDA(1234567))).toBe("1 234 567 DA");
    expect(plain(formatDA(-2500))).toBe("-2 500 DA");
  });
});

describe("normalizePhone", () => {
  it("accepts Algerian mobiles in common shapes", () => {
    expect(normalizePhone("0555 12 34 56")).toBe("0555123456");
    expect(normalizePhone("+213 555 12 34 56")).toBe("0555123456");
    expect(normalizePhone("770123456")).toBe("0770123456");
  });
  it("rejects landlines and junk", () => {
    expect(normalizePhone("021 12 34 56")).toBeNull();
    expect(normalizePhone("0855123456")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
  });
});
