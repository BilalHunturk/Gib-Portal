# Yayın öncesi kalite denetimi (25.12.2026)

Ölçüt: Google Core app quality, Android vitals, OWASP MASVS. Kod iki bağımsız denetçiye okutuldu.
"Doğrulandı": kodda ya da sanal telefonda ayrıca görüldü. İlk bölümdeki 8 madde aynı gün düzeltildi; ikinci bölüm duruyor.

## Yayından önce (düzeltildi)
1. **Eski imza yeni forma taşınıyor** (doğrulandı, canlı denendi). `formRules.ts` `draftFromForm`, `TreatmentSignScreen.tsx`. Kopyada ve müşteri değişince imza ile yetkili adı silinmeli.
2. **Yanlış fatura PDF'i paylaşılabilir** (kodda doğrulandı). `fileName.ts` `buildInvoiceFileName`: aynı gün, aynı alıcı aynı dosya adı. Ada belge no/ETTN eklenmeli.
3. **Yarıda kalan ilk geri yükleme boş yedek oluşturabilir** (kodda doğrulandı). `driveBackup.ts` `connectDrive`/`putFile`/`reconcile`. Geri yükleme bitmeden yükleme yapılmamalı; dosya önce adıyla aranmalı.
4. **İki telefon birbirinin yedeğini ezer** (kodda doğrulandı). `uploadAppData` birleştirmeden yazar.
5. **Kaşe küçültülmüyor, her forma kopyalanıyor** (kodda doğrulandı). `FirmProfileScreen.tsx`; logo gibi `LogoShrinker`dan geçmeli.
6. **Kaydedilmemiş bilgi kaybı** (kodda doğrulandı). Form 500 ms içinde geri basılırsa son yazılan; fatura ekranında geri basılırsa tamamı.
7. **"GİB ile bağlantılı değildir" yazısı yok** (doğrulandı). Giriş ekranı, gizlilik sayfası, mağaza metni.
8. **Gizlilik sayfası eksik** (metin okundu). IBAN/banka bilgisi, Google e-postası, 5 yıllık fatura taraması, harita bağlantısı, özel iletişim adresi; "uygulama içinden silinir" sözü tam karşılanmıyor.

## Yayından sonra da olabilir
- Aynı hesabı kullanan iki telefon yan yana form keserse aynı form numarasını verebilir (kodda görüldü).
- Kamera açıkken Android uygulamayı kapatırsa ilk kurulumda yazılanlar kaybolur (denetçi bulgusu, denenmedi).
- Tek hatalı form bütün yedeği durduruyor; firma/ajanda verisi en sona kalıyor (kodda doğrulandı).
- Drive isteklerinde süre sınırı yok (denetçi bulgusu, denenmedi).
- Çıkış yapınca parola silinmiyor; sonraki açılışta yeniden giriyor (kodda doğrulandı).
- Drive bağlı değilken ana sayfada yedek uyarısı yok; faturalar önbellekte birikiyor (denetçi bulgusu).
- Firma sayfası formları üç kez okuyor (kod + ölçüm: 3000 formda ~0,8 sn işlem).
- `textSubtle` kontrastı 3,1:1; en az 4,5:1 olmalı (hesaplandı).
- Eski ürün kalıntıları: `exp+gib-portal`, `gibportal://` (doğrulandı).

## Ölçümler (sanal telefon, 2 GB bellek)
| | Sonuç | Sınır |
|---|---|---|
| Soğuk açılış, küçültülmüş paket | 0,8–1,4 sn | 2 sn |
| Firma listesi kaydırma (500 firma) | karelerin %1,1'i gecikti | - |
| Sekme açma (500 firma, 3000 form, 6000 ziyaret) | 1–2 sn | - |
| Bellek | 133 MB | 2 GB (4 GB'lık telefonda) |
| 16 KB bellek sayfası | uyumlu | 01.02.2027'de zorunlu |
| Telefona inen boyut (arm64, paketten hesap) | 19,0 → 13,2 MB | - |
