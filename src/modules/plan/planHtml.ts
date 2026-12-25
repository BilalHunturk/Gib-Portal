import { escapeHtml, formatTrDate, img } from "../treatment/formHtml";
import type { FirmProfile } from "../treatment/treatment.types";
import { EQUIPMENT, EquipmentType, PlacementPlan, PlanBelge, PlanDrawing, PlanPdfKind, equipmentCode, equipmentInfo } from "./plan.types";
import { nextReviewDate, validYetkili } from "./planDocument";
import { LEVEL_LABEL, RiskLevel, ZoneView, equipmentCounts, onlemText, programOf, riskOf, sentence, siklikInfo, zoneViews } from "./planRisk";
import { EQUIPMENT_ICON, doorArrow, drawingBounds, iconTransform } from "./planShapes";
import { Point, pointOnWall, wallEnds } from "./planSnap";
import { placeTexts } from "./planTexts";

/** Risk analizi ve kroki sayfalarının yatay A4 HTML'i. */

const e = escapeHtml;
const n = (v: number) => +v.toFixed(2);

function symbol(type: EquipmentType, x: number, y: number, r: number): string {
  const { renk } = equipmentInfo(type);
  const parts = EQUIPMENT_ICON[type].map((part) => {
    const color = part.hole ? renk : "#fff";
    const paint = part.line
      ? `fill="none" stroke="${color}" stroke-width="${part.line}" stroke-linecap="round" stroke-linejoin="round"`
      : `fill="${color}"`;
    return `<path d="${part.d}" ${paint}${part.transform ? ` transform="${part.transform}"` : ""}/>`;
  });
  return `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${renk}"/><g transform="${iconTransform(x, y, r)}">${parts.join("")}</g>`;
}

/** Ekipmanın renkli simgesi (24x24 SVG). */
export const icon = (type: EquipmentType) => `<svg class="icon" viewBox="0 0 24 24">${symbol(type, 12, 12, 12)}</svg>`;

/** Krokideki işaretin yarıçapı. */
const SYMBOL_R = 13;
const BOX = { width: 1060, height: 470, pad: 34 };
const MAX_SCALE = 2;

/** Çizimi sayfaya sığdırır; işaret ve yazı boyu çizimin büyüklüğünden etkilenmez. */
export function drawingSvg(d: PlanDrawing): string {
  const b = drawingBounds(d);
  if (!b) return "";
  const scale = Math.min(
    MAX_SCALE,
    (BOX.width - BOX.pad * 2) / Math.max(1, b.maxX - b.minX),
    (BOX.height - BOX.pad * 2) / Math.max(1, b.maxY - b.minY)
  );
  const shift = {
    x: BOX.width / 2 - ((b.minX + b.maxX) / 2) * scale,
    y: BOX.height / 2 - ((b.minY + b.maxY) / 2) * scale,
  };
  const at = (p: Point): Point => ({ x: p.x * scale + shift.x, y: p.y * scale + shift.y });
  const texts = placeTexts(d, scale, { font: 14, lineHeight: 16, symbolR: SYMBOL_R, doorK: 1 }, {
    bounds: { x0: -shift.x, y0: -shift.y, x1: BOX.width - shift.x, y1: BOX.height - shift.y },
  });
  const walls = d.walls.map((w) => {
    const [p, q] = wallEnds(d, w.id).map(at);
    return `<line x1="${n(p.x)}" y1="${n(p.y)}" x2="${n(q.x)}" y2="${n(q.y)}" stroke="#111" stroke-width="2.2" stroke-linecap="round"/>`;
  });
  const doors = d.doors.map((door) => {
    const [p, q] = wallEnds(d, door.wallId);
    const arrow = doorArrow(at(pointOnWall(d, door.wallId, door.t)), Math.atan2(q.y - p.y, q.x - p.x), 1);
    return `<polygon points="${arrow}" fill="#0aa34f"/>`;
  });
  const labels = d.labels.map((l) => {
    const { x, y: middle, lines } = texts.labels[l.id];
    return lines
      .map((line, i) => {
        const y = middle + shift.y + 5 + (i - (lines.length - 1) / 2) * 16;
        return `<text x="${n(x + shift.x)}" y="${n(y)}" font-size="14" font-weight="600" text-anchor="middle">${e(line)}</text>`;
      })
      .join("");
  });
  const equipment = d.equipment.map((item) => {
    const p = at(item);
    const code = texts.codes[item.id];
    return `${symbol(item.type, p.x, p.y, SYMBOL_R)}<text x="${n(code.x + shift.x)}" y="${n(code.y + shift.y + 5)}" font-size="14" font-weight="700" text-anchor="${code.anchor}">${equipmentCode(item)}</text>`;
  });
  const content = [...walls, ...doors, ...labels, ...equipment].join("");
  return `<svg class="plan" viewBox="0 0 ${BOX.width} ${BOX.height}" preserveAspectRatio="xMidYMid meet">${content}</svg>`;
}

