import dayjs from "dayjs";
import { useEffect, useRef, useState } from "react";

import { GibDocument } from "../../../models/gibDocument";
import {
  ChunkFailure,
  ChunkProgress,
  GibService,
  mergeDocuments,
} from "../../../services/gib";
import { parseDocumentDate } from "../domain/invoiceListDate";

type UseInvoiceListParams = {
  gib: GibService;
};

function sortByDateDesc(docs: GibDocument[]) {
  return [...docs].sort((a, b) => parseDocumentDate(b.tarih) - parseDocumentDate(a.tarih));
}

export function useInvoiceList({ gib }: UseInvoiceListParams) {
  const [documents, setDocuments] = useState<GibDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<ChunkProgress | null>(null);
  const [failedChunks, setFailedChunks] = useState<ChunkFailure[]>([]);

  const [startDate, setStartDate] = useState<Date>(
    dayjs().startOf("month").toDate()
  );
  const [endDate, setEndDate] = useState<Date>(new Date());

  // Eski bir sorgunun sonucu yenisinin üzerine yazılmasın.
  const requestIdRef = useRef(0);

  async function loadDocuments(range?: { start: Date; end: Date }) {
    const start = range?.start ?? startDate;
    const end = range?.end ?? endDate;
    const requestId = ++requestIdRef.current;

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

      setDocuments(sortByDateDesc(result.documents));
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
        sortByDateDesc(mergeDocuments([current, result.documents]))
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
    setDocuments((current) => sortByDateDesc(mergeDocuments([current, updated])));
  }

  useEffect(() => {
    loadDocuments();
    // İlk açılışta bir kez listelemek için dependency bilinçli olarak boş bırakıldı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    documents,
    loading,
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
