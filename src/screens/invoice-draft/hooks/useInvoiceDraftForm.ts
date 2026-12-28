import type { InvoicePrefill } from "../../../modules/treatment/invoicePrefill";
import type { SavedBuyer, SavedInvoiceLine, SavedInvoiceTemplate } from "../../../modules/buyers/buyer.types";
import { useState } from "react";
import { Alert } from "react-native";

import { InvoiceDraftInput } from "../../../models/invoiceDraft";
import {
  BuyerType,
  DraftLineForm,
  InvoiceDraftFormSnapshot,
} from "../types";
import {
  calculateDraftTotals,
  createLine,
} from "../domain/invoiceDraftCalculations";
import { buildInvoiceDraftInput } from "../domain/invoiceDraftBuilder";
import {
  DraftFieldErrors,
  collectInvoiceDraftErrors,
} from "../domain/invoiceDraftValidation";

/** Önceki faturanın kalemi, yeni faturanın satırı olarak. */
const lineFromSaved = (line: SavedInvoiceLine): DraftLineForm => ({
  ...createLine(),
  malHizmet: line.malHizmet || "",
  miktar: line.miktar || "1",
  birim: line.birim || "C62",
  birimFiyat: line.birimFiyat || "",
  kdvOrani: line.kdvOrani || "20",
  vergiCesidi: line.vergiCesidi || "",
  iskontoArttm: line.iskontoArttm === "Artırım" ? "Artırım" : "İskonto",
  iskontoOrani: line.iskontoOrani || "0",
});

