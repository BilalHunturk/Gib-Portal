import { dropDay, hoveredIndex, leavesForStrip, placeBar } from "../dragGeometry";

const days = [
  { date: "2026-12-21", rect: { x: 0, y: 100, width: 50, height: 60 } },
  { date: "2026-12-22", rect: { x: 50, y: 100, width: 50, height: 60 } },
];
const page = { date: "2026-12-23", rect: { x: 0, y: 160, width: 400, height: 500 } };

it("bırakılan yer: şeritteki gün, açık sayfa ya da boş", () => {
  expect(dropDay(days, 60, 120)).toBe("2026-12-22");
  expect(dropDay(days, 60, 300, page)).toBe("2026-12-23");
  expect(dropDay(days, 60, 300)).toBeNull();
  expect(dropDay(days, 300, 120, page)).toBeNull();
});

it("çubuk parmağın üstünde açılır, şeride değecekse altında", () => {
  expect(placeBar(600, 200, 900)).toBe(476);
  expect(placeBar(250, 200, 900)).toBe(298);
});

it("parmağın altındaki seçenek; şeride çıkınca sürükleme", () => {
  expect(hoveredIndex(476, 412, 20, 500, 5)).toBe(0);
  expect(hoveredIndex(476, 412, 395, 500, 5)).toBe(4);
  expect(hoveredIndex(476, 412, 20, 600, 5)).toBeNull();
  expect(leavesForStrip(476, 200, 150)).toBe(true);
  expect(leavesForStrip(476, 200, 300)).toBe(false);
  expect(leavesForStrip(210, 200, 190)).toBe(false);
});
