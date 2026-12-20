# Faturalardan Firma Aktarımı — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Son 5 yılın onaylı GİB faturalarındaki bütün firmaları (bugün 221) adresleriyle tek tuşla getirmek ve aranabilir göstermek.

**Architecture:** Saf kurallar (`firmRules`) ekrandan ve veritabanından ayrıdır. `firmImporter` haftaları, sonra ayrıntıları sırayla işler; GİB ve bekleme dışarıdan verilir, sahte GİB ile sınanır. Aktarım modül düzeyinde tek iş olarak yaşar, ekranlar durumunu dinler.

**Tech Stack:** Expo 56, expo-sqlite, React Navigation native-stack, jest-expo; testte gerçek SQL için `node:sqlite`.

**Spec:** `docs/superpowers/specs/2026-12-20-firma-aktarimi-design.md`

## Global Constraints

- Yeni paket yok. Expo v56 belgeleri esas: https://docs.expo.dev/versions/v56.0.0/
- 5 yıl, 7 günlük parça, yenileme son 35 gün. Tek istek, arada en az 500 ms; hatada 5 sn, 30 sn; art arda 4 hatada dur.
- Elle değiştirilen alan hiçbir zaman ezilmez. `11111111111` ve boş numara ada göre ayrılır.
- GİB'den yalnızca `getIssuedDocuments` ve `getInvoiceDetails` çağrılır. Günlüğe ad, VKN, tutar yazılmaz.
- Testler ve denemeler gerçek GİB'e bağlanmaz (`.env.local` şu an `prod`).

## Review Focus

1. Aynı fatura yeniden gelirse sayı artmamalı (Görev 2).
2. Sayılan fatura sonra iptal olursa sayı ve son tarih geri gitmeli; tek faturası buysa firma listeden çıkmalı (Görev 2).
3. Aktarım yarıda kesilirse yarım hafta "bitti" sayılmamalı (Görev 2).
4. "ŞEN İNŞAAT " ve "Şen inşaat" VKN'siz tek firma olmalı (Görev 1).
5. `05-03-2025` 5 Mart okunmalı, 3 Mayıs değil (Görev 1; deneme sırasında bulundu).

## Önkoşul

Kroki/risk analizi işi commit edilmemiş duruyor ve Görev 5'in dokunacağı üç dosyayı değiştiriyor. Kullanıcının onayıyla
önce o iş ayrı commit edilir.

- [x] **Görev 0: Deneme.** Gerçek hesapta 261 hafta, 221 firma (tasarım bölüm 4). Kodu Görev 5'te silinir.

---

### Görev 1: Saf kurallar

**Files:** Create `src/modules/firms/firm.types.ts`, `src/modules/firms/firmRules.ts`; Modify `src/screens/invoice-list/domain/invoiceListDate.ts`; Test `src/modules/firms/__tests__/firmRules.test.ts`

**Interfaces — Produces:**

```ts
type FirmField = "ad" | "telefon" | "eposta";
type Firm = {
  id: string; vknTckn: string; ad: string; tur: "corporate" | "person"; vergiDairesi: string;
  telefon: string; eposta: string; ilkFatura: string; sonFatura: string; faturaSayisi: number;
  sonFaturaJson: string | null; elleAlanlar: FirmField[];
  ayrintiDurumu: "bekliyor" | "tamam" | "alinamadi"; updatedAt: string;
};
type FirmAddress = { id: string; firmId: string; adres: string; ilce: string; sehir: string; kaynak: "fatura" | "elle" };
type FirmInvoice = { ettn: string; belgeNo: string; firmId: string; ad: string; vknTckn: string; tarih: string; tutar: string; sayilir: boolean };
type FirmRecord = { firm: Firm; addresses: FirmAddress[] };

firmIdOf(vknTckn: string, ad: string): string
toFirmInvoice(doc: GibDocument, weekStart: string, cancelled: ReadonlySet<string>): FirmInvoice | null  // ETTN yoksa null
isRecent(firm: Pick<Firm, "sonFatura">, today: string): boolean                                        // 365 gün dahil
matchesFirm(record: FirmRecord, query: string): boolean
scanWeeks(today: string, years: number): { start: string; end: string }[]   // yeniden eskiye, tarihler YYYY-AA-GG
```

- [ ] **Step 1: Başarısız testleri yaz**

```ts
expect(firmIdOf("1234567890", "A")).toBe("vkn:1234567890");
expect(firmIdOf("11111111111", "ŞEN İNŞAAT ")).toBe(firmIdOf("", "Şen  inşaat"));
expect(firmIdOf("11111111111", "Ali")).not.toBe(firmIdOf("11111111111", "Veli"));
expect(toFirmInvoice(doc({ onayDurumu: "Onaylanmadı" }), "2026-12-14", new Set())!.sayilir).toBe(false);
expect(toFirmInvoice(doc({ ettn: "e1" }), "2026-12-14", new Set(["e1"]))!.sayilir).toBe(false);
expect(toFirmInvoice(doc({ tarih: "05-03-2025" }), "2025-03-03", new Set())!.tarih).toBe("2025-03-05");
expect(toFirmInvoice(doc({ tarih: "bozuk" }), "2026-12-14", new Set())!.tarih).toBe("2026-12-14");
expect(isRecent({ sonFatura: "2025-12-20" }, "2026-12-20")).toBe(true);
expect(isRecent({ sonFatura: "2025-12-19" }, "2026-12-20")).toBe(false);
expect(scanWeeks("2026-12-20", 5)[0].end).toBe("2026-12-20");
expect(scanWeeks("2026-12-20", 5).at(-1)!.start <= "2021-12-20").toBe(true);
```

