import { ANTET_JPEG } from "./antetImage";
import { isLegacyFirm } from "./defaultProfile";
import type { FirmProfile, TreatmentForm, UygulamaSekli, YerTuru } from "./treatment.types";

export const UZEM_NOTE =
  "NOT: ZEHİRLENME DURUMLARINDA GEREKTİĞİNDE ULUSAL ZEHİR DANIŞMA MERKEZİNİN (UZEM) 114 VE ACİL SAĞLIK HİZMETLERİNİN 112 NOLU TELEFONUNU ARAYINIZ.";

/** Matbu formdaki sıra ve yazımla. */
const METHODS: Array<[UygulamaSekli, string]> = [
  ["pulvinizator", "PULVİNAZATÖR"],
  ["ulv", "ULV"],
  ["jel", "JELL"],
  ["diger", "DİĞER"],
];

const YER_TURU: Record<YerTuru, string> = {
  mesken: "Mesken",
  isyeri: "İşyeri",
  diger: "Diğer",
};

const GREEN = "#2e9e48";

/**
 * Son güvence: içerik yine de A4'ün yazdırılabilir alanından uzunsa (uzun
 * öneri metni, çok ilaç…) çerçeve orantılı küçültülür; form hep tek sayfa.
 * 1.40 = A4 kenar boşluklu alanın yükseklik/genişlik oranından biraz az.
 * Genişliği otomatik olan çerçeve zoom'da yine tam genişliği doldurur.
 */
const FIT_ONE_PAGE = `(function(){try{
  var f=document.querySelector('.frame'); if(!f) return;
  var max=f.offsetWidth*1.40, h=f.offsetHeight;
  if(h<=max) return;
  f.style.zoom=max/h;
}catch(e){}})();`;

export function escapeHtml(value: string | undefined | null): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 2026-11-20 -> 20.11.2026 */
export function formatTrDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso ?? "";
}

/** Bitiş tarihi varsa "20.11.2026 – 21.11.2026", yoksa "20.11.2026". */
export function formatTreatmentDateRange(tarih: string, bitisTarihi?: string): string {
  const start = formatTrDate(tarih);
  const end = bitisTarihi?.trim() ? formatTrDate(bitisTarihi.trim()) : "";
  return end && end !== start ? `${start} – ${end}` : start;
}

function img(src: string | undefined, className: string): string {
  return src && src.startsWith("data:image/") ? `<img class="${className}" src="${src}" />` : "";
}

function row(label: string, value: string): string {
  return `<tr><td class="label">- ${escapeHtml(label)}</td><td class="colon">:</td><td class="value">${value}</td></tr>`;
}

function textRow(label: string, value: string | undefined): string {
  return row(label, escapeHtml(value));
}

function multiline(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br/>");
}

/**
 * Ek-1 Biyosidal Ürün Uygulama İşlem Formu'nun A4 HTML'i. İmzalı formda
 * firma bilgileri imza anındaki kopyadan (firmSnapshot) alınır.
 */