const signature = (src: string | undefined) =>
  src && src.startsWith("data:image/") ? `<img class="sig" src="${e(src)}"/>` : "";

type Context = { plan: PlacementPlan; belge: PlanBelge; firm: FirmProfile; hazirlayan: string; hazirlayanImza: string };

function header(firm: FirmProfile, title: string, english: string): string {
  return `<table class="head"><tr><td class="firm">${img(firm.logoPng, "logo")}${e(firm.firmaAdi)}</td>
    <td class="title">${title}<i>${english}</i></td>
    <td class="side">${[firm.telefon, firm.web].filter(Boolean).map(e).join("<br/>")}</td></tr></table>`;
}

const CELL_CLASS: Record<RiskLevel, string> = { dusuk: "lo", orta: "mid", yuksek: "hi" };

function zoneRow(z: ZoneView): string {
  const codes = EQUIPMENT.map((t) => {
    const list = z.equipment.filter((x) => x.item.type === t.type);
    return list.length ? `<span class="dev">${icon(t.type)}${list.map((x) => equipmentCode(x.item)).join(", ")}</span>` : "";
  }).filter(Boolean);
  return `<tr><td><b>${e(z.ad)}</b></td><td>${e(sentence(z.zararlilar))}</td><td>${e(sentence(z.giris)) || "-"}</td>
    <td class="c">${z.olasilik ?? "-"}</td><td class="c">${z.sonuc ?? "-"}</td>
    <td class="c nw ${z.seviye ? CELL_CLASS[z.seviye] : ""}">${z.seviye ? `${z.puan} ${LEVEL_LABEL[z.seviye]}` : "-"}</td>
    <td>${codes.join(" ") || "-"}</td><td>${e(onlemText(z)) || "-"}</td><td class="nw">${z.siklik ? siklikInfo(z.siklik).ad : "-"}</td></tr>`;
}