`matchesFirm`: "ilkadim" → "İlkadım" ilçesi, "0532" → telefon, "12345" → VKN.

- [ ] **Step 2:** `npx jest firmRules` → FAIL.
- [ ] **Step 3:** Yaz. `invoiceListDate.ts` dayjs `customParseFormat` eklentisini kendisi yükler. Hafta sınırları sabit bir pazartesiye hizalanır ki başka gün sürdürülünce aynı haftalar tanınsın; ilk parça bugünde biter.
- [ ] **Step 4:** `npx jest firmRules` → PASS.
- [ ] **Step 5:** Commit: `feat(firms): firma eşleştirme ve hafta kuralları`

### Görev 2: Firma veritabanı

**Files:** Create `src/modules/firms/firmDb.ts`, `src/testing/sqliteTestDb.ts`; Test `src/modules/firms/__tests__/firmDb.test.ts`

**Interfaces — Produces:**

```ts
openTestDb(): TestDb   // node:sqlite üstünde runAsync, getAllAsync, getFirstAsync, execAsync, withExclusiveTransactionAsync
initFirmTables(): Promise<void>
saveWeek(week: { start: string; end: string }, invoices: FirmInvoice[], complete: boolean): Promise<void>  // tek işlem
finishedWeeks(): Promise<Set<string>>                                   // hafta başı
firmsWithoutDetail(): Promise<{ firmId: string; ettn: string }[]>       // en yeni fatura önce
saveDetail(firmId: string, buyer: SavedBuyer): Promise<void>
markDetailFailed(firmId: string): Promise<void>
retryDetails(firmId?: string): Promise<void>                            // "alinamadi" → "bekliyor"
listFirms(): Promise<FirmRecord[]>
getFirm(id: string): Promise<(FirmRecord & { invoices: FirmInvoice[] }) | null>
updateFirm(id: string, changes: Partial<Pick<Firm, FirmField>>): Promise<void>
saveAddress(address: FirmAddress): Promise<void>
```

- [ ] **Step 1: Başarısız testleri yaz** (gerçek SQL ile)
  - Aynı fatura iki `saveWeek`'te → sayı 1.
  - İki faturadan yenisi `sayilir: false` gelir → sayı 1, `sonFatura` eski tarih; tek faturası iptal olan firma `listFirms`'te yok.
  - Ad en yeni faturadan gelir; `updateFirm({ ad })` sonrası yeni hafta adı değiştirmez.
  - `updateFirm({ telefon })` sonrası `saveDetail` telefonu değiştirmez, boş e-postayı doldurur.
  - Farklı adres → 2 adres; yalnız boşluk/harf farkı → 1 adres. `kaynak: "elle"` adres ezilmez.
  - Daha yeni fatura gelince `ayrintiDurumu` "bekliyor" olur.
  - `saveWeek` ortasında hata → ne fatura ne hafta kalır. `complete: false` (bugünü içeren hafta) `finishedWeeks`'te yok.
- [ ] **Step 2:** `npx jest firmDb` → FAIL.
- [ ] **Step 3:** Yaz. Firma özeti, o haftada geçen firmalar için `firm_invoices`'tan yeniden hesaplanır.
- [ ] **Step 4:** `npx jest firmDb` → PASS.
- [ ] **Step 5:** Commit: `feat(firms): firma tabloları`

### Görev 3: Aktarım

**Files:** Create `src/modules/firms/firmImporter.ts`; Modify `App.tsx`; Test `src/modules/firms/__tests__/firmImporter.test.ts`

**Interfaces — Consumes:** Görev 1-2. **Produces:**

```ts
type ImportState = {
  calisiyor: boolean; asama: "hafta" | "adres" | null; biten: number; toplam: number;
  basarisizHafta: number; sonuc: "bitti" | "durduruldu" | "oturum" | "gib-hatasi" | null;
};
startImport(gib: ImportGib, mode: "tam" | "yenile", wait?: (ms: number) => Promise<void>): Promise<void>  // çalışan varsa onu döner
stopImport(): void
useImportState(): ImportState
```

`ImportGib = Pick<GibService, "getIssuedDocuments" | "getInvoiceDetails">`.

