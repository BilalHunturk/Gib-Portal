import { PlanDrawing, equipmentCode } from "./plan.types";
import { labelLines } from "./planShapes";
import { Point, crosses, pointOnWall, wallEnds } from "./planSnap";

/**
 * Krokideki yazıların yeri. Ekipman kodu işaretin boş olan yanına konur, oda adı
 * bir işaretin ya da duvarın üstüne geliyorsa biraz kaydırılır. Kayıtlı çizim
 * değişmez; ekran ve PDF aynı kuralı kullanır.
 */

type Box = { x0: number; y0: number; x1: number; y1: number };

export type TextSizes = {
  font: number;
  lineHeight: number;
  /** Ekipman işaretinin yarıçapı. */
  symbolR: number;
  /** Kapı okunun büyüklük çarpanı (bkz. doorArrow). */
  doorK: number;
};

export type PlacedLabel = Point & { lines: string[] };
export type PlacedCode = Point & { anchor: "start" | "middle" | "end" };
export type PlacedTexts = { labels: Record<string, PlacedLabel>; codes: Record<string, PlacedCode> };

const GAP = 4;
const CHAR_WIDTH = 0.58;
const BOLD_CHAR_WIDTH = 0.66;

/** Üst üste binmenin ağırlığı; duvara değmek, başka yazının üstünde olmaktan iyidir. */
const COST = { wall: 4, door: 6, symbol: 10, text: 12, outside: 30, otherRoom: 100 };

const boxAt = (x: number, y: number, width: number, height: number): Box => ({
  x0: x - width / 2,
  y0: y - height / 2,
  x1: x + width / 2,
  y1: y + height / 2,
});

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Doğru parçası kutudan geçiyor mu? */
function touches([a, b]: [Point, Point], box: Box): boolean {
  let from = 0;
  let to = 1;
  for (const [start, delta, min, max] of [
    [a.x, b.x - a.x, box.x0, box.x1],
    [a.y, b.y - a.y, box.y0, box.y1],
  ]) {
    if (Math.abs(delta) < 1e-9) {
      if (start < min || start > max) return false;
      continue;
    }
    const t1 = (min - start) / delta;
    const t2 = (max - start) / delta;
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
  }
  return from <= to;
}

/** Cezası en az olan aday; eşitlikte önce gelen. */
function best<T>(candidates: T[], cost: (c: T) => number): T {
  let winner = candidates[0];
  let lowest = Infinity;
  for (const candidate of candidates) {
    const value = cost(candidate);
    if (value < lowest) {
      winner = candidate;
      lowest = value;
    }
    if (lowest === 0) break;
  }
  return winner;
}

/**
 * Yerler `nokta * scale` düzlemindedir; çağıran kendi kaydırmasını ekler.
 * `bounds` verilirse yazı onun dışına taşmaz. `heldLabel` parmakla tutulan
 * yazıdır, parmağın altından kaçmasın diye kaydırılmaz.
 */
export function placeTexts(
  d: PlanDrawing,
  scale: number,
  sizes: TextSizes,
  { bounds, heldLabel }: { bounds?: Box; heldLabel?: string } = {}
): PlacedTexts {
  const { font, lineHeight, symbolR, doorK } = sizes;
  const at = (p: Point): Point => ({ x: p.x * scale, y: p.y * scale });

  const walls = d.walls.map((w) => wallEnds(d, w.id).map(at) as [Point, Point]);
  const doors = d.doors.map((door) => {
    const [a, b] = wallEnds(d, door.wallId);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
    const center = at(pointOnWall(d, door.wallId, door.t));
    return boxAt(center.x, center.y, 2 * doorK * (24 * cos + 8 * sin), 2 * doorK * (24 * sin + 8 * cos));
  });
  const symbols = d.equipment.map((e) => ({ id: e.id, box: boxAt(e.x * scale, e.y * scale, symbolR * 2, symbolR * 2) }));
  const texts: Box[] = [];

  const count = (boxes: Box[], box: Box) => boxes.reduce((n, other) => n + (overlaps(box, other) ? 1 : 0), 0);
  const costOf = (box: Box, ownSymbol?: string) =>
    COST.wall * walls.filter((w) => touches(w, box)).length +
    COST.door * count(doors, box) +
    COST.symbol * symbols.filter((s) => s.id !== ownSymbol && overlaps(box, s.box)).length +
    COST.text * count(texts, box) +
    (bounds && (box.x0 < bounds.x0 || box.y0 < bounds.y0 || box.x1 > bounds.x1 || box.y1 > bounds.y1) ? COST.outside : 0);

  const labels: PlacedTexts["labels"] = {};
  for (const label of d.labels) {
    const lines = labelLines(d, label, font / scale);
    const width = Math.max(...lines.map((l) => l.length)) * font * CHAR_WIDTH;
    const height = font + (lines.length - 1) * lineHeight;
    const home = at(label);
    // Dokunma payının içinde kalacak kadar kayar; yazı göründüğü yerden tutulabilir.
    const steps = label.id === heldLabel ? [] : [0.75, 1.5].map((n) => n * lineHeight);
    const spots = [
      home,
      ...steps.flatMap((s) =>
        [[0, 1], [0, -1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([x, y]) => ({
          x: home.x + x * s,
          y: home.y + y * s,
        }))
      ),
    ];
    const spot = best(spots, (p) => {
      const leavesRoom = p !== home && walls.some(([a, b]) => crosses(home, p, a, b));
      return costOf(boxAt(p.x, p.y, width, height)) + (leavesRoom ? COST.otherRoom : 0);
    });
    texts.push(boxAt(spot.x, spot.y, width, height));
    labels[label.id] = { ...spot, lines };
  }

  const codes: PlacedTexts["codes"] = {};
  for (const item of d.equipment) {
    const width = equipmentCode(item).length * font * BOLD_CHAR_WIDTH;
    const p = at(item);
    const side = symbolR + GAP;
    const above = symbolR + GAP / 2 + font / 2;
    const spots: Array<PlacedCode & { box: Box }> = [
      { x: p.x + side, y: p.y, anchor: "start", box: boxAt(p.x + side + width / 2, p.y, width, font) },
      { x: p.x - side, y: p.y, anchor: "end", box: boxAt(p.x - side - width / 2, p.y, width, font) },
      { x: p.x, y: p.y + above, anchor: "middle", box: boxAt(p.x, p.y + above, width, font) },
      { x: p.x, y: p.y - above, anchor: "middle", box: boxAt(p.x, p.y - above, width, font) },
    ];
    const { box, ...spot } = best(spots, (s) => costOf(s.box, item.id));
    texts.push(box);
    codes[item.id] = spot;
  }

  return { labels, codes };
}
