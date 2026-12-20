import type { EquipmentType, PlanDrawing, PlanEquipment, PlanNode } from "./plan.types";
import { Point, distance, nearestNode, nearestWall, nodePosition, pointOnWall, snapFree, snapPoint, snapToWall, wallEnds } from "./planSnap";

export { nodePosition, pointOnWall, wallEnds } from "./planSnap";

/**
 * Kroki kuralları. Hepsi saf işlevdir: verilen çizimi değiştirmez, yenisini
 * döner; yapılacak bir şey yoksa aynı nesneyi döner (geri al adımı oluşmaz).
 */

export type ItemKind = "equipment" | "label" | "door" | "node" | "wall";
export type ItemRef = { kind: ItemKind; id: string };

export function emptyDrawing(): PlanDrawing {
  return { seq: 1, nodes: [], walls: [], doors: [], labels: [], equipment: [], chain: [], chainAttached: false };
}

export function isEmptyDrawing(d: PlanDrawing): boolean {
  return !d.walls.length && !d.labels.length && !d.equipment.length && !d.chain.length;
}

// ---- Duvar ----

/** İki nokta zaten aynı duvarın üstündeyse yeni duvar gerekmez (ortak duvar). */
function shareWall(d: PlanDrawing, a: string, b: string): boolean {
  const isOn = (nodeId: string, wallId: string, wallA: string, wallB: string) =>
    nodeId === wallA || nodeId === wallB || d.nodes.find((n) => n.id === nodeId)?.wallId === wallId;
  return d.walls.some((w) => isOn(a, w.id, w.a, w.b) && isOn(b, w.id, w.a, w.b));
}

function connect(d: PlanDrawing, a: string, b: string): { drawing: PlanDrawing; wall?: string } {
  if (a === b || shareWall(d, a, b)) return { drawing: d };
  const wall = String(d.seq);
  return { drawing: { ...d, seq: d.seq + 1, walls: [...d.walls, { id: wall, a, b }] }, wall };
}

function endChain(d: PlanDrawing): PlanDrawing {
  return pruneNodes({ ...d, chain: [], chainAttached: false });
}

/** Duvar aracıyla bir dokunuş: nokta koyar ve bir öncekine bağlar. */
export function tapWall(d: PlanDrawing, p: Point, tol: number): PlanDrawing {
  const last = d.chain[d.chain.length - 1]?.node;
  const first = d.chain[0]?.node;
  const snap = snapPoint(d, p, tol, last ? nodePosition(d, last) : undefined);

  if (snap.nodeId && snap.nodeId === last) return d;
  if (snap.nodeId && snap.nodeId === first) {
    return d.chain.length >= 3 ? endChain(connect(d, last, first).drawing) : d;
  }

  let next = d;
  let node = snap.nodeId;
  if (!node) {
    node = String(d.seq);
    const created: PlanNode =
      snap.wallId !== undefined ? { id: node, wallId: snap.wallId, t: snap.t! } : { id: node, x: snap.x, y: snap.y };
    next = { ...d, seq: d.seq + 1, nodes: [...d.nodes, created] };
  }

  if (!last) {
    return { ...next, chain: [{ node }], chainAttached: Boolean(snap.nodeId || snap.wallId) };
  }
  const { drawing, wall } = connect(next, last, node);
  return { ...drawing, chain: [...d.chain, { node, wall }] };
}

export function canFinish(d: PlanDrawing): boolean {
  return d.chain.length >= (d.chainAttached ? 2 : 3);
}

/**
 * "Tamamla": boştan başlayan şekli ilk noktaya bağlayıp kapatır. Var olan bir
 * duvardan başlayan şekil çizildiği gibi kalır.
 */
export function finishChain(d: PlanDrawing): PlanDrawing {
  if (!canFinish(d)) return d;
  if (d.chainAttached) return endChain(d);
  return endChain(connect(d, d.chain[d.chain.length - 1].node, d.chain[0].node).drawing);
}

/**
 * Geri al: eski çizime döner ama kimlik sayacı geri gitmez. Yoksa yeni yazılan
 * oda, geri alınan odanın kimliğini ve onunla birlikte risk puanını devralırdı.
 */
export function restoreDrawing(before: PlanDrawing, current: PlanDrawing): PlanDrawing {
  return { ...before, seq: Math.max(before.seq, current.seq) };
}

