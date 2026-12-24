/** Ekran koordinatında dikdörtgen. */
export type Rect = { x: number; y: number; width: number; height: number };
export type DayRect = { date: string; rect: Rect };

export const inside = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;

/** Bırakılan yerin günü: şeritteki gün, ya da (verildiyse) açık günün sayfası. Boş yerse null. */
export function dropDay(days: DayRect[], x: number, y: number, page?: DayRect | null): string | null {
  return (days.find((d) => inside(d.rect, x, y)) ?? (page && inside(page.rect, x, y) ? page : null))?.date ?? null;
}

export const BAR_HEIGHT = 76;
export const BAR_MARGIN = 12;
/** Parmakla çubuk arasındaki boşluk: ilk basılan yer seçim alanının dışında kalsın. */
const GAP = 48;
/** Çubuğun altında ve üstünde parmağın hâlâ "çubukta" sayıldığı pay. */
const TOLERANCE = 32;

/** Çubuğun üst kenarı: parmağın üstünde; hafta şeridine değecekse altında. */
export function placeBar(fingerY: number, stripBottom: number, screenHeight: number): number {
  const above = fingerY - GAP - BAR_HEIGHT;
  return above >= stripBottom + 8 ? above : Math.min(fingerY + GAP, screenHeight - BAR_HEIGHT - 8);
}

const onBar = (top: number, y: number) => y >= top - TOLERANCE && y <= top + BAR_HEIGHT + TOLERANCE;

/** Parmağın altındaki seçeneğin sırası; çubuğun dışındaysa null. */
export function hoveredIndex(top: number, screenWidth: number, x: number, y: number, count: number): number | null {
  const width = screenWidth - BAR_MARGIN * 2;
  if (!onBar(top, y) || x < BAR_MARGIN || x >= BAR_MARGIN + width) return null;
  return Math.floor(((x - BAR_MARGIN) / width) * count);
}

/** Çubuk açıkken parmak hafta şeridine çıktıysa kart sürükleniyordur. */
export const leavesForStrip = (top: number, stripBottom: number, y: number) => !onBar(top, y) && y < stripBottom;
