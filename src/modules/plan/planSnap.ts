import type { PlanDrawing } from "./plan.types";

export type Point = { x: number; y: number };
export type Snap = Point & { nodeId?: string; wallId?: string; t?: number };

/** Izgara aralığı (dünya birimi; yakınlaştırma 1 iken ekran noktası). */
export const GRID = 20;
/** Yalnız neredeyse düz (~5°'den az eğik) kenar düzleştirilir; bilerek eğik çizilen eğik kalır. */
const STRAIGHT_SLOPE = 0.0875;

const side = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
const within = (a: Point, b: Point, c: Point) =>
  Math.min(a.x, b.x) <= c.x && c.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= c.y && c.y <= Math.max(a.y, b.y);

/** a-b ile c-d doğru parçaları kesişiyor (ya da değiyor) mu? */
export function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const s1 = side(a, b, c);
  const s2 = side(a, b, d);
  const s3 = side(c, d, a);
  const s4 = side(c, d, b);
  if (s1 !== s2 && s3 !== s4) return true;
  return (!s1 && within(a, b, c)) || (!s2 && within(a, b, d)) || (!s3 && within(c, d, a)) || (!s4 && within(c, d, b));
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const clean = (n: number) => Math.round(n * 1000) / 1000 + 0;
const toStep = (n: number, step: number) => Math.round(n / step) * step + 0;
/** Yakınlaştırınca (2 kat ve üstü) yarım kareye yapışır; yoksa ekranda belirgin eğimler ızgarada kaybolur. */
const gridStep = (tol: number) => (tol <= 11 ? GRID / 2 : GRID);

/** Noktanın gerçek yeri; duvara bağlıysa duvarın o anki konumundan hesaplanır. */
export function nodePosition(d: PlanDrawing, id: string): Point {
  const node = d.nodes.find((n) => n.id === id);
  if (!node) throw new Error(`Nokta bulunamadı: ${id}`);
  return node.wallId === undefined ? { x: node.x, y: node.y } : pointOnWall(d, node.wallId, node.t);
}

export function wallEnds(d: PlanDrawing, wallId: string): [Point, Point] {
  const wall = d.walls.find((w) => w.id === wallId);
  if (!wall) throw new Error(`Duvar bulunamadı: ${wallId}`);
  return [nodePosition(d, wall.a), nodePosition(d, wall.b)];
}

export function pointOnWall(d: PlanDrawing, wallId: string, t: number): Point {
  const [a, b] = wallEnds(d, wallId);
  const p = lerp(a, b, t);
  return { x: clean(p.x), y: clean(p.y) };
}

function projectT(a: Point, b: Point, p: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return 0;
  return Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
}

/** p'ye en yakın duvar (tol içindeyse). */
export function nearestWall(d: PlanDrawing, p: Point, tol: number): string | null {
  let best: string | null = null;
  let bestDist = tol;
  for (const wall of d.walls) {
    const [a, b] = wallEnds(d, wall.id);
    const dist = distance(p, lerp(a, b, projectT(a, b, p)));
    if (dist <= bestDist) {
      best = wall.id;
      bestDist = dist;
    }
  }
  return best;
}

export function nearestNode(d: PlanDrawing, p: Point, tol: number): string | null {
  let best: string | null = null;
  let bestDist = tol;
  for (const node of d.nodes) {
    const dist = distance(p, nodePosition(d, node.id));
    if (dist <= bestDist) {
      best = node.id;
      bestDist = dist;
    }
  }
  return best;
}

/** Duvar üstündeki yer (0–1). Önceki noktadan gelen düz çizgi yakınsa ona, yoksa ızgaraya yapışır. */
export function snapToWall(d: PlanDrawing, wallId: string, p: Point, tol: number, prev?: Point): number {
  const [a, b] = wallEnds(d, wallId);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const step = gridStep(tol);

  if (prev) {
    const touched = lerp(a, b, projectT(a, b, p));
    const crossings = [
      Math.abs(dy) > 1e-6 ? (prev.y - a.y) / dy : NaN, // yataydan gelen çizgi
      Math.abs(dx) > 1e-6 ? (prev.x - a.x) / dx : NaN, // dikeyden gelen çizgi
    ].filter((t) => t >= 0 && t <= 1);
    const near = crossings
      .map((t) => ({ t, at: lerp(a, b, t) }))
      .filter(({ at }) => {
        const length = distance(at, prev);
        const shift = distance(at, touched);
        return length > 1 && shift <= Math.min(tol * 1.5, Math.max(step / 2, length * STRAIGHT_SLOPE));
      })
      .sort((m, n) => distance(m.at, p) - distance(n.at, p))[0];
    if (near) return near.t;
  }

  if (Math.abs(dy) < 1e-6) return projectT(a, b, { x: toStep(p.x, step), y: a.y });
  if (Math.abs(dx) < 1e-6) return projectT(a, b, { x: a.x, y: toStep(p.y, step) });
  return projectT(a, b, p);
}

/** Boş yer: düzleştir, sonra var olan köşelerle hizala, olmazsa ızgaraya yapıştır. */
export function snapFree(d: PlanDrawing, p: Point, tol: number, prev?: Point, ignoreNode?: string): Point {
  const others = d.nodes.filter((n) => n.id !== ignoreNode).map((n) => nodePosition(d, n.id));
  // Köşeyle hizalamak aradaki kenarı düzleştirir; pay, kenar uzadıkça artar.
  const reach = (length: number) => Math.min(tol * 0.75, Math.max(tol * 0.25, length * STRAIGHT_SLOPE));
  const align = (value: number, axis: "x" | "y") => {
    const across = axis === "x" ? "y" : "x";
    let best = toStep(value, gridStep(tol));
    let bestDist = Infinity;
    for (const o of others) {
      const dist = Math.abs(o[axis] - value);
      if (dist < bestDist && dist <= reach(Math.abs(o[across] - p[across]))) {
        best = o[axis];
        bestDist = dist;
      }
    }
    return best;
  };

  if (prev) {
    const dx = Math.abs(p.x - prev.x);
    const dy = Math.abs(p.y - prev.y);
    if (dy <= dx * STRAIGHT_SLOPE) return { x: align(p.x, "x"), y: prev.y };
    if (dx <= dy * STRAIGHT_SLOPE) return { x: prev.x, y: align(p.y, "y") };
  }
  return { x: align(p.x, "x"), y: align(p.y, "y") };
}

/** Dokunulan yeri sırayla köşeye, duvara veya boş yere yapıştırır. */
export function snapPoint(d: PlanDrawing, p: Point, tol: number, prev?: Point): Snap {
  const nodeId = nearestNode(d, p, tol);
  if (nodeId) return { ...nodePosition(d, nodeId), nodeId };

  const wallId = nearestWall(d, p, tol);
  if (wallId) {
    const t = snapToWall(d, wallId, p, tol, prev);
    const at = pointOnWall(d, wallId, t);
    // Izgara yuvarlaması duvarın ucuna denk gelirse o köşe kullanılır.
    const corner = nearestNode(d, at, 0.5);
    return corner ? { ...nodePosition(d, corner), nodeId: corner } : { ...at, wallId, t };
  }
  return snapFree(d, p, tol, prev);
}
