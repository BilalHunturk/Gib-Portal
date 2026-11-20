# İlaçlama Formu (Ek-1) + Fatura Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a one-person pest-control firm fill the legal Ek-1 "Biyosidal Ürün Uygulama İşlem Formu" on the phone, have the customer sign on screen, share it as PDF, cut the matching e-Arşiv invoice from it, and find/reshare old forms.

**Architecture:** A new `src/modules/treatment/` module next to the existing invoice code: pure domain functions (numbering, validation, HTML rendering, search, invoice prefill) with Jest tests, SQLite repositories on the existing `gib_app.db`, and four new screens wired into the existing native-stack navigator. Customers are the existing `buyers` table; invoices reuse `InvoiceDraftScreen` via a prefill param. Everything works offline; Google Drive sync is **not** in this plan (separate plan, see "Out of scope").

**Tech Stack:** Expo SDK 56, React Native 0.85, TypeScript, expo-sqlite, expo-print, expo-sharing, Jest (jest-expo). New: `react-native-webview` + `react-native-signature-canvas` (signature pad), `expo-image-picker` (stamp photo), `expo-crypto` (UUIDs).

**Spec:** `docs/superpowers/specs/2026-11-20-ilaclama-formu-design.md`

## Global Constraints

- AGENTS.md: read the exact Expo v56 docs (https://docs.expo.dev/versions/v56.0.0/) before using any Expo API. Install native deps with `npx expo install <pkg>`.
- Android first; target device Samsung Galaxy A57. Release APK: `cd android && ./gradlew assembleRelease`, copy to `dist/GIB-Fatura-<version>-test.apk`. Bump `app.json` and `android/app/build.gradle` together.
- Never create, approve or delete real invoices while testing: the app talks to the **live** GİB portal (`.env.local` = prod). Invoice-related behaviour is tested with Jest and mocked `GibService`; on device only up to "Taslak Oluştur" screen, not pressed.
- UI copy is Turkish; reuse `src/ui` (Field, Button, SegmentedControl, Badge, theme tokens).
- Ek-1 field labels are printed **verbatim** as on the firm's paper form (spec §6), including: "Biyosidal Ürün Uygulama İşlem Formu", "EK-1", the UZEM note: `NOT: ZEHİRLENME DURUMLARINDA GEREKTİĞİNDE ULUSAL ZEHİR DANIŞMA MERKEZİNİN (UZEM) 114 VE ACİL SAĞLIK HİZMETLERİNİN 112 NOLU TELEFONUNU ARAYINIZ.`
- Application methods (exact labels): `PULVİNAZATÖR`, `ULV`, `JELL`, `DİĞER` (spelled as on the paper form).
- A signed form is immutable. Corrections = cancel (status `cancelled`, `replacedById`) + new form. Signed forms are never deleted.
- Form number format `YYYY-NNNN` (e.g. `2026-0042`), assigned at signing, sequential per year, never reused (cancelled numbers stay taken).
- Required fields: everything on Ek-1 except phone/fax/web; `daireSayisi` required only when `yerTuru === "mesken"`. At least one biocide and one application method.
- Invoice defaults (until the firm answers the tevkifat question): one line `İlaçlama hizmeti`, miktar `1`, birim `C62`, KDV `20`, no tevkifat; unit price = last price used for an ilaçlama invoice (global, not per customer).
- Treatment site address = the customer's saved buyer address (one address per customer). One invoice per form.

## Review Focus

1. Customer/firm names with `&`, `<`, `"`, Turkish letters (İ, ş, ğ) → printed correctly in the PDF, never breaking the HTML. (Task 3 test `escapes HTML and keeps Turkish letters`.)
2. User taps "İmzala" without drawing anything → signing is refused with a message; nothing gets a number. (Task 2 test `requires a customer signature`.)
3. Year rollover and cancelled forms → first form of 2027 is `2027-0001`; a cancelled `2026-0007` is not handed out again. (Task 1 tests.)
4. App closed or crashed after signing but before the invoice → the signed form is already persisted and locked, shows in the archive without invoice, and "Fatura kes" can be resumed from the archive. (Task 6 test `signForm persists before returning` + Task 8 archive action.)
5. Reshare when the stored PDF file is missing (cleared storage, restored phone) → PDF is regenerated from the stored form data. (Task 8 test `regenerates a missing PDF`.)

---

## File Structure

```
src/modules/treatment/
  treatment.types.ts          # FirmProfile, Biocide, TreatmentForm, FormStatus, YerTuru, UygulamaSekli
  formNumber.ts               # nextFormNumber
  formRules.ts                # validateForDraft, validateForSigning, assertEditable, lockForm
  formHtml.ts                 # buildTreatmentFormHtml (pure)
  formPdf.ts                  # renderTreatmentFormPdf, ensureFormPdf (expo-print + file system)
  formSearch.ts               # matchesFormQuery, sortForms
  invoicePrefill.ts           # buildInvoicePrefill
  treatmentDb.ts              # initTreatmentTables + repositories (profile, biocides, forms, settings)
  SignaturePad.tsx            # wrapper around react-native-signature-canvas
  __tests__/*.test.ts
src/screens/treatment/
  FirmProfileScreen.tsx       # profile + stamp + team-lead signature + biocide catalog + quick lists
  TreatmentFormScreen.tsx     # new/edit draft form
  TreatmentSignScreen.tsx     # customer signature → lock → PDF → share / "Fatura kes"
  TreatmentArchiveScreen.tsx  # list, search, reshare, cancel+replace, resume invoice
Modify:
  src/navigation/AppNavigator.tsx            # 4 routes + InvoiceDraft params
  src/screens/InvoiceListScreen.tsx          # header entry "İlaçlama formları"
  src/screens/InvoiceDraftScreen.tsx         # accept prefill + onDraftCreated
  src/screens/invoice-draft/hooks/useInvoiceDraftForm.ts  # applyPrefill
```

---

### Task 1: Types, form numbering, SQLite tables and repositories

**Files:**
- Create: `src/modules/treatment/treatment.types.ts`, `formNumber.ts`, `treatmentDb.ts`
- Test: `src/modules/treatment/__tests__/formNumber.test.ts`, `treatmentDb.test.ts`

**Interfaces:**
- Produces:
  - `type UygulamaSekli = "pulvinizator" | "ulv" | "jel" | "diger"`; `type YerTuru = "mesken" | "isyeri" | "diger"`; `type FormStatus = "draft" | "signed" | "cancelled"`
  - `type FirmProfile = { firmaAdi; adres; mesulMudur; uygulayicilar: string; telefon; faks?; web?; izinTarihi; izinSayisi; ekipSorumlusu; stampPng?: string /*data URL*/; ekipSorumlusuImzaPng?: string /*data URL*/ }` (all strings)
  - `type Biocide = { id; ticariAd; ruhsatTarihi; ruhsatSayisi; aktifMadde; antidot; ambalajMiktari: string }`
  - `type FormBiocide = Omit<Biocide, "id"> & { biocideId: string }` (snapshot copied into the form so catalog edits never change signed forms)
  - `type TreatmentForm = { id; status: FormStatus; formNo?: string; createdAt; updatedAt; buyerVknTckn; musteriAdi; uygulamaAdresi; uygulayicilar; biocides: FormBiocide[]; uygulamaSekilleri: UygulamaSekli[]; digerSekilAciklama?: string; hedefZararli; tarih /*YYYY-MM-DD*/; baslangicSaati /*HH:mm*/; bitisSaati; yerTuru: YerTuru; daireSayisi?: string; alanM2; oneriler; yetkiliAdi?; musteriImzaPng?; signedAt?; firmSnapshot?: FirmProfile; invoiceEttn?; invoiceBelgeNo?; pdfPath?; replacedById?; replacesId? }`
  - `nextFormNumber(year: number, existing: string[]): string`
  - `initTreatmentTables(): Promise<void>`; `getFirmProfile(): Promise<FirmProfile | null>`; `saveFirmProfile(p: FirmProfile)`; `listBiocides(): Promise<Biocide[]>`; `saveBiocide(b: Biocide)`; `deleteBiocide(id)`; `getForm(id): Promise<TreatmentForm | null>`; `saveForm(f: TreatmentForm)`; `listForms(): Promise<TreatmentForm[]>`; `allFormNumbers(): Promise<string[]>`; `getSetting<T>(key: string, fallback: T): Promise<T>`; `setSetting(key, value)`
  - Settings keys: `"hedefZararlilar"` (string[]), `"oneriMetinleri"` (string[]), `"sonIlaclamaFiyati"` (string).

- [ ] **Step 1: Install deps** — `npx expo install expo-crypto` (UUIDs via `Crypto.randomUUID()` used in later tasks).
- [ ] **Step 2: Write failing tests** `formNumber.test.ts`:
  - `nextFormNumber(2026, [])` → `"2026-0001"`
  - `nextFormNumber(2026, ["2026-0001","2026-0007","2025-0099"])` → `"2026-0008"` (gaps from cancelled forms are not filled)
  - `nextFormNumber(2027, ["2026-0120"])` → `"2027-0001"`
  - ignores malformed entries: `nextFormNumber(2026, ["abc", "", "2026-12"])` → `"2026-0001"`
- [ ] **Step 3: Run** `npx jest src/modules/treatment/__tests__/formNumber.test.ts` → FAIL (module not found).
- [ ] **Step 4: Implement** `nextFormNumber` (regex `^(\d{4})-(\d{4,})$`, max of same year + 1, pad 4).
- [ ] **Step 5: Write `treatmentDb.test.ts`** — mock `../../../storage/database` `getDatabase()` with an in-memory fake exposing `runAsync/getAllAsync/getFirstAsync` that records SQL, and assert: `saveForm` then `getForm` round-trips the whole `TreatmentForm` (JSON column), `listForms` returns newest `updatedAt` first, `getSetting("x", ["a"])` returns fallback when missing. (Fake: a `Map` keyed by table+id is enough; the repository must therefore use simple `INSERT OR REPLACE ... (id, json, updatedAt, status, formNo, buyerVknTckn)` and `SELECT json FROM ...` statements.)
- [ ] **Step 6: Implement `treatmentDb.ts`** following `buyerRepository.ts` style. Tables: `firm_profile(id TEXT PK='main', json)`, `biocides(id PK, json, updatedAt)`, `treatment_forms(id PK, json, status, formNo, buyerVknTckn, updatedAt)`, `app_settings(key PK, json)`. `initTreatmentTables` calls `initDatabase()` first.
- [ ] **Step 7: Run** `npx jest src/modules/treatment` → PASS; `npx tsc --noEmit` → no errors.
- [ ] **Step 8: Commit** `feat(treatment): types, form numbering and SQLite storage`.

### Task 2: Form rules (validation, locking)

**Files:**
- Create: `src/modules/treatment/formRules.ts`
- Test: `src/modules/treatment/__tests__/formRules.test.ts`

**Interfaces:**
- Consumes: types from Task 1, `nextFormNumber`.
- Produces:
  - `type FormErrors = Partial<Record<"musteri"|"uygulamaAdresi"|"uygulayicilar"|"biocides"|"uygulamaSekilleri"|"digerSekilAciklama"|"hedefZararli"|"tarih"|"baslangicSaati"|"bitisSaati"|"daireSayisi"|"alanM2"|"oneriler"|"yetkiliAdi"|"musteriImza"|"firmProfile", string>>`
  - `validateForSigning(form: TreatmentForm, profile: FirmProfile | null): FormErrors` (empty object = OK)
  - `assertEditable(form: TreatmentForm): void` — throws `Error("İmzalı form değiştirilemez")` unless `status === "draft"`
  - `lockForm(form, { profile, existingNumbers, yetkiliAdi, musteriImzaPng, now }: {...; now: Date}): TreatmentForm` — returns a new object with `status "signed"`, `formNo`, `signedAt` ISO, `firmSnapshot = profile`, `yetkiliAdi`, `musteriImzaPng`; throws if `validateForSigning` is not empty.
  - `cancelAndReplace(old: TreatmentForm, newId: string, now: Date): { cancelled: TreatmentForm; replacement: TreatmentForm }` — replacement is a `draft` copy of old (no formNo/signature/invoice/pdf), `replacesId = old.id`; cancelled has `status "cancelled"`, `replacedById = newId`.

- [ ] **Step 1: Write failing tests** (one valid fixture `validForm()` + `profile()` helpers):
  - `accepts a complete form` → `{}`
  - `requires daire sayısı only for mesken` → `yerTuru:"mesken", daireSayisi:""` gives `daireSayisi` error; `yerTuru:"isyeri"` with empty gives none
  - `requires at least one biocide and one method`
  - `requires an explanation when DİĞER is ticked` (`uygulamaSekilleri:["diger"]`, empty `digerSekilAciklama` → error)
  - `requires bitiş after başlangıç` (`"14:00"` → `"13:30"` error on `bitisSaati`)
  - `requires a customer signature` (`musteriImzaPng` empty/undefined → `musteriImza` error; also `yetkiliAdi` error when blank)
  - `requires a firm profile with izin tarih/sayı and mesul müdür` (null profile → `firmProfile` error)
  - `lockForm assigns the next number and snapshots the profile`; `lockForm throws when invalid`
  - `assertEditable throws for signed and cancelled forms`
  - `cancelAndReplace keeps the old form and links both ways`
- [ ] **Step 2: Run** `npx jest src/modules/treatment/__tests__/formRules.test.ts` → FAIL.
- [ ] **Step 3: Implement** `formRules.ts` (error messages in Turkish, e.g. `"Zorunlu alan"`, `"Bitiş saati başlangıçtan sonra olmalı"`, `"Müşteri imzası gerekli"`).
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(treatment): Ek-1 validation, locking and replacement rules`.

### Task 3: PDF rendering

**Files:**
- Create: `src/modules/treatment/formHtml.ts`, `formPdf.ts`
- Test: `src/modules/treatment/__tests__/formHtml.test.ts`

**Interfaces:**
- Consumes: `TreatmentForm`, `FirmProfile`.
- Produces:
  - `buildTreatmentFormHtml(form: TreatmentForm, profile: FirmProfile): string` — A4 HTML laid out like the paper form: firm name header, stamp image top-right, "EK-1", green title bar "BİYOSİDAL ÜRÜN UYGULAMA İŞLEM FORMU", three green section headings (`İLAÇLAMAYI YAPANA AİT BİLGİLER`, `KULLANILAN İLACA AİT BİLGİLER`, `UYGULAMA YAPILAN YER HAKKINDA BİLGİLER`), label `:` value rows, method checkboxes (☑/☐), one block per biocide, two signature boxes (left `Biyosidal Ekip Sorumlusu` + name + team-lead signature + stamp; right `Biyosidal Yapılan Yerin Sorumlusu / Yetkilisi - İmza` + yetkiliAdi + customer signature), form no + date in a small top line, UZEM footer (verbatim). Uses `form.firmSnapshot ?? profile` for firm data so signed forms never change.
  - `renderTreatmentFormPdf(form, profile): Promise<string>` — `Print.printToFileAsync({ html, width: 595, height: 842 })`, then move to `FileSystem.documentDirectory + "treatment/" + fileName` where fileName = `Ilaclama-<formNo or 'taslak'>-<musteri slug>.pdf` (reuse `src/utils/fileName.ts` helpers if suitable); returns the path.
  - `ensureFormPdf(form, profile): Promise<string>` — returns `form.pdfPath` if the file exists, otherwise renders again and returns the new path (caller saves it).

- [ ] **Step 1: Write failing tests** `formHtml.test.ts`:
  - `prints every Ek-1 label and value` — for a full fixture, the HTML contains each label from spec §6 and each fixture value (firm name, mesul müdür, izin `03.03.2023-123`, biocide ticari ad/ruhsat/aktif madde/antidot/ambalaj, address, hedef zararlı, tarih + saatler, alan, öneriler, yetkili adı, form no)
  - `ticks only the chosen methods` — `["ulv","jel"]` → ULV and JELL checked, PULVİNAZATÖR and DİĞER unchecked
  - `shows daire sayısı only for mesken`
  - `escapes HTML and keeps Turkish letters` — `musteriAdi: 'ŞAHİN & OĞUL <GIDA> "A.Ş."'` appears escaped (`&amp;`, `&lt;`, `&quot;`) and `ŞAHİN` / `OĞUL` intact; `<GIDA>` never appears raw
  - `embeds both signatures and the stamp as data URLs` (`src="data:image/png;base64,...` ×3 when all present; no broken `<img>` when stamp missing)
  - `uses the firm snapshot of a signed form` — profile changed after signing doesn't change output
  - `contains the UZEM note verbatim`
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `formHtml.ts` (inline CSS only; system sans font; green `#2e9e48` like the paper form). **Step 4: Run** → PASS.
- [ ] **Step 5: Implement** `formPdf.ts` (no unit test beyond Task 8's `ensureFormPdf` test).
- [ ] **Step 6: Commit** `feat(treatment): Ek-1 PDF rendering`.

### Task 4: Firm profile, stamp, team-lead signature, biocide catalog, quick lists

**Files:**
- Create: `src/modules/treatment/SignaturePad.tsx`, `src/screens/treatment/FirmProfileScreen.tsx`
- Modify: `src/navigation/AppNavigator.tsx` (route `FirmProfile`)

**Interfaces:**
- Consumes: repositories from Task 1.
- Produces:
  - `<SignaturePad onSave={(dataUrl: string) => void} onClear?={() => void} height?: number />` — wraps `react-native-signature-canvas`; white background, black pen, "Temizle" / "Tamam" buttons; calls `onSave` only with a non-empty drawing (uses the library's `onEmpty` to show `"Lütfen imza atın"`).
  - Route `FirmProfile: undefined`.

- [ ] **Step 1: Install** `npx expo install react-native-webview react-native-signature-canvas expo-image-picker` (check v56 docs for image-picker permissions/config plugin; add plugin to `app.json` if docs require).
- [ ] **Step 2: Build `SignaturePad.tsx`.**
- [ ] **Step 3: Build `FirmProfileScreen`** with sections: Firma bilgileri (all `FirmProfile` text fields; izin tarihi as `GG.AA.YYYY` text), Kaşe (pick photo from camera/gallery with `allowsEditing: true`, store as base64 data URL, preview), Ekip sorumlusu imzası (SignaturePad, preview, "Yeniden imzala"), İlaç kataloğu (list + add/edit/delete `Biocide` in a modal), Hedef zararlılar and Öneri metinleri (editable chip lists saved to settings; defaults if empty: zararlılar `["Hamamböceği","Fare / sıçan","Karınca","Pire","Sinek","Kene"]`). "Kaydet" persists via `saveFirmProfile`.
- [ ] **Step 4: Verify on emulator** — rebuild APK (native deps changed), open the screen, fill profile, pick a gallery image, sign, add one biocide, kill & reopen app → all data still there.
- [ ] **Step 5: Commit** `feat(treatment): firm profile, stamp, signature and biocide catalog`.

### Task 5: Treatment form screen (draft)

**Files:**
- Create: `src/screens/treatment/TreatmentFormScreen.tsx`
- Modify: `src/navigation/AppNavigator.tsx` (route `TreatmentForm: { formId?: string }`)

**Interfaces:**
- Consumes: `saveForm`, `getForm`, `listBiocides`, `getSetting`, `assertEditable`, `searchBuyers`/`getRecentBuyers` (existing `buyerRepository`), `gib.lookupTaxpayer` (existing), `Crypto.randomUUID()`.
- Produces: route `TreatmentForm`; navigates to `TreatmentSign` with `{ formId }`.

- [ ] **Step 1: Build the screen** — sections in Ek-1 order:
  - Müşteri: recent-buyer chips + VKN/TCKN field (same lookup behaviour as `BuyerCard`: saved buyer first, then GİB). Selecting fills `buyerVknTckn`, `musteriAdi` (unvan or ad soyad) and `uygulamaAdresi` (`adres, mahalleSemtIlce, sehir` joined with ", "). If the buyer has no address, show an address field and save it back to the buyer (`upsertBuyerFromInvoiceInput` or a new `updateBuyerAddress`).
  - İlaç: pick one or more from catalog (snapshot into `FormBiocide`), `ambalajMiktari` editable per row; method checkboxes with exact labels; `DİĞER` reveals a text field.
  - Yer: hedef zararlı (chips from settings + free text), tarih (default today), başlangıç (default now when the form is created), bitiş (empty; "Şimdi" button), yer türü segmented `Mesken / İşyeri / Diğer` (default `İşyeri`), daire sayısı (only mesken), alan m².
  - Öneriler: chips from settings append text to a multiline field.
  - Uygulayıcı(lar): prefilled from profile, editable.
  - Auto-save draft on every change (debounced ~500 ms) so nothing is lost; "İmzaya geç" runs `validateForSigning` without the signature fields and shows inline errors; if no firm profile, routes to `FirmProfile` first.
- [ ] **Step 2: Verify on emulator** — create a form for an existing buyer, leave the app, reopen from archive (Task 8) or by re-navigating: draft content intact. (Archive not ready yet → verify via a temporary log of `listForms()` and remove it.)
- [ ] **Step 3: Commit** `feat(treatment): treatment form screen with auto-saved drafts`.

### Task 6: Signing, PDF, share

**Files:**
- Create: `src/screens/treatment/TreatmentSignScreen.tsx`, `src/modules/treatment/signForm.ts`
- Test: `src/modules/treatment/__tests__/signForm.test.ts`
- Modify: `AppNavigator.tsx` (route `TreatmentSign: { formId: string }`)

**Interfaces:**
- Consumes: `lockForm`, `allFormNumbers`, `saveForm`, `getFirmProfile`, `renderTreatmentFormPdf`, `sharePdfFile` (existing `src/utils/pdfActions.ts`; add optional `dialogTitle` param).
- Produces:
  - `signForm(formId: string, input: { yetkiliAdi: string; musteriImzaPng: string }, deps = { getForm, getFirmProfile, allFormNumbers, saveForm, renderPdf: renderTreatmentFormPdf, now: () => new Date() }): Promise<TreatmentForm>` — order: load → `lockForm` → **`saveForm(locked)`** → render PDF → `saveForm({ ...locked, pdfPath })` → return. If PDF rendering fails the locked form is still saved (pdf is regenerated later by `ensureFormPdf`).

- [ ] **Step 1: Write failing tests** with injected fakes:
  - `signForm persists before returning` — `saveForm` is called with a `signed` form **before** `renderPdf` is called (record call order)
  - `keeps the signed form when PDF rendering fails` — `renderPdf` rejects → promise rejects, but `saveForm` was called once with `status "signed"` and the number
  - `refuses a form that is already signed` (throws, no save)
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `signForm.ts`. **Step 4: Run** → PASS.
- [ ] **Step 5: Build `TreatmentSignScreen`** — read-only summary of the form, `yetkiliAdi` field, `SignaturePad`, "İmzala ve kaydet" → `signForm`. Success view: form no, buttons **"Formu paylaş"** (`sharePdfFile(pdfPath, "Formu paylaş")`), **"Fatura kes"** (navigate `InvoiceDraft` with prefill — Task 7), **"Bitti"** (go to archive). Note: `expo-sharing` shares one file per call; form and invoice PDFs are shared with two buttons (invoice share stays on the existing invoice success card).
- [ ] **Step 6: Verify on emulator** — sign a test form, open the PDF (`openPdfFile`), compare against the paper form photo: every field present, both signatures and stamp visible, Turkish letters correct.
- [ ] **Step 7: Commit** `feat(treatment): on-screen signing, locking and PDF sharing`.

### Task 7: Invoice from a form

**Files:**
- Create: `src/modules/treatment/invoicePrefill.ts`
- Test: `src/modules/treatment/__tests__/invoicePrefill.test.ts`
- Modify: `src/screens/invoice-draft/hooks/useInvoiceDraftForm.ts`, `src/screens/InvoiceDraftScreen.tsx`, `AppNavigator.tsx` (`InvoiceDraft: { prefill?: InvoicePrefill; formId?: string } | undefined`)

**Interfaces:**
- Consumes: `TreatmentForm`, `SavedBuyer`, `getSetting("sonIlaclamaFiyati")`, `saveForm`, `getForm`.
- Produces:
  - `type InvoicePrefill = { buyer: SavedBuyer; line: { malHizmet: string; miktar: string; birimFiyat: string; kdvOrani: string; birim: string }; note: string }`
  - `buildInvoicePrefill(form: TreatmentForm, buyer: SavedBuyer, lastPrice: string): InvoicePrefill` — line `İlaçlama hizmeti`, miktar `"1"`, birim `"C62"`, kdv `"20"`, birimFiyat = lastPrice; note `İlaçlama formu no: <formNo>`.
  - `useInvoiceDraftForm().applyPrefill(p: InvoicePrefill): void` — sets buyer type from `buyer.type`, all buyer fields (same mapping as `BuyerCard.applyBuyerToForm`), replaces lines with one line from `p.line`, sets note.
  - `InvoiceDraftScreen` props add `prefill?: InvoicePrefill`, `onDraftCreated?: (doc: GibDocument) => void`; applies prefill once on mount; calls `onDraftCreated` when `createdDocument` first becomes non-null.

- [ ] **Step 1: Write failing tests** `invoicePrefill.test.ts`: defaults exactly as above; note contains the form no; person buyers keep ad/soyad, corporate keep unvan.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Wire it** — "Fatura kes" loads buyer by `form.buyerVknTckn` (`searchBuyers` exact match), builds prefill, navigates. In `AppNavigator`, `onDraftCreated` saves `invoiceEttn`/`invoiceBelgeNo` on the form (`getForm` → `saveForm`; signed forms may only change these invoice fields — add `linkInvoice(form, doc): TreatmentForm` to `formRules.ts` with a test `linkInvoice only touches invoice fields`) and stores the line's price in `sonIlaclamaFiyati`.
- [ ] **Step 6: Verify on emulator** — from a signed test form, "Fatura kes" opens the invoice screen with buyer, line and note filled. **Do not press "Taslak Oluştur"** (live portal).
- [ ] **Step 7: Run full suite** `npx jest` and `npx tsc --noEmit` → all pass. **Commit** `feat(treatment): cut the invoice from a signed form`.

### Task 8: Archive, search, reshare, cancel & replace, entry point

**Files:**
- Create: `src/modules/treatment/formSearch.ts`, `src/screens/treatment/TreatmentArchiveScreen.tsx`
- Test: `src/modules/treatment/__tests__/formSearch.test.ts`, `formPdf.test.ts`
- Modify: `src/screens/InvoiceListScreen.tsx` (header button "İlaçlama formları"), `AppNavigator.tsx` (route `TreatmentArchive`)

**Interfaces:**
- Consumes: `listForms`, `ensureFormPdf`, `cancelAndReplace`, `saveForm`, `sharePdfFile`, `openPdfFile`.
- Produces: `matchesFormQuery(form: TreatmentForm, query: string): boolean` (Turkish-locale, case-insensitive over `musteriAdi`, `buyerVknTckn`, `formNo`, `uygulamaAdresi`, and the date `GG.AA.YYYY`); `sortForms(forms): TreatmentForm[]` (drafts first, then by `signedAt`/`updatedAt` desc).

- [ ] **Step 1: Write failing tests**:
  - `formSearch.test.ts`: finds by partial customer name with Turkish case (`"şahin"` matches `"ŞAHİN GIDA"`), by VKN, by form no `0042`, by date `20.11.2026`; `sortForms` puts drafts first.
  - `formPdf.test.ts` (`jest.mock("expo-print")`, `jest.mock("expo-file-system/legacy")`): `regenerates a missing PDF` — `getInfoAsync` → `{exists:false}` ⇒ `printToFileAsync` called and new path returned; existing file ⇒ no render.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `formSearch.ts` (+ adjust `formPdf.ts` if needed). **Step 4: Run** → PASS.
- [ ] **Step 5: Build `TreatmentArchiveScreen`** — search field (plain `TextInput` like the invoice search), "+ Yeni ilaçlama formu" button, rows: form no or "Taslak", customer, date, badges (`İmzalandı` / `Taslak` / `İptal edildi`, `Faturalı` when `invoiceEttn`). Row actions: draft → continue editing; signed → "PDF", "Paylaş" (via `ensureFormPdf`, save new path if changed), "Fatura kes" when no invoice yet, "Düzelt" → confirm dialog → `cancelAndReplace` → save both → open the replacement draft. Header link "Firma ayarları" → `FirmProfile`.
- [ ] **Step 6: Add entry point** — `InvoiceListHeader` gets an "İlaçlama formları" action next to "Çıkış".
- [ ] **Step 7: Verify on emulator** — full loop on test data: create, sign, reshare from archive, search by name/date, Düzelt creates a linked draft and the old one shows "İptal edildi"; delete the stored PDF via `adb shell run-as` (or app data clear is NOT allowed — it wipes login; use run-as rm) → "Paylaş" regenerates.
- [ ] **Step 8: Commit** `feat(treatment): archive with search, reshare and correction`.

### Task 9: Release 1.1.0 test APK

- [ ] **Step 1:** `npx jest` (all pass), `npx tsc --noEmit` (no errors).
- [ ] **Step 2:** Bump to `1.1.0` / versionCode `5` in `app.json` and `android/app/build.gradle`.
- [ ] **Step 3:** `cd android && ./gradlew assembleRelease` → copy to `dist/GIB-Fatura-1.1.0-test.apk`; install on emulator over 1.0.3 (`adb install -r`) → saved buyers and login survive; open "İlaçlama formları".
- [ ] **Step 4: Commit** `chore: bump version to 1.1.0 (versionCode 5)`.

## Out of scope (separate plans)

- **Google Drive automatic upload** (`drive.file`, folder `İlaçlama Formları/<YYYY>/<MM-Ay>/`, PDF + JSON per signed form, offline queue, restore on a new phone). Needs a Google Cloud OAuth client created by the owner first; planned after this plan ships and the firm has used the form for real.
- KDV tevkifat defaults (waiting for the firm's answer).
- App rename / package id change before any store release.
