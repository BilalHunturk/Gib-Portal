import { addMonths, longDayLabel, monthAccusative, nearestWorkDay, nextWorkDay, sameDayInMonth, weekOf } from "../calendar";

it("ayın aynı günü; kısa ayda son gün, artık yıl", () => {
  expect(sameDayInMonth("2026-12-12", "2027-01")).toBe("2027-01-12");
  expect(sameDayInMonth("2026-12-31", "2027-02")).toBe("2027-02-28");
  expect(sameDayInMonth("2027-12-31", "2028-02")).toBe("2028-02-29");
});

it("ay eklemek yıl sınırını geçer", () => {
  expect(addMonths("2026-12", 1)).toBe("2027-01");
  expect(addMonths("2027-01", -1)).toBe("2026-12");
});

it("en yakın iş günü: eşitlikte sonraki, ay dışına çıkmaz", () => {
  expect(nearestWorkDay("2027-01-17", [6])).toBe("2027-01-18");
  expect(nearestWorkDay("2027-01-31", [6])).toBe("2027-01-30");
  expect(nearestWorkDay("2027-01-16", [5, 6])).toBe("2027-01-15");
  expect(nearestWorkDay("2027-01-12", [6])).toBe("2027-01-12");
  expect(nearestWorkDay("2027-01-17", [0, 1, 2, 3, 4, 5, 6])).toBe("2027-01-17");
});

it("sonraki iş günü kapalı günü, ayı ve yılı geçer", () => {
  expect(nextWorkDay("2027-01-16", [6])).toBe("2027-01-18");
  expect(nextWorkDay("2027-01-30", [6])).toBe("2027-02-01");
  expect(nextWorkDay("2026-12-31", [6])).toBe("2027-01-01");
  expect(nextWorkDay("2027-01-17", [0, 1, 2, 3, 4, 5, 6])).toBe("2027-01-18");
});

it("hafta pazartesi başlar; yazılar Türkçe", () => {
  expect(weekOf("2027-01-01")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  expect(longDayLabel("2026-12-23")).toBe("23 Aralık Çarşamba");
  expect(["2027-01", "2027-07", "2027-09", "2027-10"].map(monthAccusative)).toEqual(["Ocak'ı", "Temmuz'u", "Eylül'ü", "Ekim'i"]);
});
