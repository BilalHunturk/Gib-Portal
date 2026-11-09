import dayjs from "dayjs";

import { GibDocument } from "../../../models/gibDocument";
import {
  DateChunk,
  countDaysInclusive,
  mergeDocuments,
  queryInChunks,
  splitDateRange,
} from "../documentRange";
import { GibSessionExpiredError } from "../gibErrors";

const d = (text: string) => dayjs(text, "YYYY-MM-DD").toDate();
const fmt = (chunk: DateChunk) =>
  `${dayjs(chunk.start).format("YYYY-MM-DD")}..${dayjs(chunk.end).format("YYYY-MM-DD")}`;

function doc(ettn: string, extra: Partial<GibDocument> = {}): GibDocument {
  return {
    ettn,
    belgeNo: "",
    alici: "",
    aliciVknTckn: "",
    tarih: "",
    tutar: "",
    onayDurumu: "Onaylanmadı",
    belgeTuru: "FATURA",
    raw: null,
    ...extra,
  };
}

describe("splitDateRange", () => {
  it("aynı gün tek parça olur", () => {
    expect(splitDateRange(d("2026-11-09"), d("2026-11-09")).map(fmt)).toEqual([
      "2026-11-09..2026-11-09",
    ]);
  });

  it("tam 7 gün tek parça olur", () => {
    expect(splitDateRange(d("2026-11-01"), d("2026-11-07")).map(fmt)).toEqual([
      "2026-11-01..2026-11-07",
    ]);
  });

  it("30 günlük ayı boşluksuz haftalara böler", () => {
    expect(splitDateRange(d("2026-11-01"), d("2026-11-30")).map(fmt)).toEqual([
      "2026-11-01..2026-11-07",
      "2026-11-08..2026-11-14",
      "2026-11-15..2026-11-21",
      "2026-11-22..2026-11-28",
      "2026-11-29..2026-11-30",
    ]);
  });

  it("ay ve yıl geçişlerini doğru yapar", () => {
    expect(splitDateRange(d("2026-12-28"), d("2027-01-05")).map(fmt)).toEqual([
      "2026-12-28..2027-01-03",
      "2027-01-04..2027-01-05",
    ]);
  });

  it("saat bilgisini yok sayar", () => {
    const start = dayjs("2026-11-01T23:30:00").toDate();
    const end = dayjs("2026-11-08T00:10:00").toDate();

    expect(splitDateRange(start, end).map(fmt)).toEqual([
      "2026-11-01..2026-11-07",
      "2026-11-08..2026-11-08",
    ]);
  });

  it("ters aralıkta boş döner", () => {
    expect(splitDateRange(d("2026-11-10"), d("2026-11-01"))).toEqual([]);
  });

  it("parçalar toplamda tüm günleri bir kez kapsar", () => {
    const start = d("2026-01-01");
    const end = d("2026-03-31");
    const chunks = splitDateRange(start, end);
    const covered = chunks.reduce(
      (sum, chunk) => sum + countDaysInclusive(chunk.start, chunk.end),
      0
    );

    expect(covered).toBe(countDaysInclusive(start, end));
    chunks.forEach((chunk) =>
      expect(countDaysInclusive(chunk.start, chunk.end)).toBeLessThanOrEqual(7)
    );
  });
});

describe("mergeDocuments", () => {
  it("ETTN tekrarlarını birleştirir, sonrakini tutar", () => {
    const merged = mergeDocuments([
      [doc("a"), doc("b", { onayDurumu: "Onaylanmadı" })],
      [doc("b", { onayDurumu: "Onaylandı" }), doc("c")],
    ]);

    expect(merged.map((x) => x.ettn)).toEqual(["a", "b", "c"]);
    expect(merged[1].onayDurumu).toBe("Onaylandı");
  });

  it("ETTN yoksa belge no ile birleştirir", () => {
    const merged = mergeDocuments([
      [doc("", { belgeNo: "GIB2026000000001" })],
      [doc("", { belgeNo: "GIB2026000000001" })],
    ]);

    expect(merged).toHaveLength(1);
  });
});

describe("queryInChunks", () => {
  const chunks = splitDateRange(d("2026-11-01"), d("2026-11-21"));

  it("sırayla sorgular, ilerleme bildirir ve birleştirir", async () => {
    const calls: string[] = [];
    const progress: string[] = [];

    const result = await queryInChunks(
      chunks,
      async (chunk) => {
        calls.push(fmt(chunk));
        return [doc(fmt(chunk))];
      },
      { onProgress: (p) => progress.push(`${p.completed}/${p.total}`) }
    );

    expect(calls).toEqual(chunks.map(fmt));
    expect(progress).toEqual(["0/3", "1/3", "2/3", "3/3"]);
    expect(result.documents).toHaveLength(3);
    expect(result.failedChunks).toEqual([]);
  });

  it("kısmi hatada devam eder ve başarısız parçayı raporlar", async () => {
    const result = await queryInChunks(chunks, async (chunk) => {
      if (fmt(chunk).startsWith("2026-11-08")) {
        throw new Error("GİB meşgul");
      }
      return [doc(fmt(chunk))];
    });

    expect(result.documents).toHaveLength(2);
    expect(result.failedChunks).toHaveLength(1);
    expect(result.failedChunks[0].message).toBe("GİB meşgul");
    expect(fmt(result.failedChunks[0])).toBe("2026-11-08..2026-11-14");
  });

  it("tüm parçalar başarısızsa ilk hatayı fırlatır", async () => {
    let n = 0;
    await expect(
      queryInChunks(chunks, async () => {
        n += 1;
        throw new Error(`hata ${n}`);
      })
    ).rejects.toThrow("hata 1");
  });

  it("oturum hatasında hemen durur", async () => {
    const fetchChunk = jest.fn(async () => {
      throw new GibSessionExpiredError();
    });

    await expect(
      queryInChunks(chunks, fetchChunk, {
        shouldAbort: (e) => e instanceof GibSessionExpiredError,
      })
    ).rejects.toBeInstanceOf(GibSessionExpiredError);
    expect(fetchChunk).toHaveBeenCalledTimes(1);
  });
});