- [ ] **Step 1: Başarısız testleri yaz** (sahte `gib`, anında dönen `wait`)
  - "tam": biten haftalar yeniden sorgulanmaz, ayrıntı haftalardan sonra istenir. "yenile": son 35 gün bitmiş olsa da sorgulanır.
  - Beklemeler 5000 ve 30000; üçüncü hatada geçilir. Art arda 4 başarısız hafta ya da firma → `gib-hatasi`, 5.si istenmez; o firmalar "bekliyor" kalır.
  - Ayrıntı `null` → `alinamadi`, sıradakine geçilir.
  - `GibSessionExpiredError` → `oturum`, kalan istek yok. `stopImport` → `durduruldu`, biten hafta kayıtlı.
  - İki `startImport` tek aktarım çalıştırır; aynı anda birden çok istek yok.
- [ ] **Step 2:** `npx jest firmImporter` → FAIL.
- [ ] **Step 3:** Yaz. Ayrıntı `mapGibInvoiceDetailToSavedBuyer` ile çevrilir. `App.tsx`: kilitlenince ve çıkışta `stopImport()`.
- [ ] **Step 4:** `npx jest firmImporter` ve `npx tsc --noEmit` → temiz.
- [ ] **Step 5:** Commit: `feat(firms): GİB faturalarından firma aktarımı`

### Görev 4: Alıcı araması ve yedek

**Files:** Modify `src/modules/buyers/buyerRepository.ts`, `src/modules/backup/backupPlan.ts`, `src/modules/backup/backupStore.ts`; Test `src/modules/buyers/__tests__/buyerSearch.test.ts`, `src/modules/backup/__tests__/firmBackup.test.ts`

**Interfaces:** `searchBuyers(query, limit?)` imzası değişmez. `APP_DATA_TABLES`'a `"firms"`, `"firm_addresses"` eklenir.

- [ ] **Step 1: Başarısız testleri yaz:** son 300'ün dışındaki alıcı bulunur; aynı VKN iki tabloda varsa tek sonuç ve `buyers` kaydı; yalnız `firms`'teki firma adres ve `lastInvoice` ile gelir; boş arama `[]`. Yedekte `firm_invoices` yok; geri yükleme telefondaki firmayı ezmez; geri yüklenen firmanın üstüne tarama gelince ikinci firma oluşmaz, elle yazılan telefon kalır; eski yedek dosyası (firma tablosu yok) yine açılır.
- [ ] **Step 2:** `npx jest buyerSearch firmBackup` → FAIL.
- [ ] **Step 3:** Yaz. Geri yüklemeden önce `initFirmTables` çağrılır. Aktarım bitince ya da durunca `requestBackup()`.
- [ ] **Step 4:** `npx jest buyers backup` → PASS.
- [ ] **Step 5:** Commit: `feat(firms): firmaları alıcı aramasına ve yedeğe ekle`

### Görev 5: Ekranlar

**Files:** Create `src/screens/firms/FirmListScreen.tsx`, `FirmScreen.tsx`, `firmLinks.ts`; Modify `src/navigation/AppNavigator.tsx`, `src/screens/InvoiceListScreen.tsx`, `src/screens/invoice-list/components/InvoiceListHeader.tsx`, `src/screens/treatment/TreatmentFormScreen.tsx`; Delete `src/spikes/`; Test `src/screens/firms/__tests__/firmLinks.test.ts`

**Interfaces — Produces:** rotalar `FirmList: undefined`, `Firm: { firmId: string }`; `TreatmentForm` parametresine `customer?: CustomerDraft`; `telLink(tel: string): string`, `mapLink(address: string): string`.

- [ ] **Step 1:** `firmLinks` testleri: `"0532 111 22 33"` → `tel:05321112233`; harita bağlantısında Türkçe harf ve `&` kaçışlanır. FAIL gör, yaz, PASS gör.
- [ ] **Step 2:** `FirmListScreen`: arama; Tümü / Son 1 yıl / Daha eski; boşken "Faturalardan firmaları getir"; sürerken ilerleme ve "Durdur"; yarım kalmışsa "Devam et"; bitmişse "Yenile"; "N hafta alınamadı · Yeniden dene".
- [ ] **Step 3:** `FirmScreen`: bilgiler, adresler, fatura tarihleri; Ara, Haritada aç, Fatura kes (`repeatBuyer`), İlaçlama formu; düzenle, "Adres ekle", "adres alınamadı · Yeniden dene".
- [ ] **Step 4:** Başlıkta "GİB denemesi" yerine "Firmalar"; deneme kodunu sil. `npx tsc --noEmit` temiz, `grep -rn GIB_DENEME src` boş.
- [ ] **Step 5:** Commit: `feat(firms): firma listesi ve firma ekranı`

### Görev 6: Uçtan uca doğrulama

- [ ] Emülatörde sahte GİB (221 firma, 1533 fatura): aktarım biter, arama ve süzme çalışır.
- [ ] Ortasında kapat-aç, "Devam et": kaldığı yerden sürer, 221 firma.
- [ ] Telefon düzelt, "Yenile": telefon aynı. Firma ekranından fatura ve Ek-1 bilgiler dolu açılır.
- [ ] `npx jest`, `npx tsc --noEmit` temiz; sahte GİB silindi.
- [ ] Gerçek hesapta, hesap sahibinin girişiyle: firma sayısı sayımla tutar, birkaç firmanın adresi GİB ile karşılaştırılır.
