import { formatTrMoney } from "../../utils/money";
import { icon } from "../plan/planHtml";
import { sentence, siklikInfo } from "../plan/planRisk";
import { escapeHtml as e, formatTrDate } from "../treatment/formHtml";
import { isLegacyFirm } from "../treatment/defaultProfile";
import type { FirmProfile } from "../treatment/treatment.types";
import type { Offer } from "./offer.types";
import { MINISTRY_EMBLEM, OFFER_LOGO, PATENT_MARK } from "./offerImages";
import { equipmentRows, lines, priceOf } from "./offerRules";

/** Teklifin dikey A4 HTML'i (müşterinin seçtiği C tasarımı). */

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
body{margin:0;font:13px/1.42 Roboto,"Segoe UI",Arial,sans-serif;color:#12293b}
.page{width:210mm;min-height:296mm;position:relative;display:flex;flex-direction:column}
.bg{position:absolute;left:0;top:0;width:100%;height:236px}
.top{position:relative;height:236px;flex:none}
.tab{position:absolute;right:46px;top:0;width:182px;height:222px;background:#fff;border-radius:0 0 91px 91px;box-shadow:0 0 0 6px #b4d800}
.tab img{position:absolute;left:29px;top:0;width:124px}
.tab b{position:absolute;left:18px;right:18px;top:20px;height:150px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:19px;line-height:1.2;color:#00508f;overflow-wrap:anywhere}.tab b.long{font-size:14px}
.title{position:absolute;left:46px;right:260px;top:22px;color:#fff}
h1{margin:0;font-size:40px;line-height:1.05;font-weight:800}
.to{font-size:16px;margin-top:5px;max-height:46px;overflow:hidden}
.meta{display:flex;gap:28px;margin-top:14px;font-size:12px}.meta b{display:block;font-size:15px}
.body{position:relative;padding:4px 46px 16px;flex:1}
.intro{display:flex;gap:26px;align-items:center}.intro p{margin:0;flex:1}
.marks{display:flex;gap:16px;align-items:center;flex:none}.marks .m{height:66px}.marks .p{height:42px}
h2{font-size:16px;margin:15px 0 7px;color:#00508f}
.facts{display:grid;grid-template-columns:1.25fr 1.25fr 1fr .8fr;gap:16px}
.fact svg{display:block;width:32px;height:32px;padding:6px;margin-bottom:5px;border-radius:50%;background:#76b000;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.fact span{font-size:12px;color:#4d6474;display:block}.fact b{font-size:13.5px;line-height:1.3;display:block}
.equip{display:flex;flex-wrap:wrap;gap:7px 22px}.equip div{display:flex;align-items:center;gap:7px}.equip svg{width:24px;height:24px}
table{width:100%;border-collapse:collapse}
th{color:#4d6474;font-size:12px;font-weight:500;padding:3px 0 5px;text-align:right;border-bottom:2px solid #00508f}
td{padding:8px 0;text-align:right;border-bottom:1px solid #d5dee5}
th:first-child,td:first-child{text-align:left}td:last-child{font-weight:700}
.sum{width:360px;margin:7px 0 0 auto}.sum p{display:flex;justify-content:space-between;margin:0;padding:2px 18px}
.sum .big{background:#00508f;color:#fff;border-radius:14px;padding:10px 18px;margin-top:6px;font-size:22px;font-weight:700}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:28px}
ul{list-style:none;margin:0;padding:0}li{padding:2px 0 2px 25px;position:relative}
li svg{position:absolute;left:0;top:4px;width:16px;height:16px;fill:none;stroke:#76b000;stroke-width:3.5;stroke-linecap:round;stroke-linejoin:round}
.terms li{padding-left:14px}.terms li:before{content:"";position:absolute;left:0;top:9px;width:6px;height:6px;border-radius:50%;background:#00508f}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:16px}
.sign div{position:relative;border-bottom:1.5px solid #12293b;height:78px}.sign span{color:#4d6474}
.sign img{position:absolute;right:6px;bottom:2px;height:66px;max-width:150px;object-fit:contain}
.sign,.sum,.cols,tr{break-inside:avoid}
.foot{position:relative;flex:none;background:#00508f;border-top:6px solid #8cc400;color:#fff;padding:11px 46px;display:flex;justify-content:space-between;align-items:center;font-size:12px;line-height:1.5}
.foot b{font-size:18px}.foot .r{text-align:right}
.longname .to{font-size:13px;max-height:38px}.longname .meta{margin-top:7px}
.dense .body{padding-bottom:8px}.dense h2{margin:10px 0 5px}.dense td{padding:5px 0}.dense .fact svg{width:28px;height:28px;margin-bottom:3px}
.dense .sum .big{padding:7px 18px;font-size:20px}.dense li{padding-top:1px;padding-bottom:1px}.dense .sign{margin-top:10px}.dense .sign div{height:70px}.dense .foot{padding-top:8px;padding-bottom:8px}`;

const HEADER_BG = `<svg class="bg" viewBox="0 0 794 250" preserveAspectRatio="none"><defs>
<linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#00508f"/><stop offset="1" stop-color="#0090c4"/></linearGradient>
<linearGradient id="y" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b4d800"/><stop offset="1" stop-color="#6aa800"/></linearGradient></defs>
<path d="M0 0H794V196C640 262 470 238 330 206C200 176 90 186 0 226Z" fill="url(#y)"/>
<path d="M0 0H794V176C640 244 470 220 330 188C200 158 90 166 0 206Z" fill="url(#g)"/></svg>`;

export function buildOfferHtml(offer: Offer, firm: FirmProfile): string {
  const own = isLegacyFirm(firm);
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
  const page = ["page", dense && "dense", offer.musteriAdi.length > 40 && "longname"].filter(Boolean).join(" ");

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${e(offer.no)}</title><style>${CSS}</style></head><body><div class="${page}">
${HEADER_BG}
<div class="top"><div class="tab">${own ? `<img src="${OFFER_LOGO}">` : `<b class="${firm.firmaAdi.length > 40 ? "long" : ""}">${e(firm.firmaAdi)}</b>`}</div>
<div class="title"><h1>Fiyat teklifi</h1><div class="to">Sayın ${e(offer.musteriAdi)} yetkilisi</div>
<div class="meta"><div>Teklif no<b>${e(offer.no ?? "")}</b></div><div>Tarih<b>${formatTrDate(offer.tarih)}</b></div><div>Son geçerlilik<b>${formatTrDate(offer.gecerlilik)}</b></div></div></div></div>
<div class="body">
<div class="intro"><p>${e(offer.metin.giris).replace(/\n/g, "<br>")}</p>${own ? `<div class="marks"><img class="p" src="${PATENT_MARK}"><img class="m" src="${MINISTRY_EMBLEM}"></div>` : ""}</div>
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
<div class="foot"><div>${e(firm.firmaAdi)}<br>${e(firm.adres)}</div><div class="r"><b>${e(firm.telefon)}</b>${firm.web ? `<br>${e(firm.web)}` : ""}</div></div>
</div></body></html>`;
}
