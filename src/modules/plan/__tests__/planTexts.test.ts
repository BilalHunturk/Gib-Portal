import type { PlanDrawing } from "../plan.types";
import { addDoor, addEquipment, addLabel, emptyDrawing, finishChain, tapWall } from "../planDrawing";
import { placeTexts } from "../planTexts";

const SIZES = { font: 14, lineHeight: 16, symbolR: 13, doorK: 1 };

/** 400 x 200 oda. */
function room(): PlanDrawing {
  let d = emptyDrawing();
  for (const [x, y] of [[0, 0], [400, 0], [400, 200], [0, 200]]) d = tapWall(d, { x, y }, 12);
  return finishChain(d);
}
const put = (d: PlanDrawing, x: number, y: number) => addEquipment(d, "kemirgen", { x, y }, d.equipment);
const codes = (d: PlanDrawing) => Object.values(placeTexts(d, 1, SIZES).codes);
const labels = (d: PlanDrawing) => Object.values(placeTexts(d, 1, SIZES).labels);

it("boş yerde kod sağda durur, sağ duvarda sola geçer", () => {
  const [open, atWall] = codes(put(put(room(), 100, 100), 380, 100));
  expect(open).toEqual({ x: 117, y: 100, anchor: "start" });
  expect(atWall).toEqual({ x: 363, y: 100, anchor: "end" });
});

it("yan yana ekipmanların kodları birbirinin üstüne gelmez", () => {
  const [left, right] = codes(put(put(room(), 100, 100), 135, 100));
  expect(left.anchor).toBe("end");
  expect(right.anchor).toBe("start");
});

it("iki yanı da doluysa kod alta iner", () => {
  const [, middle] = codes(put(put(put(room(), 65, 100), 100, 100), 135, 100));
  expect(middle).toMatchObject({ x: 100, anchor: "middle" });
});

it("işaretin üstüne gelen oda adı kayar, boştaki kaymaz", () => {
  expect(labels(addLabel(room(), { x: 100, y: 100 }, "Depo"))[0]).toEqual({ x: 100, y: 100, lines: ["Depo"] });
  const [moved] = labels(put(addLabel(room(), { x: 100, y: 100 }, "Depo"), 100, 100));
  expect(Math.abs(moved.y - 100)).toBeGreaterThanOrEqual(20);
});

it("oda adı duvarın öbür yanına geçmez", () => {
  const d = put(addLabel(room(), { x: 200, y: 185 }, "Depo"), 200, 178);
  expect(labels(d)[0].y).toBeLessThan(200);
});

it("parmakla tutulan yazı kaymaz", () => {
  const d = put(addLabel(room(), { x: 100, y: 100 }, "Depo"), 100, 100);
  const { labels: held } = placeTexts(d, 1, SIZES, { heldLabel: d.labels[0].id });
  expect(held[d.labels[0].id]).toMatchObject({ x: 100, y: 100 });
});

it("kod kapı okunun üstüne ve sayfanın dışına çıkmaz", () => {
  const byDoor = put(addDoor(room(), { x: 400, y: 100 }, 12), 372, 100);
  expect(codes(byDoor)[0].anchor).toBe("end");
  const d = put(emptyDrawing(), 100, 100);
  const placed = placeTexts(d, 1, SIZES, { bounds: { x0: 0, y0: 0, x1: 120, y1: 200 } });
  expect(Object.values(placed.codes)[0].anchor).toBe("end");
});