/** Yarım şeklin son noktasını siler (uygulama yeniden açılıp geçmiş kaybolduğunda "Geri al"). */
export function removeLastPoint(d: PlanDrawing): PlanDrawing {
  const last = d.chain[d.chain.length - 1];
  if (!last) return d;
  const chain = d.chain.slice(0, -1);
  const without = last.wall ? detachWall(d, last.wall) : d;
  return pruneNodes({ ...without, chain, chainAttached: chain.length ? d.chainAttached : false });
}

/** Duvarı kaldırır; ona bağlı noktalar oldukları yerde serbest kalır, kapıları silinir. */
function detachWall(d: PlanDrawing, wallId: string): PlanDrawing {
  return {
    ...d,
    nodes: d.nodes.map((n) => (n.wallId === wallId ? { id: n.id, ...pointOnWall(d, wallId, n.t) } : n)),
    walls: d.walls.filter((w) => w.id !== wallId),
    doors: d.doors.filter((door) => door.wallId !== wallId),
  };
}

/** Hiçbir duvarın ve yarım şeklin kullanmadığı noktaları atar. */
function pruneNodes(d: PlanDrawing): PlanDrawing {
  const used = new Set([...d.walls.flatMap((w) => [w.a, w.b]), ...d.chain.map((c) => c.node)]);
  return { ...d, nodes: d.nodes.filter((n) => used.has(n.id)) };
}

// ---- Kapı, yazı, ekipman ----

export function addDoor(d: PlanDrawing, p: Point, tol: number): PlanDrawing {
  const wallId = nearestWall(d, p, tol);
  if (!wallId) return d;
  const door = { id: String(d.seq), wallId, t: snapToWall(d, wallId, p, tol) };
  return { ...d, seq: d.seq + 1, doors: [...d.doors, door] };
}

export function addLabel(d: PlanDrawing, p: Point, text: string): PlanDrawing {
  const value = text.trim();
  if (!value) return d;
  return { ...d, seq: d.seq + 1, labels: [...d.labels, { id: String(d.seq), x: p.x, y: p.y, text: value }] };
}

export function setLabelText(d: PlanDrawing, id: string, text: string): PlanDrawing {
  const value = text.trim();
  if (!value) return deleteItem(d, { kind: "label", id });
  return { ...d, labels: d.labels.map((l) => (l.id === id ? { ...l, text: value } : l)) };
}

/** Türün en küçük boş numarası; silinen numara yeniden dolar, diğerleri kaymaz. */
export function nextEquipmentNo(type: EquipmentType, all: PlanEquipment[]): number {
  const used = new Set(all.filter((e) => e.type === type).map((e) => e.no));
  let no = 1;
  while (used.has(no)) no++;
  return no;
}

/** `all`: planın bütün bölümlerindeki ekipmanlar (numara bölümler arasında devam eder). */
export function addEquipment(d: PlanDrawing, type: EquipmentType, p: Point, all: PlanEquipment[]): PlanDrawing {
  const item: PlanEquipment = { id: String(d.seq), type, no: nextEquipmentNo(type, all), x: p.x, y: p.y };
  return { ...d, seq: d.seq + 1, equipment: [...d.equipment, item] };
}

// ---- Bulma, taşıma, silme ----

function nearestItem<T extends Point & { id: string }>(items: T[], p: Point, tol: number): string | null {
  let best: string | null = null;
  let bestDist = tol;
  for (const item of items) {
    const dist = distance(item, p);
    if (dist <= bestDist) {
      best = item.id;
      bestDist = dist;
    }
  }
  return best;
}

export function hitTest(d: PlanDrawing, p: Point, tol: number): ItemRef | null {
  const doors = d.doors.map((door) => ({ id: door.id, ...pointOnWall(d, door.wallId, door.t) }));
  const found: Array<[ItemKind, string | null]> = [
    ["equipment", nearestItem(d.equipment, p, tol)],
    ["label", nearestItem(d.labels, p, tol * 1.3)],
    ["door", nearestItem(doors, p, tol)],
    ["node", nearestNode(d, p, tol)],
    ["wall", nearestWall(d, p, tol)],
  ];
  const hit = found.find(([, id]) => id !== null);
  return hit ? { kind: hit[0], id: hit[1]! } : null;
}

