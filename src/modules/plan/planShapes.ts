import { EquipmentType, PlanDrawing, PlanLabel } from "./plan.types";
import { Point, crosses, nodePosition, wallEnds } from "./planSnap";

/** Ekrandaki ve PDF'teki çizimin ortak şekilleri. */

/** 24x24 kutudaki hayvan çiziminin bir parçası. */
export type IconPart = {
  d: string;
  /** Varsa dolgu değil, bu kalınlıkta çizgi. */
  line?: number;
  /** Dairenin renginde (farenin gözleri). */
  hole?: boolean;
  transform?: string;
};

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;

/** Sağ yarısı verilen parçaları sola da yansıtır. */
const both = (...parts: IconPart[]): IconPart[] => [
  ...parts,
  ...parts.map((part) => ({ ...part, transform: "matrix(-1 0 0 1 24 0)" })),
];

/** Ekipmanın hedefindeki hayvan. İki fare karışmasın: canlı yakalama yandan, kilitli monitör önden. */
export const EQUIPMENT_ICON: Record<EquipmentType, IconPart[]> = {
  sinek: [
    ...both(
      { d: "M12.6 9.2C17 8.6 22.6 12.4 22.4 17.6C22.2 20.6 18.4 20.4 16.2 17.6C14.4 15.4 13 12.4 12.6 9.2Z" },
      { d: "M13.5 7.6L17.8 4.8M14 9L19.5 8.2", line: 1.3 }
    ),
    { d: ellipse(12, 13.6, 2.5, 6.2) },
    { d: ellipse(12, 5.4, 3.5, 2.7) },
  ],
  bocek: [
    ...both(
      { d: "M13 4.6C14.5 1.6 18 1 20.6 2.6", line: 1.3 },
      { d: "M15.5 10L20 7.6M16 13.4L21 13.4M15.5 16.6L20 20.6", line: 1.5 }
    ),
    { d: ellipse(12, 14, 4.9, 8.4) },
    { d: ellipse(12, 5.6, 2.9, 2) },
  ],
  canli: [
    { d: "M1.6 16.4C2.6 13.4 5 11.4 7.6 10.6C7.2 7.4 11.4 6.6 12 9.8C16.8 9.4 20 12.4 20 17.4L3.4 17.4C2.2 17.4 1.6 17 1.6 16.4Z" },
    { d: "M19.6 16.8C23.4 17 23.6 12.6 21.4 10", line: 1.5 },
  ],
  kemirgen: [
    { d: "M12 21.4C9.6 21.4 5.4 15.6 5.6 11.8C5.8 8.8 8.6 7.6 12 7.6C15.4 7.6 18.2 8.8 18.4 11.8C18.6 15.6 14.4 21.4 12 21.4Z" },
    { d: ellipse(5.4, 7, 4.4, 4.4) },
    { d: ellipse(18.6, 7, 4.4, 4.4) },
    { d: ellipse(9.4, 13, 1.1, 1.1), hole: true },
    { d: ellipse(14.6, 13, 1.1, 1.1), hole: true },
  ],
  guve: [
    ...both(
      { d: "M12.8 8L22.6 5.6C23 10 21 13.6 17.6 14.6C19.4 17 18 20.4 15.6 20.4C13.8 20 12.9 16 12.8 14Z" },
      { d: "M12.6 6.4C13.2 4 14.8 2.6 17 2.4", line: 1.2 }
    ),
    { d: ellipse(12, 12.4, 1.7, 6.8) },
  ],
};

/** 24x24 kutuyu, yarıçapı `r` olan dairenin ortasına yerleştirir. */
export function iconTransform(x: number, y: number, r: number): string {
  const k = (r * 1.5) / 24;
  return `matrix(${+k.toFixed(4)} 0 0 ${+k.toFixed(4)} ${+(x - 12 * k).toFixed(2)} ${+(y - 12 * k).toFixed(2)})`;
}

/** Yeşil çift yönlü kapı oku, duvarın yönünde. */
export function doorArrow(at: Point, angle: number, k: number): string {
  const half = 24 * k;
  const head = 10 * k;
  const thick = 3 * k;
  const wide = 8 * k;
  const outline = [
    [-half, 0], [-half + head, -wide], [-half + head, -thick], [half - head, -thick], [half - head, -wide],
    [half, 0], [half - head, wide], [half - head, thick], [-half + head, thick], [-half + head, wide],
  ];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return outline.map(([x, y]) => `${+(at.x + x * cos - y * sin).toFixed(2)},${+(at.y + x * sin + y * cos).toFixed(2)}`).join(" ");
}

/** Yazı tek satırda duvara taşıyorsa iki satıra bölünür. `fontSize` çizim biriminde. */
export function labelLines(d: PlanDrawing, label: PlanLabel, fontSize: number): string[] {
  const words = label.text.split(/\s+/);
  if (words.length < 2) return [label.text];
  const half = (label.text.length * fontSize * 0.58) / 2;
  const a = { x: label.x - half, y: label.y };
  const b = { x: label.x + half, y: label.y };
  const overflows = d.walls.some((w) => {
    const [p, q] = wallEnds(d, w.id);
    return crosses(a, b, p, q);
  });
  if (!overflows) return [label.text];
  // İki satırın en uzunu en kısa olacak yerden bölünür.
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const longest = (lines: string[]) => Math.max(...lines.map((l) => l.length));
  return splits.reduce((best, s) => (longest(s) < longest(best) ? s : best));
}

export function drawingBounds(d: PlanDrawing) {
  const points: Point[] = [...d.nodes.map((n) => nodePosition(d, n.id)), ...d.labels, ...d.equipment];
  if (!points.length) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
