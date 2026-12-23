# İlaçlama Odaklı Uygulama — Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** İlaçlama ana sayfası, dört sekme, GİB'siz açılış, firmaya göre belgeler, gömülü firma bilgisi olmadan kurulum.
**Architecture:** Saf kurallar `src/modules/*` içinde testli; `src/session/GibSession.tsx` GİB oturumunu tutar; `AppNavigator` = Stack(Main sekmeleri + ayrıntı ekranları).
**Tech Stack:** Expo 56, React Navigation 7 + bottom-tabs, expo-sqlite, jest-expo.
**Spec:** docs/superpowers/specs/2026-12-23-ilaclama-odakli-design.md

## Global Constraints
- `com.gibportal`, `gib_app.db`, `gib_*` SecureStore anahtarları ve `gib_active_token_*` değişmez.
- Yeni yerel modül yok. `toLocaleLowerCase` yok (`trText` kullanılır).
- Kullanıcıya görünen ad: "İlaçlama Defteri".

## Review Focus
- Güncellenen müşteri: profil hiç kaydedilmemiş, formları var → Samsun bilgileri kalır (Task 1).
- Kurulumu atlayan yeni firma form yazar, uygulamayı yeniden açar → Samsun bilgileri gelmez (Task 1).
- Aynı adlı iki farklı VKN → belgeler karışmaz (Task 2).
- Fatura yazılırken oturum düşer → yazılanlar kaybolmaz (Task 3).
- Çıkış sürerken yeniden giriş → yeni oturum silinmez (Task 3).

## Tasks
- [ ] **1. Firma bilgisi ve antet.** `src/modules/treatment/defaultProfile.ts`: `EMPTY_PROFILE`, `LEGACY_PROFILE`, `isLegacyFirm(firm)`.
      `src/modules/treatment/setup.ts`: `prepareSetup(): Promise<{needsSetup: boolean}>`, `skipSetup()`. `formHtml`/`offerHtml`: gömülü resim yalnız `isLegacyFirm`.
      Test: `__tests__/setup.test.ts`, `formHtml.test.ts`, `offer.test.ts`.
- [ ] **2. Ana sayfa ve firma kuralları.** `src/modules/home/homeSummary.ts`: `isUnsigned`, `isUninvoiced(form, today)`, `homeSummary(forms, today)`.
      `src/modules/firms/firmDocuments.ts`: `documentsOf(firm, names, {forms, plans, offers})`. Test: yanlarında.
- [ ] **3. GİB oturumu.** `src/session/sessionStore.ts` (saf durum makinesi: `checking|in|out|expired|leaving`, `requireGib`), `GibSession.tsx` (context, giriş penceresi, `GibExpiredBar`). `App.tsx` buna geçer. Test: `sessionStore.test.ts`.
- [ ] **4. Sekmeler ve ekranlar.** `HomeScreen`, `DocumentsScreen`, `MainTabs`; liste ekranlarından geri düğmesi çıkar; `FirmScreen` belge bölümleri; kurulum ekranı.
- [ ] **5. Ad ve yazılar.** `app.json`, giriş ekranı, `docs/site`, kullanım notu, `android/` strings.
- [ ] **6. Doğrulama.** `npx tsc --noEmit`, `npx jest`, emülatörde GİB test ortamı.