function riskPages({ plan, belge, firm, hazirlayan, hazirlayanImza }: Context): string {
  const risk = riskOf(plan);
  const { zones } = zoneViews(plan);
  const counts = equipmentCounts(plan);
  const total = counts.reduce((sum, c) => sum + c.adet, 0);
  const program = programOf(zones);
  const yetkili = validYetkili(plan);
  const review = formatTrDate(nextReviewDate({ ...plan, belge }, belge.tarih));
  const dates = belge.yenileme ? `${formatTrDate(belge.tarih)} / ${formatTrDate(belge.yenileme)}` : formatTrDate(belge.tarih);
  const tasks = risk.isler.map((t) => `<tr><td>${e(t.is)}</td><td class="nw">${formatTrDate(t.sonTarih)}</td><td></td></tr>`).join("");

  return `<section>
  ${header(firm, "ZARARLI RİSK ANALİZİ", "Pest Risk Assessment")}
  <table class="info">
    <tr><td class="k">İşletme</td><td>${e(plan.musteriAdi)}</td><td class="k">Faaliyet</td><td>${e(risk.faaliyet) || "-"}</td>
      <td class="k">Belge No</td><td class="nw">${e(belge.no)}</td></tr>
    <tr><td class="k">Çevre</td><td>${e(risk.cevre) || "-"}</td><td class="k">Son 12 ay</td><td>${e(risk.gecmis) || "-"}</td>
      <td class="k">${belge.yenileme ? "Tarih / Yenileme" : "Tarih"}</td><td class="nw">${dates}</td></tr>
  </table>
  <h2>1. Bölgelere göre risk</h2>
  <table class="main"><thead><tr><th>Bölge</th><th>Zararlı</th><th>Giriş ve barınma yeri</th><th class="c">Olasılık<br/>(1-3)</th>
    <th class="c">Sonuç<br/>(1-3)</th><th class="c">Risk puanı</th><th>Konulan ekipman</th><th>Alınan önlem</th><th>Kontrol sıklığı</th></tr></thead>
  <tbody>${zones.map(zoneRow).join("")}</tbody></table>
  <div class="cols">
    <div style="flex:1.15"><h2>2. Puan nasıl verildi?</h2><table>
      <tr><th class="c">Puan</th><th>Olasılık</th><th>Sonuç</th></tr>
      <tr><td class="c">1</td><td>Düşük: geçmişte görülmedi</td><td>Hafif: gıdaya temas yok</td></tr>
      <tr><td class="c">2</td><td>Orta: ara sıra görüldü</td><td>Orta: paketli ürün etkilenebilir</td></tr>
      <tr><td class="c">3</td><td>Yüksek: yakında görüldü</td><td>Ciddi: açık gıda etkilenebilir</td></tr></table>
      <p>Risk = Olasılık × Sonuç. <span class="lo">&nbsp;1-2 Düşük&nbsp;</span> <span class="mid">&nbsp;3-4 Orta&nbsp;</span> <span class="hi">&nbsp;6-9 Yüksek&nbsp;</span></p></div>
    <div style="flex:0.9"><h2>3. Sonuç ve önerilen program</h2><table>
      ${counts.map((c) => `<tr><td>${icon(c.type)}${e(c.ad)}</td><td class="c">${c.adet || "-"}</td></tr>`).join("")}
      <tr><th>Toplam ${total} ekipman</th><th class="c nw">${program ? siklikInfo(program).ziyaret : "-"}</th></tr></table></div>
    <div style="flex:1.4"><h2>4. İşletmenin yapması gerekenler</h2>${
      tasks ? `<table><tr><th>Yapılacak iş</th><th>Son tarih</th><th>Yapıldı</th></tr>${tasks}</table>` : "<p>İşletmeden istenen ek bir iş yazılmadı.</p>"
    }</div>
  </div>
  <div class="keep"><table class="sign"><tr>
    <td><b>Hazırlayan:</b> ${e(hazirlayan)}<br/>${signature(hazirlayanImza)}</td>
    <td><b>İşletme yetkilisi:</b> ${e(yetkili?.ad)}<br/>${signature(yetkili?.imzaPng)}</td></tr></table>
  <p class="foot">Ekipman kodları (C1, B1, E1…) Ekipman Yerleşim Planı'ndaki numaralarla aynıdır. Sonraki gözden geçirme: ${review}.
    Tadilat veya yeni zararlı görülmesi gibi durumlarda daha önce yenilenir.</p></div>
</section>`;
}

const hasContent = (d: PlanDrawing) => d.walls.length > 0 || d.equipment.length > 0 || d.labels.length > 0;

const PLAN_COLUMNS = [
  ["Belge No", "Document Number"],
  ["Belge Tarihi", "Document Date"],
  ["Yenileme Tarihi", "Revision Date"],
  ["Bölge Kılavuzu", "Field Guide"],
  ["Belgeyi Hazırlayan", "Prepared by"],
  ["İmza", "Signature"],
  ["Kroki", "Plan"],
];

function planPages({ plan, belge, firm, hazirlayan, hazirlayanImza }: Context): string {
  const sections = plan.sections.filter((s) => hasContent(s.drawing));
  const totals = equipmentCounts(plan);
  const contact = [firm.adres, firm.telefon && `Tel: ${firm.telefon}`].filter(Boolean).map(e).join(" &nbsp;·&nbsp; ");

  return sections
    .map((s, i) => {
      const rows = EQUIPMENT.map((t, j) => {
        const here = s.drawing.equipment.filter((x) => x.type === t.type).length;
        const all = sections.length > 1 && totals[j].adet ? ` <span class="nb">(toplam ${totals[j].adet})</span>` : "";
        return `<tr><td class="ic">${icon(t.type)}</td><td class="c">${e(t.ad)}</td><td class="c adet">${here ? `${here} Adet/Piece` : "-"}${all}</td></tr>`;
      }).join("");
      const values = [
        e(belge.no),
        formatTrDate(belge.tarih),
        belge.yenileme ? formatTrDate(belge.yenileme) : "-",
        e(s.ad),
        e(hazirlayan),
        signature(hazirlayanImza),
        `${i + 1} / ${sections.length}`,
      ];
      return `<section class="sheet">
  ${header(firm, "ZARARLI MÜCADELESİ EKİPMAN YERLEŞİM PLANI", "Pest Control Equipment Location Plan")}
  <div class="top"><div class="left"><div>Müşteri Adı <i>/ Client's Name</i></div><b>${e(plan.musteriAdi)}</b></div>
    <table class="eq">${rows}</table></div>
  <div class="draw">${drawingSvg(s.drawing)}</div>
  <table class="bottom"><tr>${PLAN_COLUMNS.map(([tr, en]) => `<td>${tr}/<i>${en}</i></td>`).join("")}</tr>
    <tr>${values.map((v) => `<td>${v}</td>`).join("")}</tr>
    <tr><td colspan="${values.length}"><b>${e(firm.firmaAdi)}</b><br/>${contact}</td></tr></table>
</section>`;
    })
    .join("");
}

