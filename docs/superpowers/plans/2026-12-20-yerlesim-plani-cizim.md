# Yerleşim Planı — 1. Aşama: Çizim Ekranı

**Goal:** Müşterinin telefonunda deneyebileceği, noktalarla kroki çizilip ekipman konan ekran.
PDF, fotoğraf, bölümler ve Drive yedeği bu aşamada yok.

**Architecture:** Çizim kuralları saf TypeScript işlevleridir (`planDrawing.ts`, `planSnap.ts`) ve
birim testiyle sınanır. Ekran yalnızca dokunuşu dünya koordinatına çevirip bu işlevleri çağırır ve
sonucu `react-native-svg` ile çizer. Plan her değişiklikte SQLite'a JSON olarak yazılır.

**Tech Stack:** Expo SDK 56, react-native-svg, PanResponder, expo-sqlite, jest.

**Spec:** [2026-12-20-yerlesim-plani-design.md](../specs/2026-12-20-yerlesim-plani-design.md)

## Global Constraints

- Yeni bağımlılık yalnızca `react-native-svg`. `prebuild --clean` çalıştırılmaz (imza anahtarı silinir).
- Harfler: sinek E, böcek B, canlı C, kemirgen K, güve G. Silinince numara kaymaz.
- Geri al son işlemi geri alır; ekranda en az 60 adım tutulur.

## Dosyalar

| Dosya | Görev |
|---|---|
| `src/modules/plan/plan.types.ts` | Plan, bölüm, çizim türleri; ekipman listesi |
| `src/modules/plan/planSnap.ts` | Dokunulan yeri köşe, duvar, hiza veya ızgaraya yapıştırma |
| `src/modules/plan/planDrawing.ts` | Nokta ekleme, tamamlama, taşıma, silme, kapı, yazı, ekipman |
| `src/modules/plan/planDb.ts` | `placement_plans` tablosu |
| `src/screens/plan/PlanCanvas.tsx` | SVG çizimi ve dokunma hareketleri |
| `src/screens/plan/PlanEditorScreen.tsx` | Araçlar, geri al, tamamla, anında kayıt |
| `src/screens/plan/PlanListScreen.tsx` | Arama, yeni plan, silme |
| `AppNavigator.tsx`, `InvoiceListScreen.tsx`, `InvoiceListHeader.tsx` | "Yerleşim planları" girişi |

## Veri kararı

Nokta ya serbesttir (`x, y`) ya da bir duvara bağlıdır (`wallId, t`). Böylece duvarın ucu taşınınca
ona bağlı küçük oda da gelir ve duvar kırılmaz. Kapılar da duvara `t` ile bağlıdır. Silinen duvara
bağlı noktalar oldukları yerde serbest noktaya döner, kapıları silinir.

## Görevler

- [x] **1. Çizim kuralları (önce test).** Testler: noktaların sırayla bağlanması; boştan başlayan
  şeklin kapanması; 3 noktadan azsa tamamlanamaması; duvardan başlayan odanın ortak duvarı yeniden
  çizmemesi; boşta biten duvarın açık kalması; ilk noktaya dokununca kapanma; yataya yakın çizginin
  düzleşmesi, çaprazın kalması; köşe taşınınca bağlı odanın gelmesi; duvar silinince bağlı
  noktaların yerinde kalması; numaranın kaymaması ve boş numaranın dolması.
- [x] **2. Kayıt.** `initPlanTables, listPlans, getPlan, savePlan, deletePlan`.
- [x] **3. Ekranlar ve giriş düğmesi.** `npx tsc --noEmit` ve `npx jest` temiz.
- [x] **4. Emülatör.** Örnek PDF'in sol yarısı çizilir; taşıma, silme, geri alma, yakınlaştırma ve
  uygulamayı kapatıp açınca çizimin kalması denenir.

## Review Focus

- İki parmakla yakınlaştırırken yanlışlıkla nokta konmamalı.
- Aynı yere iki kez dokunmak sıfır uzunlukta duvar oluşturmamalı.
- Yarım kalan şekille çıkılıp dönülünce çizime devam edilebilmeli, geri al çalışmalı.
- Birbirine bağlı odalardan ilki taşınınca veya silinince sonsuz döngü ya da kayıp nokta olmamalı.
- Hızlı art arda dokunuşlarda son kayıt eski çizimle ezilmemeli.