export function useInvoiceDraftForm() {
  const [buyerType, setBuyerType] = useState<BuyerType>("corporate"); // Firma ağırlıklı olarak kurumsal müşterilerle çalışıyor.

  const [vknTckn, setVknTckn] = useState("");
  const [aliciUnvan, setAliciUnvan] = useState("");
  const [aliciAdi, setAliciAdi] = useState("");
  const [aliciSoyadi, setAliciSoyadi] = useState("");
  const [vergiDairesi, setVergiDairesi] = useState("");

  const [adres, setAdres] = useState("");
  const [mahalleSemtIlce, setMahalleSemtIlce] = useState("");
  const [sehir, setSehir] = useState("");
  const [ulke, setUlke] = useState("Türkiye");

  const [showDetailedAddress, setShowDetailedAddress] = useState(false);

  const [binaAdi, setBinaAdi] = useState("");
  const [binaNo, setBinaNo] = useState("");
  const [kapiNo, setKapiNo] = useState("");
  const [kasabaKoy, setKasabaKoy] = useState("");
  const [postaKodu, setPostaKodu] = useState("");

  const [lines, setLines] = useState<DraftLineForm[]>([createLine()]);
  const [note, setNote] = useState("");

  const [taxPickerLineId, setTaxPickerLineId] = useState<string | null>(null);
  const [unitPickerLineId, setUnitPickerLineId] = useState<string | null>(null);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);

  const [faturaTipi, setFaturaTipi] = useState("SATIS");
  const [paraBirimi, setParaBirimi] = useState("TRY");
  const [dovzTLkur, setDovzTLkur] = useState("0");

  const [siparisNumarasi, setSiparisNumarasi] = useState("");
  const [siparisTarihi, setSiparisTarihi] = useState("");

  const [irsaliyeNumarasi, setIrsaliyeNumarasi] = useState("");
  const [irsaliyeTarihi, setIrsaliyeTarihi] = useState("");

  const [tel, setTel] = useState("");
  const [eposta, setEposta] = useState("");
  const [websitesi, setWebsitesi] = useState("");

  const totals = calculateDraftTotals(lines);

  // Hatalar ilk "Taslak Oluştur" denemesinden sonra gösterilir, sonra canlı güncellenir.
  const [showErrors, setShowErrors] = useState(false);

  function updateLine(
    id: string,
    field: keyof Omit<DraftLineForm, "id">,
    value: string
  ) {
    setLines((currentLines) => {
      return currentLines.map((line) => {
        if (line.id !== id) {
          return line;
        }

        return {
          ...line,
          [field]: value,
        };
      });
    });
  }

  function selectTaxType(value: string) {
    if (!taxPickerLineId) {
      return;
    }

    updateLine(taxPickerLineId, "vergiCesidi", value);
    setTaxPickerLineId(null);
  }

  function selectUnit(value: string) {
    if (!unitPickerLineId) {
      return;
    }

    updateLine(unitPickerLineId, "birim", value || "C62");
    setUnitPickerLineId(null);
  }

  function addLine() {
    setLines((currentLines) => [...currentLines, createLine()]);
  }

  function removeLine(id: string) {
    if (lines.length === 1) {
      Alert.alert("Uyarı", "Faturada en az bir mal/hizmet kalemi bulunmalıdır.");
      return;
    }

    setLines((currentLines) => {
      return currentLines.filter((line) => line.id !== id);
    });
  }

  function getFormSnapshot(): InvoiceDraftFormSnapshot {
    return {
      buyerType,

      vknTckn,
      aliciUnvan,
      aliciAdi,
      aliciSoyadi,
      vergiDairesi,

      adres,
      mahalleSemtIlce,
      sehir,
      ulke,

      binaAdi,
      binaNo,
      kapiNo,
      kasabaKoy,
      postaKodu,

      faturaTipi,
      paraBirimi,
      dovzTLkur,

      siparisNumarasi,
      siparisTarihi,

      irsaliyeNumarasi,
      irsaliyeTarihi,

      tel,
      eposta,
      websitesi,

      note,
      lines,
    };
  }

  const fieldErrors: DraftFieldErrors = showErrors
    ? collectInvoiceDraftErrors(getFormSnapshot())
    : {};

  /** Hata yoksa boş string; varsa kullanıcıya gösterilecek özet. */
  function validateForm() {
    const errors = Object.values(collectInvoiceDraftErrors(getFormSnapshot()));
    setShowErrors(true);

    if (errors.length === 0) {
      return "";
    }

    return errors.length === 1
      ? errors[0]
      : `${errors[0]}

Toplam ${errors.length} alan düzeltilmeli; kırmızı işaretli alanlara bakın.`;
  }

  function buildCurrentInvoiceInput(): InvoiceDraftInput {
    return buildInvoiceDraftInput(getFormSnapshot());
  }

  /** İlaçlama formundan gelen alıcı, tek kalem ve not ile formu doldurur. */
  function applyPrefill(prefill: InvoicePrefill) {
    const b = prefill.buyer;
    if (b) {
      applyBuyerFields(b);
    }
    setLines([lineFromSaved(prefill.line)]);
    setFaturaTipi(prefill.faturaTipi);
    setShowAdvancedFields(prefill.faturaTipi !== "SATIS");
    setNote(prefill.note);
  }

  function applyBuyerFields(b: SavedBuyer) {
    setBuyerType(b.type === "person" ? "person" : "corporate");
    setVknTckn(b.vknTckn || "");
    setAliciUnvan(b.aliciUnvan || "");
    setAliciAdi(b.aliciAdi || "");
    setAliciSoyadi(b.aliciSoyadi || "");
    setVergiDairesi(b.vergiDairesi || "");
    setAdres(b.adres || "");
    setMahalleSemtIlce(b.mahalleSemtIlce || "");
    setSehir(b.sehir || "");
    setUlke(b.ulke || "Türkiye");
    setTel(b.tel || "");
    setEposta(b.eposta || "");
    setWebsitesi(b.websitesi || "");
  }

  function applySavedInvoiceTemplate(template: SavedInvoiceTemplate) {
    if (Array.isArray(template.lines) && template.lines.length > 0) {
      setLines(template.lines.map(lineFromSaved));
    }
    if (template.note !== undefined) {
      setNote(template.note);
    }
    if (template.faturaTipi) {
      setFaturaTipi(template.faturaTipi);
    }
    if (template.paraBirimi) {
      setParaBirimi(template.paraBirimi);
    }
    if (template.dovzTLkur !== undefined) {
      setDovzTLkur(template.dovzTLkur);
    }
  }

  /** Kullanıcının kalemlerde henüz manuel bir değer girip girmediğini kontrol eder. */
  function hasCustomLines() {
    if (lines.length > 1) return true;
    const first = lines[0];
    if (!first) return false;
    return Boolean(first.malHizmet.trim() || first.birimFiyat.trim());
  }

  /** Kayıtlı alıcıyı (ve istenirse önceki fatura kalemlerini) forma uygular. */
  function applySavedBuyer(
    buyer: SavedBuyer,
    options: { includeTemplate?: boolean } = {}
  ) {
    applyBuyerFields(buyer);
    if (options.includeTemplate && buyer.lastInvoice) {
      applySavedInvoiceTemplate(buyer.lastInvoice);
    }
  }

  /** Düzenlenen taslağın GİB'deki tüm alanlarını forma yazar. */
  function applySnapshot(s: InvoiceDraftFormSnapshot) {
    setBuyerType(s.buyerType);
    setVknTckn(s.vknTckn);
    setAliciUnvan(s.aliciUnvan);
    setAliciAdi(s.aliciAdi);
    setAliciSoyadi(s.aliciSoyadi);
    setVergiDairesi(s.vergiDairesi);
    setAdres(s.adres);
    setMahalleSemtIlce(s.mahalleSemtIlce);
    setSehir(s.sehir);
    setUlke(s.ulke);
    setBinaAdi(s.binaAdi);
    setBinaNo(s.binaNo);
    setKapiNo(s.kapiNo);
    setKasabaKoy(s.kasabaKoy);
    setPostaKodu(s.postaKodu);
    setShowDetailedAddress(Boolean(s.binaAdi || s.binaNo || s.kapiNo || s.kasabaKoy || s.postaKodu));
    setFaturaTipi(s.faturaTipi);
    setParaBirimi(s.paraBirimi);
    setDovzTLkur(s.dovzTLkur);
    setSiparisNumarasi(s.siparisNumarasi);
    setSiparisTarihi(s.siparisTarihi);
    setIrsaliyeNumarasi(s.irsaliyeNumarasi);
    setIrsaliyeTarihi(s.irsaliyeTarihi);
    setShowAdvancedFields(Boolean(s.siparisNumarasi || s.irsaliyeNumarasi || s.faturaTipi !== "SATIS"));
    setTel(s.tel);
    setEposta(s.eposta);
    setWebsitesi(s.websitesi);
    setNote(s.note);
    setLines(s.lines);
  }

  function resetFormAfterSuccess() {
    setLines([createLine()]);
    setNote("");
    setShowErrors(false);
  }

  return {
    buyerType,
    setBuyerType,
    vknTckn,
    setVknTckn,
    aliciUnvan,
    setAliciUnvan,
    aliciAdi,
    setAliciAdi,
    aliciSoyadi,
    setAliciSoyadi,
    vergiDairesi,
    setVergiDairesi,

    adres,
    setAdres,
    mahalleSemtIlce,
    setMahalleSemtIlce,
    sehir,
    setSehir,
    ulke,
    setUlke,
    showDetailedAddress,
    setShowDetailedAddress,
    binaAdi,
    setBinaAdi,
    binaNo,
    setBinaNo,
    kapiNo,
    setKapiNo,
    kasabaKoy,
    setKasabaKoy,
    postaKodu,
    setPostaKodu,

    lines,
    updateLine,
    addLine,
    removeLine,
    note,
    setNote,
    totals,

    taxPickerLineId,
    setTaxPickerLineId,
    selectTaxType,
    unitPickerLineId,
    setUnitPickerLineId,
    selectUnit,

    showAdvancedFields,
    setShowAdvancedFields,
    faturaTipi,
    setFaturaTipi,
    paraBirimi,
    setParaBirimi,
    dovzTLkur,
    setDovzTLkur,
    siparisNumarasi,
    setSiparisNumarasi,
    siparisTarihi,
    setSiparisTarihi,
    irsaliyeNumarasi,
    setIrsaliyeNumarasi,
    irsaliyeTarihi,
    setIrsaliyeTarihi,
    tel,
    setTel,
    eposta,
    setEposta,
    websitesi,
    setWebsitesi,

    getFormSnapshot,
    fieldErrors,
    validateForm,
    buildCurrentInvoiceInput,
    resetFormAfterSuccess,
    applyPrefill,
    applySnapshot,
    applySavedBuyer,
    applySavedInvoiceTemplate,
    hasCustomLines,
  };
}

export type InvoiceDraftFormController = ReturnType<typeof useInvoiceDraftForm>;