export function buildTreatmentFormHtml(form: TreatmentForm, profile: FirmProfile): string {
  const firm = form.firmSnapshot ?? profile;

  const contact = [firm.telefon && `Tel: ${firm.telefon}`, firm.faks && `Faks: ${firm.faks}`, firm.web]
    .filter(Boolean)
    .join("  ");

  const methods = METHODS.map(([key, label]) => {
    const checked = form.uygulamaSekilleri.includes(key);
    const extra = key === "diger" && checked && form.digerSekilAciklama ? ` (${escapeHtml(form.digerSekilAciklama)})` : "";
    return `<span class="method">${checked ? "☑" : "☐"} ${label}${extra}</span>`;
  }).join("");

  const count = form.biocides.length;
  const dense = count > 1;

  // Tek ilaç: matbu formdaki gibi alt alta satırlar. Birden fazla ilaç: sayfa
  // taşmasın diye yan yana kartlar (2 ilaç → 2 kolon, 4 → 2x2, diğerleri 3 kolon).
  const biocideSection =
    count <= 1
      ? `<table>${form.biocides
          .map(
            (b) => `
      ${row("Biyosidalın Ticari Adı, Ruhsat Tarih ve Sayısı", `${escapeHtml(b.ticariAd)} — ${escapeHtml(b.ruhsatTarihi)} - ${escapeHtml(b.ruhsatSayisi)}`)}
      ${textRow("Biyosidalın Aktif Maddesi", b.aktifMadde)}
      ${textRow("Biyosidalın Antidotu", b.antidot)}
      ${textRow("Biyosidal Ambalajının Miktarı (kg/litre)", b.ambalajMiktari)}`
          )
          .join("")}</table>`
      : `<div class="bios cols-${count === 2 || count === 4 ? 2 : 3}">${form.biocides
          .map(
            (b, i) => `<div class="bio">
        <div class="bio-h">${i + 1}. ${escapeHtml(b.ticariAd)}</div>
        <div><span class="k">Ruhsat tarih/sayı:</span> ${escapeHtml(b.ruhsatTarihi)} - ${escapeHtml(b.ruhsatSayisi)}</div>
        <div><span class="k">Aktif madde:</span> ${escapeHtml(b.aktifMadde)}</div>
        <div><span class="k">Antidot:</span> ${escapeHtml(b.antidot)}</div>
        <div><span class="k">Ambalaj miktarı (kg/litre):</span> ${escapeHtml(b.ambalajMiktari)}</div>
      </div>`
          )
          .join("")}</div>`;

  const dateText = formatTreatmentDateRange(form.tarih, form.bitisTarihi);
  const timeText = `${dateText} · ${form.baslangicSaati} – ${form.bitisSaati}`;

  return `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8" />
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, "Segoe UI", Arial, sans-serif; color: #111; font-size: 11.5px; margin: 0; }
  .frame { border: 2px solid ${GREEN}; padding: 14px 18px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; }
  .meta { font-size: 10px; color: #444; }
  .firm { text-align: center; font-size: 20px; font-weight: 800; margin: 4px 0 2px; }
  .stamp { max-width: 120px; max-height: 120px; }
  img.antet { display: block; width: 100%; max-height: 190px; object-fit: contain; margin: 4px 0 0; }
  .title { background: ${GREEN}; color: #fff; text-align: center; font-weight: 800; font-size: 15px; padding: 6px; margin: 10px auto 12px; width: 75%; letter-spacing: .5px; }
  h2 { color: ${GREEN}; font-size: 13.5px; margin: 12px 0 4px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 3px 0; vertical-align: top; }
  td.label { width: 44%; }
  td.colon { width: 2%; }
  td.value { font-weight: 700; border-bottom: 1px dotted #888; }
  td.sub { color: ${GREEN}; font-weight: 700; padding-top: 6px; }
  .method { margin-right: 18px; font-weight: 700; }
  .signs { display: flex; justify-content: space-between; margin-top: 18px; }
  .sign { width: 46%; text-align: center; }
  .sign .head { font-weight: 700; min-height: 32px; }
  .sign .box { height: 90px; display: flex; align-items: center; justify-content: center; gap: 6px; }
  .sign img.sig { max-height: 86px; max-width: 70%; }
  .sign img.stamp { max-height: 86px; max-width: 45%; }
  .note { color: ${GREEN}; font-weight: 700; text-align: center; margin-top: 16px; font-size: 10.5px; }
  .bios { display: grid; gap: 6px; margin-bottom: 4px; }
  .bios.cols-2 { grid-template-columns: 1fr 1fr; }
  .bios.cols-3 { grid-template-columns: 1fr 1fr 1fr; }
  .bio { border: 1px solid #bbb; border-radius: 4px; padding: 4px 6px; font-size: 10.5px; line-height: 1.35; }
  .bio-h { color: ${GREEN}; font-weight: 800; margin-bottom: 2px; }
  .bio .k { color: #444; }
  .bio div:not(.bio-h) { font-weight: 700; }
  .bio .k { font-weight: 400; }
  .letterhead { display: flex; align-items: center; gap: 16px; padding: 14px 0; }
  .letterhead b { flex: 1; text-align: center; font-size: 22px; line-height: 1.2; padding-left: 50px; }
  .letterhead span { width: 50px; text-align: right; font-size: 15px; font-weight: 700; }
  /* Birden fazla ilaçta boşluklar daralır. */
  .dense .frame { padding: 10px 14px; }
  .dense img.antet { max-height: 150px; }
  .dense .title { margin: 6px auto 8px; padding: 5px; }
  .dense h2 { margin: 8px 0 3px; }
  .dense td { padding: 2px 0; }
  .dense .signs { margin-top: 10px; }
  .dense .sign .head { min-height: 26px; }
  .dense .sign .box { height: 76px; }
  .dense .sign img.sig, .dense .sign img.stamp { max-height: 72px; }
  .dense .note { margin-top: 10px; }
</style></head>
<body class="${dense ? "dense" : ""}"><div class="frame">
  <div class="top">
    <div class="meta">Form No: ${escapeHtml(form.formNo ?? "TASLAK")} · ${escapeHtml(formatTrDate(form.tarih))}</div>
  </div>
  ${isLegacyFirm(firm) ? img(ANTET_JPEG, "antet") : `<div class="letterhead"><b>${escapeHtml(firm.firmaAdi)}</b><span>EK-1</span></div>`}
  <div class="title">BİYOSİDAL ÜRÜN UYGULAMA İŞLEM FORMU</div>

  <h2>İLAÇLAMAYI YAPANA AİT BİLGİLER</h2>
  <table>
    ${textRow("Uygulamayı Yapan Firma Adı", firm.firmaAdi)}
    ${textRow("Açık Adresi", firm.adres)}
    ${textRow("Mesul Müdür", firm.mesulMudur)}
    ${textRow("Uygulayıcı/lar Adı, Soyadı", form.uygulayicilar)}
    ${textRow("Telefon/Fax Numarası", contact)}
    ${textRow("Müdürlük İzin Tarih ve Sayısı", `${firm.izinTarihi}-${firm.izinSayisi}`)}
    ${textRow("Ekip Sorumlusu", firm.ekipSorumlusu)}
  </table>

  <h2>KULLANILAN İLACA AİT BİLGİLER</h2>
  ${biocideSection}
  <table>
    ${row("Biyosidalın Uygulama Şekli", methods)}
  </table>

  <h2>UYGULAMA YAPILAN YER HAKKINDA BİLGİLER</h2>
  <table>
    ${textRow("Uygulama Yapılan Müşteri", form.musteriAdi)}
    ${textRow("Biyosidal Yapılan Yerin Açık Adresi", form.uygulamaAdresi)}
    ${textRow("Biyosidal Yapılan Hedef Zararlı Türü/Adı", form.hedefZararli)}
    ${textRow("Biyosidal Tarihi, Başlangıç ve Bitiş Saati", timeText)}
    ${textRow("Mesken / İşyeri vb.", YER_TURU[form.yerTuru])}
    ${form.yerTuru === "mesken" ? textRow("Mesken İse Daire Sayısı", form.daireSayisi) : ""}
    ${textRow("Biyosidal Yapılan Yerin Alanı", form.alanM2 ? `${form.alanM2} m²` : "")}
    ${row("Alınan Güvenlik Önlemleri, Yapılan Öneri ve Uyarılar", multiline(form.oneriler))}
  </table>

  <div class="signs">
    <div class="sign">
      <div class="head">Biyosidal Ekip Sorumlusu</div>
      <div class="box">${img(firm.ekipSorumlusuImzaPng, "sig")}${img(firm.stampPng, "stamp")}</div>
      <div>${escapeHtml(firm.ekipSorumlusu)}</div>
    </div>
    <div class="sign">
      <div class="head">Biyosidal Yapılan Yerin Sorumlusu / Yetkilisi - İmza</div>
      <div class="box">${img(form.musteriImzaPng, "sig")}</div>
      <div>${escapeHtml(form.yetkiliAdi)}</div>
    </div>
  </div>

  <div class="note">${UZEM_NOTE}</div>
</div>
<script>${FIT_ONE_PAGE}</script>
</body></html>`;
}
