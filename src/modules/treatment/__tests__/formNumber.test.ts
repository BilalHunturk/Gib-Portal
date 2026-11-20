import { nextFormNumber } from "../formNumber";

describe("nextFormNumber", () => {
  it("starts the year at 0001", () => {
    expect(nextFormNumber(2026, [])).toBe("2026-0001");
  });

  it("continues after the highest number of the same year and never fills gaps", () => {
    expect(nextFormNumber(2026, ["2026-0001", "2026-0007", "2025-0099"])).toBe("2026-0008");
  });

  it("restarts at 0001 in a new year", () => {
    expect(nextFormNumber(2027, ["2026-0120"])).toBe("2027-0001");
  });

  it("ignores malformed entries", () => {
    expect(nextFormNumber(2026, ["abc", "", "2026-12"])).toBe("2026-0001");
  });
});