const CSS = `
@page { size: A4 landscape; margin: 8mm 9mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 9.3pt/1.28 Calibri, Roboto, "Segoe UI", Arial, sans-serif; color: #111; }
section + section { break-before: page; }
table { width: 100%; border-collapse: collapse; }
td, th { border: 0.8pt solid #222; padding: 2.8pt 4.5pt; text-align: left; overflow-wrap: break-word; }
th { background: #eef1f4; }
tr { break-inside: avoid; }
i { display: block; font-size: 8pt; color: #333; }
p { margin: 3pt 0; }
h2 { font-size: 10.4pt; margin: 7pt 0 2.5pt; break-after: avoid; }
.c { text-align: center; }
.nw { white-space: nowrap; }
.head td { border-width: 1.6pt; text-align: center; }
.firm { width: 25%; font-weight: 700; font-size: 11pt; }
.logo { display: block; height: 30pt; max-width: 130pt; object-fit: contain; margin: 0 auto 2pt; }
.title { font-weight: 700; font-size: 14pt; line-height: 1.15; }
.title i { font-size: 9pt; font-weight: 400; }
.side { width: 25%; font-size: 9pt; }
.info { margin-top: 4pt; }
.k { font-weight: 700; background: #f7f8fa; white-space: nowrap; width: 1%; }
.main td { padding-top: 4pt; padding-bottom: 4pt; }
.hi { background: #f9d2cd; font-weight: 700; }
.mid { background: #fdebb8; font-weight: 700; }
.lo { background: #d5eeda; font-weight: 700; }
.icon { width: 13pt; height: 13pt; vertical-align: -3pt; margin-right: 3pt; }
.dev { display: inline-block; font-weight: 700; margin-right: 3pt; }
.cols { display: flex; gap: 7pt; align-items: flex-start; break-inside: avoid; }
.keep { break-inside: avoid; }
.sign { margin-top: 6pt; }
.sign td { height: 44pt; width: 50%; vertical-align: top; }
.sig { height: 26pt; max-width: 130pt; object-fit: contain; }
.foot { font-size: 8.2pt; color: #444; }
.sheet { height: 190mm; display: flex; flex-direction: column; }
.top { display: flex; border: 0.8pt solid #222; border-top: 0; }
.left { width: 34%; padding: 5pt; text-align: center; display: flex; flex-direction: column; justify-content: center; gap: 4pt; }
.left b { font-size: 11.5pt; }
.left i { display: inline; }
.eq td { padding: 1.2pt 4pt; }
.eq tr:first-child td { border-top: 0; }
.eq tr:last-child td { border-bottom: 0; }
.eq td:last-child { border-right: 0; }
.ic { width: 22pt; text-align: center; }
.ic .icon { margin: 0; }
.adet { width: 34%; font-weight: 700; }
.nb { font-weight: 400; }
.draw { flex: 1; min-height: 0; border: solid #222; border-width: 0 0.8pt; }
.plan { display: block; width: 100%; height: 100%; }
.bottom td { text-align: center; padding: 2pt 3pt; }
.bottom tr:nth-child(2) td { height: 28pt; }
.bottom .sig { height: 24pt; max-width: 90pt; }
`;

export function buildPlanHtml(plan: PlacementPlan, belge: PlanBelge, firm: FirmProfile, kind: PlanPdfKind): string {
  const hazirlayan = plan.hazirlayan?.trim() || firm.ekipSorumlusu;
  const context: Context = {
    plan,
    belge,
    firm,
    hazirlayan,
    // Kayıtlı imza ekip sorumlusunundur; başka bir adın altına basılmaz.
    hazirlayanImza: hazirlayan === firm.ekipSorumlusu ? firm.ekipSorumlusuImzaPng ?? "" : "",
  };
  const body = (kind === "tam" ? riskPages(context) : "") + planPages(context);
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"/><title>${e(belge.no)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

export const canPrintPlan = (plan: PlacementPlan): boolean => plan.sections.some((s) => hasContent(s.drawing));
