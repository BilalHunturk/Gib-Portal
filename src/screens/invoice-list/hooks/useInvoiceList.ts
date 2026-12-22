import dayjs from "dayjs";
import { useEffect, useRef, useState } from "react";

import { GibDocument } from "../../../models/gibDocument";
import { readInvoiceListCache, writeInvoiceListCache } from "../../../modules/invoiceCache/invoiceListCache";
import {
  ChunkFailure,
  ChunkProgress,
  GibService,
  mergeDocuments,
} from "../../../services/gib";
import { applyUpdates, sortByDateDesc } from "../domain/invoiceListMerge";

type UseInvoiceListParams = {
  gib: GibService;
};

const monthOf = (date: Date) => dayjs(date).format("YYYY-MM");

export function useInvoiceList({ gib }: UseInvoiceListParams) {
  const [documents, setDocuments] = useState<GibDocument[]>([]);
  // İlk sorgu açılışta başlar; o ana kadar "fatura yok" yazmasın.
  const [loading, setLoading] = useState(true);
  /** Telefonda saklı liste gösteriliyorsa kaydedildiği an; GİB cevabı gelince null. */
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  /** Listedeki belgelerin GİB'den alındığı aralık. */
  const loadedRange = useRef<{ start: Date; end: Date } | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<ChunkProgress | null>(null);
  const [failedChunks, setFailedChunks] = useState<ChunkFailure[]>([]);

  const [startDate, setStartDate] = useState<Date>(
    dayjs().startOf("month").toDate()
  );
  const [endDate, setEndDate] = useState<Date>(new Date());

  // Eski bir sorgunun sonucu yenisinin üzerine yazılmasın.
  const requestIdRef = useRef(0);
  /**
   * Sorgu sürerken oluşan ya da değişen belgeler. Sorgunun cevabı bunlardan
   * eski olabilir; yeni kesilen fatura listeden kaybolmasın diye üstüne işlenir.
   */
  const updatesDuringLoad = useRef<GibDocument[]>([]);

  async function loadDocuments(range?: { start: Date; end: Date }) {
    const start = range?.start ?? startDate;
    const end = range?.end ?? endDate;
    const requestId = ++requestIdRef.current;
    updatesDuringLoad.current = [];

    setError("");
    setFailedChunks([]);

    try {
      setLoading(true);

      const result = await gib.getIssuedDocumentsInRange(start, end, (p) => {
        if (requestId === requestIdRef.current) {
          setProgress(p);
        }
      });

      if (requestId !== requestIdRef.current) {
        return;
      }

      loadedRange.current = { start, end };
      setDocuments(applyUpdates(sortByDateDesc(result.documents), updatesDuringLoad.current, { start, end }));
      setCachedAt(null);
      setFailedChunks(result.failedChunks);
    } catch (err: any) {
      if (requestId === requestIdRef.current) {
        setError(err?.message ?? "Belgeler alınamadı.");
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setProgress(null);
      }
    }
  }

  /** Sadece başarısız haftaları yeniden sorgular ve mevcut listeye ekler. */
  async function retryFailedChunks() {
    if (failedChunks.length === 0) {
      return;
    }

    const requestId = ++requestIdRef.current;
    updatesDuringLoad.current = [];
    const chunksToRetry = failedChunks;

    setError("");

    try {
      setLoading(true);

      const result = await gib.retryDocumentChunks(chunksToRetry, (p) => {
        if (requestId === requestIdRef.current) {
          setProgress(p);
        }
      });

      if (requestId !== requestIdRef.current) {
        return;
      }

      setDocuments((current) =>
        sortByDateDesc(mergeDocuments([current, result.documents, updatesDuringLoad.current.filter((doc) =>
          current.some((shown) => shown.ettn === doc.ettn)
        )]))
      );
      setFailedChunks(result.failedChunks);
    } catch (err: any) {
      if (requestId === requestIdRef.current) {
        setError(err?.message ?? "Belgeler alınamadı.");
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setProgress(null);
      }
    }
  }

  /** Ay kısayolu: seçilen ayın tamamını (içinde bulunulan ay ise bugüne kadar) yükler. */
  function selectMonth(monthOffset: number) {
    const month = dayjs().add(monthOffset, "month");
    const start = month.startOf("month").toDate();
    const monthEnd = month.endOf("month");
    const end = (monthEnd.isAfter(dayjs()) ? dayjs() : monthEnd)
      .startOf("day")
      .toDate();

    setStartDate(start);
    setEndDate(end);
    loadDocuments({ start, end });
  }

  /** Onay gibi işlemlerden sonra güncellenen belgeleri listede değiştirir. */
  function replaceDocuments(updated: GibDocument[]) {
    updatesDuringLoad.current.push(...updated);
    const range = loadedRange.current ?? { start: startDate, end: endDate };
    setDocuments((current) => applyUpdates(current, updated, range));
  }

  // Bu ayın eksiksiz listesi, bir sonraki açılışta hemen göstermek için saklanır.
  useEffect(() => {
    const range = loadedRange.current;
    const thisMonth = monthOf(new Date());
    if (!range || loading || cachedAt || failedChunks.length > 0) return;
    if (dayjs(range.start).date() !== 1 || monthOf(range.start) !== thisMonth || !dayjs(range.end).isSame(dayjs(), "day")) return;
    writeInvoiceListCache(gib.username, thisMonth, documents).catch((err) =>
      console.warn("fatura listesi saklanamadı", err)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents, loading]);

  async function showCachedList() {
    const cached = await readInvoiceListCache(gib.username, monthOf(new Date()));
    // GİB daha önce cevap verdiyse eski liste onun üzerine yazılmaz.
    if (!cached || loadedRange.current) return;
    setDocuments(cached.documents);
    setCachedAt(cached.savedAt);
  }

  useEffect(() => {
    showCachedList().catch((err) => console.warn("saklanan liste okunamadı", err));
    loadDocuments();
    // İlk açılışta bir kez listelemek için dependency bilinçli olarak boş bırakıldı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    documents,
    loading,
    cachedAt,
    error,
    progress,
    failedChunks,
    startDate,
    endDate,
    setStartDate,
    setEndDate,
    loadDocuments: () => loadDocuments(),
    retryFailedChunks,
    selectMonth,
    replaceDocuments,
  };
}