export function moveItem(d: PlanDrawing, item: ItemRef, p: Point, tol: number): PlanDrawing {
  switch (item.kind) {
    case "equipment":
      return { ...d, equipment: d.equipment.map((e) => (e.id === item.id ? { ...e, ...p } : e)) };
    case "label":
      return { ...d, labels: d.labels.map((l) => (l.id === item.id ? { ...l, ...p } : l)) };
    case "door":
      return {
        ...d,
        doors: d.doors.map((door) =>
          door.id === item.id ? { ...door, t: snapToWall(d, door.wallId, p, tol) } : door
        ),
      };
    case "node": {
      const nodes = d.nodes.map((n): PlanNode => {
        if (n.id !== item.id) return n;
        if (n.wallId !== undefined) return { ...n, t: snapToWall(d, n.wallId, p, tol) };
        return { id: n.id, ...snapFree(d, p, tol, undefined, n.id) };
      });
      return keepAligned(d, { ...d, nodes }, [item.id]);
    }
    case "wall":
      return moveWall(d, item.id, p, tol);
  }
}

/** Duvarı kendine dik yönde kaydırır; uçlarına bağlı duvarlar uzar, oda dikdörtgen kalır. */
function moveWall(d: PlanDrawing, wallId: string, p: Point, tol: number): PlanDrawing {
  const wall = d.walls.find((w) => w.id === wallId);
  if (!wall) return d;
  const [a, b] = wallEnds(d, wallId);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  // Kendi noktaları hizalamaya katılmasın diye hedef onlarsız aranır.
  const ends = [wall.a, wall.b];
  const to = snapFree({ ...d, nodes: d.nodes.filter((n) => !ends.includes(n.id) && n.wallId === undefined) }, p, tol);
  const shift = {
    x: Math.abs(a.y - b.y) < 1e-6 ? 0 : to.x - mid.x,
    y: Math.abs(a.x - b.x) < 1e-6 ? 0 : to.y - mid.y,
  };
  const nodes = d.nodes.map((n): PlanNode => {
    if (!ends.includes(n.id)) return n;
    const at = nodePosition(d, n.id);
    const target = { x: at.x + shift.x, y: at.y + shift.y };
    return n.wallId === undefined ? { id: n.id, ...target } : { ...n, t: snapToWall(d, n.wallId, target, tol) };
  });
  return keepAligned(d, { ...d, nodes }, ends);
}

/**
 * Duvar uzayıp kısalınca ona bağlı noktalar ve kapılar oranla kaymaz, eski
 * hizalarında kalır; yoksa içerideki düz duvarlar eğilir. Bağlı nokta her zaman
 * kendi duvarından sonra oluşturulduğu için sırayla işlemek yeterlidir.
 */
function keepAligned(before: PlanDrawing, moved: PlanDrawing, movedNodes: string[]): PlanDrawing {
  let after = moved;
  const alignedT = (wallId: string, old: Point, t: number): number => {
    const [a, b] = wallEnds(after, wallId);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (dx === 0 && dy === 0) return t;
    const next = Math.abs(dx) >= Math.abs(dy) ? (old.x - a.x) / dx : (old.y - a.y) / dy;
    return Math.min(1, Math.max(0, next));
  };
  for (const n of before.nodes) {
    if (n.wallId === undefined || movedNodes.includes(n.id)) continue;
    const t = alignedT(n.wallId, nodePosition(before, n.id), n.t);
    after = { ...after, nodes: after.nodes.map((x) => (x.id === n.id ? { ...n, t } : x)) };
  }
  return {
    ...after,
    doors: before.doors.map((door) => ({
      ...door,
      t: alignedT(door.wallId, pointOnWall(before, door.wallId, door.t), door.t),
    })),
  };
}

export function deleteItem(d: PlanDrawing, item: ItemRef): PlanDrawing {
  switch (item.kind) {
    case "equipment":
      return { ...d, equipment: d.equipment.filter((e) => e.id !== item.id) };
    case "label":
      return { ...d, labels: d.labels.filter((l) => l.id !== item.id) };
    case "door":
      return { ...d, doors: d.doors.filter((door) => door.id !== item.id) };
    case "node":
      return d;
    case "wall": {
      const inChain = d.chain.some((c) => c.wall === item.id);
      const next = detachWall(d, item.id);
      return inChain ? endChain(next) : pruneNodes(next);
    }
  }
}
