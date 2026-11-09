import { DraftLineForm, DraftLineTotal, DraftTotals } from "../types";
import { calculateInvoiceLine, round2 } from "../../../models/invoiceDraft";

export function createLine(): DraftLineForm {
  return {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    malHizmet: "Hizmet Bedeli",
    miktar: "1",
    birimFiyat: "100",
    kdvOrani: "20",
    birim: "C62",
    vergiCesidi: " ",
    iskontoArttm: "İskonto",
    iskontoOrani: "0",
  };
}

export function toNumber(value: string) {
  const normalized = value.replace(",", ".").trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatMoney(value: number) {
  return value.toFixed(2);
}

export function calculateLineTotal(line: DraftLineForm): DraftLineTotal {
  const calculated = calculateInvoiceLine({
    malHizmet: line.malHizmet,
    miktar: toNumber(line.miktar),
    birimFiyat: toNumber(line.birimFiyat),
    kdvOrani: toNumber(line.kdvOrani),
    birim: line.birim,
    vergiCesidi: line.vergiCesidi,
    iskontoArttm: line.iskontoArttm,
    iskontoOrani: toNumber(line.iskontoOrani),
  });

  return {
    miktar: calculated.miktar,
    birimFiyat: calculated.birimFiyat,
    kdvOrani: calculated.kdvOrani,
    araToplam: calculated.fiyat,
    iskontoTutari: calculated.iskontoTutari,
    matrah: calculated.malHizmetTutari,
    kdvTutari: calculated.kdvTutari,
    genelToplam: round2(calculated.malHizmetTutari + calculated.kdvTutari),
  };
}

export function calculateDraftTotals(lines: DraftLineForm[]): DraftTotals {
  return lines.reduce(
    (sum, line) => {
      const lineTotal = calculateLineTotal(line);

      return {
        araToplam: round2(sum.araToplam + lineTotal.araToplam),
        toplamIskonto:
          line.iskontoArttm === "İskonto"
            ? round2(sum.toplamIskonto + lineTotal.iskontoTutari)
            : sum.toplamIskonto,
        toplamArtirim:
          line.iskontoArttm === "Artırım"
            ? round2(sum.toplamArtirim + lineTotal.iskontoTutari)
            : sum.toplamArtirim,
        matrah: round2(sum.matrah + lineTotal.matrah),
        kdvTutari: round2(sum.kdvTutari + lineTotal.kdvTutari),
        genelToplam: round2(sum.genelToplam + lineTotal.genelToplam),
      };
    },
    {
      araToplam: 0,
      toplamIskonto: 0,
      toplamArtirim: 0,
      matrah: 0,
      kdvTutari: 0,
      genelToplam: 0,
    }
  );
}
