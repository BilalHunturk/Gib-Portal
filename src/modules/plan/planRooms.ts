import type { PlanDrawing } from "./plan.types";
import { Point, crosses, distance, nodePosition, wallEnds } from "./planSnap";

/**
 * Hangi nokta hangi odada? Çizim küçük karelere bölünür ve duvarı kesmeden
 * birbirine ulaşan kareler aynı oda sayılır. Böylece eğik, iç içe veya yarım
 * kalmış duvarlarda da çalışır; açık kalan yerde iki alan birleşir.
 */

const CELL = 10;
const MAX_CELLS = 250;

type RoomOf = (p: Point) => number;

function buildRooms(d: PlanDrawing): RoomOf {
  const points: Point[] = [...d.nodes.map((n) => nodePosition(d, n.id)), ...d.labels, ...d.equipment];
  if (!points.length) return () => 0;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const cell = Math.max(CELL, Math.max(spanX, spanY) / MAX_CELLS);
  // Kare ortaları ızgara çizgilerine (duvarlara) denk gelmesin diye yarım kare kaydırılır.
  const x0 = Math.floor(Math.min(...xs) / CELL) * CELL - 2 * cell;
  const y0 = Math.floor(Math.min(...ys) / CELL) * CELL - 2 * cell;
  const cols = Math.ceil(spanX / cell) + 5;
  const rows = Math.ceil(spanY / cell) + 5;
  const center = (cx: number, cy: number): Point => ({ x: x0 + (cx + 0.5) * cell, y: y0 + (cy + 0.5) * cell });
  const colOf = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor((x - x0) / cell)));
  const rowOf = (y: number) => Math.min(rows - 1, Math.max(0, Math.floor((y - y0) / cell)));

  const walls = d.walls.map((w) => wallEnds(d, w.id));
  const right = new Uint8Array(cols * rows);
  const down = new Uint8Array(cols * rows);
  for (const [a, b] of walls) {
    const cx1 = Math.min(cols - 1, colOf(Math.max(a.x, b.x)) + 1);
    const cy1 = Math.min(rows - 1, rowOf(Math.max(a.y, b.y)) + 1);
    for (let cy = Math.max(0, rowOf(Math.min(a.y, b.y)) - 1); cy <= cy1; cy++) {
      for (let cx = Math.max(0, colOf(Math.min(a.x, b.x)) - 1); cx <= cx1; cx++) {
        const c = center(cx, cy);
        if (crosses(a, b, c, center(cx + 1, cy))) right[cy * cols + cx] = 1;
        if (crosses(a, b, c, center(cx, cy + 1))) down[cy * cols + cx] = 1;
      }
    }
  }

  const room = new Int32Array(cols * rows);
  let count = 0;
  for (let start = 0; start < room.length; start++) {
    if (room[start]) continue;
    room[start] = ++count;
    const stack = [start];
    while (stack.length) {
      const i = stack.pop()!;
      const cx = i % cols;
      const next = [
        cx + 1 < cols && !right[i] ? i + 1 : -1,
        cx > 0 && !right[i - 1] ? i - 1 : -1,
        i + cols < room.length && !down[i] ? i + cols : -1,
        i >= cols && !down[i - cols] ? i - cols : -1,
      ];
      for (const n of next) {
        if (n >= 0 && !room[n]) {
          room[n] = count;
          stack.push(n);
        }
      }
    }
  }

  return (p) => {
    // Duvar dibindeki nokta, karesinin ortası duvarın öbür yanındaysa da doğru odaya düşsün.
    const near: Array<{ i: number; c: Point }> = [];
    for (let cy = rowOf(p.y) - 1; cy <= rowOf(p.y) + 1; cy++) {
      for (let cx = colOf(p.x) - 1; cx <= colOf(p.x) + 1; cx++) {
        if (cx >= 0 && cy >= 0 && cx < cols && cy < rows) near.push({ i: cy * cols + cx, c: center(cx, cy) });
      }
    }
    near.sort((m, n) => distance(m.c, p) - distance(n.c, p));
    const clear = near.find(({ c }) => !walls.some(([a, b]) => crosses(a, b, p, c)));
    return room[(clear ?? near[0]).i];
  };
}

const cache = new WeakMap<PlanDrawing, RoomOf>();

function roomsOf(d: PlanDrawing): RoomOf {
  let rooms = cache.get(d);
  if (!rooms) cache.set(d, (rooms = buildRooms(d)));
  return rooms;
}

/** Her ekipman için aynı odadaki en yakın yazı (yoksa kayıt yok). `hidden`: sayılmayacak yazılar. */
export function equipmentLabels(d: PlanDrawing, hidden: ReadonlySet<string> = new Set()): Record<string, string> {
  const roomOf = roomsOf(d);
  const labels = d.labels.filter((l) => !hidden.has(l.id)).map((l) => ({ ...l, room: roomOf(l) }));
  const result: Record<string, string> = {};
  for (const e of d.equipment) {
    const room = roomOf(e);
    const same = labels.filter((l) => l.room === room).sort((a, b) => distance(a, e) - distance(b, e));
    if (same.length) result[e.id] = same[0].id;
  }
  return result;
}
