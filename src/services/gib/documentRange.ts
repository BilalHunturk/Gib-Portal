import dayjs from "dayjs";

import { GibDocument } from "../../models/gibDocument";

/** e-Arşiv portalı tek sorguda en fazla bu kadar günü (uçlar dahil) kabul ediyor. */
export const GIB_MAX_QUERY_DAYS = 7;

/** Tek seferde izin verilen toplam aralık (çok sayıda istek atmamak için). */
export const MAX_RANGE_DAYS = 92;

export type DateChunk = {
  start: Date;
  end: Date;
};

function startOfDay(date: Date) {
  return dayjs(date).startOf("day");
}

/** Uçlar dahil gün sayısı: aynı gün -> 1. */
export function countDaysInclusive(start: Date, end: Date): number {
  return startOfDay(end).diff(startOfDay(start), "day") + 1;
}

/**
 * [start, end] aralığını (uçlar dahil) en fazla `maxDays` günlük, çakışmayan
 * ve boşluksuz parçalara böler.
 */
export function splitDateRange(
  start: Date,
  end: Date,
  maxDays: number = GIB_MAX_QUERY_DAYS
): DateChunk[] {
  if (maxDays < 1) {
    throw new Error("maxDays en az 1 olmalıdır.");
  }

  const first = startOfDay(start);
  const last = startOfDay(end);

  if (first.isAfter(last)) {
    return [];
  }

  const chunks: DateChunk[] = [];
  let cursor = first;

  while (!cursor.isAfter(last)) {
    const chunkEnd = cursor.add(maxDays - 1, "day");
    const end = chunkEnd.isAfter(last) ? last : chunkEnd;

    chunks.push({ start: cursor.toDate(), end: end.toDate() });
    cursor = end.add(1, "day");
  }

  return chunks;
}

function documentKey(doc: GibDocument): string {
  return doc.ettn || doc.belgeNo || "";
}

/**
 * Parça sonuçlarını birleştirir; aynı ETTN (yoksa belge no) bir kez yer alır.
 * Sonra gelen kayıt öncekini ezer (ör. yeniden denemede güncellenen durum).
 */
export function mergeDocuments(lists: GibDocument[][]): GibDocument[] {
  const byKey = new Map<string, GibDocument>();
  const withoutKey: GibDocument[] = [];

  for (const list of lists) {
    for (const doc of list) {
      const key = documentKey(doc);

      if (key) {
        byKey.set(key, doc);
      } else {
        withoutKey.push(doc);
      }
    }
  }

  return [...byKey.values(), ...withoutKey];
}

export type ChunkFailure = DateChunk & { message: string };

export type ChunkedQueryResult = {
  documents: GibDocument[];
  failedChunks: ChunkFailure[];
};

export type ChunkProgress = { completed: number; total: number };

/**
 * Parçaları sırayla sorgular (GİB'i yormamak ve oturumu korumak için paralel
 * değil). Bir parça hata verirse diğerleriyle devam eder; hepsi başarısızsa
 * ilk hatayı fırlatır. Oturum hatasında hemen durur.
 */
export async function queryInChunks(
  chunks: DateChunk[],
  fetchChunk: (chunk: DateChunk) => Promise<GibDocument[]>,
  options: {
    onProgress?: (progress: ChunkProgress) => void;
    shouldAbort?: (error: unknown) => boolean;
  } = {}
): Promise<ChunkedQueryResult> {
  const results: GibDocument[][] = [];
  const failedChunks: ChunkFailure[] = [];
  let firstError: unknown = null;

  options.onProgress?.({ completed: 0, total: chunks.length });

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];

    try {
      results.push(await fetchChunk(chunk));
    } catch (error: any) {
      if (options.shouldAbort?.(error)) {
        throw error;
      }

      firstError ??= error;
      failedChunks.push({
        ...chunk,
        message: error?.message ?? "Sorgu başarısız oldu.",
      });
    }

    options.onProgress?.({ completed: index + 1, total: chunks.length });
  }

  if (chunks.length > 0 && failedChunks.length === chunks.length) {
    throw firstError;
  }

  return { documents: mergeDocuments(results), failedChunks };
}
