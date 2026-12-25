import { formatTrMoney } from "../../utils/money";
import { icon } from "../plan/planHtml";
import { sentence, siklikInfo } from "../plan/planRisk";
import { escapeHtml as e, formatTrDate, img } from "../treatment/formHtml";
import type { FirmProfile } from "../treatment/treatment.types";
import type { Offer } from "./offer.types";
import { equipmentRows, lines, priceOf } from "./offerRules";

/**
 * Teklifin dikey A4 HTML'i. Her firma kendi logosuyla kullandığı için renk
 * nötrdür: sayfada tek renkli şey logo ve ekipman simgeleridir.
 */

const FACT_ICON = {
  yer: '<path d="M12 21s7-6.5 7-11a7 7 0 0 0-14 0c0 4.500 7 11 7 11z"/><circle cx="12" cy="10" r="2.500"/>',
  bocek:
    '<ellipse cx="12" cy="14" rx="5" ry="6.500"/><path d="M9 8a3 3 0 0 1 6 0M12 8v12M7 12L3 10M7 15H3M8 18l-4 3M17 12l4-2M17 15h4M16 18l4 3"/>',
  takvim: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  saat: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
};

const fact = (key: keyof typeof FACT_ICON, label: string, value: string) =>
  `<div class="fact"><svg viewBox="0 0 24 24">${FACT_ICON[key]}</svg><span>${label}</span><b>${e(value)}</b></div>`;

const money = (v: number) => `${formatTrMoney(v)} TL`;
const CHECK = '<svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg>';

const CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:13px/1.45 Roboto,"Segoe UI",Arial,sans-serif;color:#1f2733}
.page{width:210mm;min-height:296mm;padding:38px 46px 0;display:flex;flex-direction:column}
.top{display:flex;justify-content:space-between;align-items:center;gap:32px;padding-bottom:20px;border-bottom:3px solid #1f2733}
.brand{display:flex;align-items:center;gap:18px;min-width:0;flex:1}
.brand img{flex:none;max-width:170px;max-height:92px;object-fit:contain}
.brand b{font-size:21px;line-height:1.22;overflow-wrap:anywhere}.brand b.long{font-size:15px}
.brand img+b{font-size:17px}.brand img+b.long{font-size:14px}
.title{flex:none;text-align:right}
h1{margin:0 0 8px;font-size:32px;line-height:1.05;font-weight:700}
.meta{display:grid;grid-template-columns:auto auto;gap:1px 14px;justify-content:end}.meta span{color:#5a6472}
.body{flex:1;padding:18px 0 18px}
.to{font-size:17px;font-weight:700;line-height:1.3;margin:0 0 5px}
.intro{margin:0}
h2{font-size:15px;margin:19px 0 8px}
.facts{display:grid;grid-template-columns:1.3fr 1.2fr 1fr .8fr;gap:18px;background:#f2f4f6;border-radius:8px;padding:13px 16px}
.fact svg{display:block;width:22px;height:22px;margin-bottom:5px;fill:none;stroke:#1f2733;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.fact span{font-size:12px;color:#5a6472;display:block}.fact b{line-height:1.35;display:block}
.equip{display:flex;flex-wrap:wrap;gap:7px 22px}.equip div{display:flex;align-items:center;gap:7px}.equip svg{width:24px;height:24px}
table{width:100%;border-collapse:collapse}
th{color:#5a6472;font-size:12px;font-weight:500;padding:0 0 5px;text-align:right;border-bottom:1.5px solid #1f2733}
td{padding:8px 0;text-align:right;border-bottom:1px solid #d8dde3}
th:first-child,td:first-child{text-align:left}td:last-child{font-weight:700}
.sum{width:330px;margin:8px 0 0 auto}.sum p{display:flex;justify-content:space-between;margin:0;padding:2px 0}
.sum .big{border-top:3px solid #1f2733;padding-top:7px;margin-top:6px;font-size:21px;font-weight:700}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:32px}
ul{list-style:none;margin:0;padding:0}li{padding:2px 0 2px 23px;position:relative}
li svg{position:absolute;left:0;top:5px;width:14px;height:14px;fill:none;stroke:#1f2733;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.terms li{padding-left:14px}.terms li:before{content:"";position:absolute;left:0;top:10px;width:5px;height:5px;border-radius:50%;background:#1f2733}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:24px}
.sign div{position:relative;border-bottom:1.5px solid #1f2733;height:80px}.sign span{color:#5a6472}
.sign img{position:absolute;right:6px;bottom:2px;height:66px;max-width:150px;object-fit:contain}
.sign,.sum,.cols,tr{break-inside:avoid}
.foot{flex:none;border-top:1px solid #d8dde3;padding:11px 0 20px;display:flex;justify-content:space-between;gap:24px;font-size:12px;color:#5a6472}
.foot b{color:#1f2733}.foot .r{text-align:right;flex:none}
.dense{padding-top:28px}.dense .top{padding-bottom:14px}.dense .body{padding:13px 0 8px}.dense h2{margin:12px 0 5px}.dense td{padding:5px 0}
.dense .facts{padding:10px 14px}.dense .sum .big{font-size:19px}.dense li{padding-top:1px;padding-bottom:1px}.dense .sign{margin-top:14px}.dense .sign div{height:72px}.dense .foot{padding:8px 0 14px}`;

export function buildOfferHtml(offer: Offer, firm: FirmProfile): string {
  const price = priceOf(offer);
  const equipment = equipmentRows(offer);
  const periodic = offer.tur === "aylik";
  const paidEquipment = price.rows.length > 1;

  const dahil = [
    ...lines(offer.metin.dahil),
    ...(equipment.length && !paidEquipment ? ["Listelenen ekipmanların kurulumu"] : []),
    ...(equipment.length && periodic ? ["Kurulan ekipmanların her ziyarette kontrolü"] : []),
  ];
  const sartlar = [...lines(offer.metin.sartlar), `Teklif ${formatTrDate(offer.gecerlilik)} tarihine kadar geçerlidir.`];

  // Uzun teklif de tek sayfada kalsın.
  const dense = equipment.length > 3 || offer.yer.length > 60 || dahil.length + sartlar.length > 10;
  const row = (label: string, value: string) => `<span>${label}</span><b>${e(value)}</b>`;

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${e(offer.no)}</title><style>${CSS}</style></head><body><div class="page${dense ? " dense" : ""}">
<div class="top"><div class="brand">${img(firm.logoPng, "logo")}<b class="${firm.firmaAdi.length > 40 ? "long" : ""}">${e(firm.firmaAdi)}</b></div>
<div class="title"><h1>Fiyat teklifi</h1><div class="meta">${row("Teklif no", offer.no ?? "")}${row("Tarih", formatTrDate(offer.tarih))}${row("Son geçerlilik", formatTrDate(offer.gecerlilik))}</div></div></div>
<div class="body">
<p class="to">Sayın ${e(offer.musteriAdi)} yetkilisi</p><p class="intro">${e(offer.metin.giris).replace(/\n/g, "<br>")}</p>
<h2>Hizmetin kapsamı</h2><div class="facts">
${fact("yer", "Uygulama yeri", offer.yer)}
${fact("bocek", "Hedef zararlılar", sentence(offer.zararlilar))}
${fact("takvim", periodic ? "Ziyaret sıklığı" : "Uygulama", periodic ? siklikInfo(offer.siklik).ziyaret : "Bir defalık")}
${periodic ? fact("saat", "Hizmet süresi", `${offer.sureAy.trim()} ay`) : ""}</div>
${equipment.length ? `<h2>Kurulacak ekipman</h2><div class="equip">${equipment.map((x) => `<div>${icon(x.type)}<span><b>${x.adet}</b> ${e(x.ad)}</span></div>`).join("")}</div>` : ""}
<h2>Fiyat</h2><table><thead><tr><th>Hizmet</th><th>Miktar</th><th>Birim fiyat</th><th>Tutar</th></tr></thead><tbody>
${price.rows.map((r) => `<tr><td>${e(r.hizmet)}</td><td>${e(r.miktar)}</td><td>${money(r.birim)}</td><td>${money(r.tutar)}</td></tr>`).join("")}</tbody></table>
<div class="sum"><p>Ara toplam<span>${money(price.araToplam)}</span></p><p>KDV (%${e(String(price.kdvOrani).replace(".", ","))})<span>${money(price.kdv)}</span></p><p class="big">Genel toplam<span>${money(price.toplam)}</span></p></div>
<div class="cols"><div><h2>Fiyata dahil olanlar</h2><ul>${dahil.map((t) => `<li>${CHECK}${e(t)}</li>`).join("")}</ul></div>
<div class="terms"><h2>Şartlar</h2><ul>${sartlar.map((t) => `<li>${e(t)}</li>`).join("")}</ul></div></div>
<div class="sign"><div><b>Teklifi veren</b><br>${e(firm.ekipSorumlusu)}${firm.ekipSorumlusuImzaPng ? `<img src="${firm.ekipSorumlusuImzaPng}">` : ""}</div><div><b>Teklifi onaylayan</b><br><span>Ad soyad, imza, kaşe</span></div></div>
</div>
<div class="foot"><div><b>${e(firm.firmaAdi)}</b>${firm.adres ? `<br>${e(firm.adres)}` : ""}</div><div class="r"><b>${e(firm.telefon)}</b>${firm.web ? `<br>${e(firm.web)}` : ""}</div></div>
</div></body></html>`;
}
