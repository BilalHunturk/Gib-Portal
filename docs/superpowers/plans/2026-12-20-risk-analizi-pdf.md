# Risk Analizi ve Birleşik PDF — Uygulama Planı (Aşama 2)

**Amaç:** Krokideki yazı ve ekipmanlardan beslenen risk tablosu; risk analizi ile krokiyi tek PDF'te toplayan, belge numaralı ve arşivli çıktı.

**Mimari:** Kurallar `src/modules/plan/` altında saf işlevlerdir ve jest ile sınanır. Ekran `PlanEditorScreen` içinde üç sekmedir: Kroki, Risk, PDF. Risk verisi planın JSON kaydında durur.

**Tasarım:** `docs/superpowers/specs/2026-12-20-yerlesim-plani-design.md` bölüm 6, 7 ve 12.

## Sınırlar
- Puan asla önerilmez. Hazır seçenekler tarafsız yazılır ("Kapı altı"), kusur iddia etmez.
- Yeni paket yok. Drive yedeği, fotoğraf ve çoklu bölüm ekranı bu aşamada yok.
- Metin PDF'e kaçışlanarak yazılır.

## Gözden kaçabilecekler (testi yazılır)
1. Geri al sonrası aynı kimlik yeni yazıya verilirse eski puan ona geçmemeli.
2. Ekipman duvarın dibindeyken yan odaya yazılmamalı.
3. İmzadan sonra içerik değişirse işletme imzası basılmamalı.
4. PDF üretimi yarıda kalırsa belge no harcanmamalı; silinen planın numarası yeniden kullanılmamalı.
5. Hazırlayan adı değiştirilirse ekip sorumlusunun imzası başkasının adına basılmamalı.

## Görevler
- [x] `planRooms.ts`: `equipmentLabels(drawing, hidden) -> Record<ekipmanId, yazıId>`
- [x] `planRisk.ts`: `zoneViews`, `updateZone`, `addZone`, `removeZone`, `assignEquipment`, `riskLevel`, `programOf`, `missingItems`, `usedOptions`
- [x] `planDocument.ts`: `contentKey`, `withBelge`, `validSignature`, tarih işlevleri; `planDb.ts`: `reservePlanNo`
- [x] `planShapes.ts`, `planHtml.ts`, `planPdf.ts`: çizimin SVG'si, belge HTML'i, dosya ve arşiv
- [x] `PlanRiskTab.tsx`, `PlanPdfTab.tsx`, `PlanEditorScreen.tsx` sekmeleri
- [x] Emülatörde örnek lokanta: doldur, PDF al, sayfaları gözle kontrol et
