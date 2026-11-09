import { createUuid, isUuid } from "../uuid";

describe("createUuid", () => {
  it("geçerli v4 UUID üretir", () => {
    const value = createUuid();

    expect(isUuid(value)).toBe(true);
    expect(value[14]).toBe("4");
  });

  it("crypto yokken de geçerli ve benzersiz UUID üretir", () => {
    const original = (globalThis as any).crypto;
    Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });

    try {
      const values = new Set(Array.from({ length: 500 }, () => createUuid()));

      expect(values.size).toBe(500);
      values.forEach((v) => expect(isUuid(v)).toBe(true));
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: original, configurable: true });
    }
  });
});
