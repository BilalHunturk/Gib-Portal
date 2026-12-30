import { GIB_UNITS } from "../../../constants/gibUnits";
import { escapeHtml as e } from "../../../modules/treatment/formHtml";
import { formatTrMoney } from "../../../utils/money";

const money = (value: unknown) => `${formatTrMoney(Number(value) || 0)} TL`;
const unitName = (code: unknown) => GIB_UNITS.find((unit) => unit.value === code)?.label ?? String(code ?? "");

/**
 * Deneme faturasının görünümü. Gerçek fatura sanılmasın diye GİB adı, logosu ve
 * karekodu yoktur; sayfanın başında ve sonunda geçersiz olduğu yazar.
 */
export function demoInvoiceHtml(detail: Record<string, any>, status: string): string {
  const buyer = detail.aliciUnvan || `${detail.aliciAdi ?? ""} ${detail.aliciSoyadi ?? ""}`.trim();
  const rows = (Array.isArray(detail.malHizmetTable) ? detail.malHizmetTable : [])
    .map(
      (row: any) => `<tr>
        <td>${e(row.malHizmet)}</td>
        <td class="n">${e(String(row.miktar).replace(".", ","))} ${e(unitName(row.birim))}</td>
        <td class="n">${money(row.birimFiyat)}</td>
        <td class="n">%${e(String(row.kdvOrani))}</td>
        <td class="n">${money(row.malHizmetTutari)}</td>
      </tr>`
    )
    .join("");

  return `<!doctype html>
<html><head><style>
  body { color: #1c2430; font-size: 12px; }
  .stamp { margin-top: 40px; text-align: center; font-size: 44px; font-weight: 800; color: #b42318; }
  .banner { border: 2px solid #b42318; color: #b42318; padding: 8px; text-align: center; font-weight: 700; }
  h1 { font-size: 20px; margin: 16px 0 4px; }
  .box { margin: 12px 0; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #c9d0d8; padding: 6px; text-align: left; }
  .n { text-align: right; }
  .totals { width: 50%; margin-left: 50%; }
  .note { margin-top: 14px; white-space: pre-line; }
</style></head><body>
  <div class="banner">DENEME BELGESİ: Fatura değildir, hiçbir kuruma gönderilmedi, geçersizdir.</div>
  <h1>Örnek fatura</h1>
  <div>No: ${e(detail.belgeNumarasi)} · Tarih: ${e(detail.faturaTarihi)} · Durum: ${e(status)}</div>
  <div class="box"><b>Satıcı</b><br/>Örnek İlaçlama Firması</div>
  <div class="box"><b>Alıcı</b><br/>${e(buyer)}<br/>${e(detail.bulvarcaddesokak)} ${e(detail.mahalleSemtIlce)} ${e(detail.sehir)}<br/>
    VKN/TCKN: ${e(detail.vknTckn)}${detail.vergiDairesi ? ` · Vergi dairesi: ${e(detail.vergiDairesi)}` : ""}</div>
  <table><tr><th>Mal / hizmet</th><th class="n">Miktar</th><th class="n">Birim fiyat</th><th class="n">KDV</th><th class="n">Tutar</th></tr>${rows}</table>
  <table class="totals">
    <tr><td>Matrah</td><td class="n">${money(detail.matrah)}</td></tr>
    <tr><td>KDV</td><td class="n">${money(detail.hesaplanankdv)}</td></tr>
    <tr><td><b>Ödenecek</b></td><td class="n"><b>${money(detail.odenecekTutar)}</b></td></tr>
  </table>
  <div class="note">${e(detail.not)}</div>
  <div class="stamp">DENEME · GEÇERSİZDİR</div>
</body></html>`;
}
