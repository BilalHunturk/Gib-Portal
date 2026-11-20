# İlaçlama Formu (Ek-1) + Fatura — Tasarım

Tarih: 2026-11-20 · Durum: taslak, kullanıcı onayı bekliyor

## 1. Amaç ve neden

Samsun'daki tek kişilik bir ilaçlama firması her ilaçlamadan sonra iki evrak üretiyor:

1. **Biyosidal Ürün Uygulama İşlem Formu (Ek-1)** — Sağlık Bakanlığı yönetmeliğinin zorunlu
   kıldığı form. Bugün matbu kâğıda **elle** dolduruluyor, firma kaşesi basılıyor, müşteri
   yetkilisi imzalıyor; bir nüsha müşteriye, bir nüsha firmaya kalıyor.
2. **e-Arşiv faturası** — bu uygulamayla (gib-fatura-mobil) kesiliyor ve SMS ile onaylanıyor.

Kullanıcının istediği akış: **önce formu kolayca doldur → aynı müşteri adına faturayı kes →
SMS ile onayla → ikisini PDF olarak müşteriyle (WhatsApp vb.) paylaş.** Ayrıca müşteri formu
kaybedip firmadan tekrar istediğinde firma onu hızla bulup yeniden gönderebilmeli.

Daha büyük hedef: bu birleşik akışı önce bu firmaya, sonra başka ilaçlama firmalarına satmak
(ilk hedef: tanıdık dışında 1 ödeme yapan firma, sonra 5, 10, 30…). Geliştirici haftada ~20
saat ayırıyor.

## 2. Hedefler, hedef olmayanlar, kaçınılacaklar

**Hedefler**
- Ek-1 formunu telefonda birkaç dokunuşla doldurmak; sabit bilgiler (firma, mesul müdür,
  izin no, ilaçlar) bir kez girilir, her forma otomatik gelir.
- Müşteri ekranda parmağıyla imzalar; firma kaşesi ve ekip sorumlusu imzası kayıtlı görselden
  PDF'e basılır. Kâğıt tamamen kalkar.
- Formdan tek dokunuşla, aynı alıcı bilgileriyle önceden doldurulmuş fatura taslağına geçmek;
  mevcut SMS onay akışını kullanmak.
- Form PDF'ini ve fatura PDF'ini paylaşım menüsüyle (WhatsApp, e-posta…) göndermek.
- Formları cihazda arşivlemek; müşteri adı / VKN / tarihe göre arayıp yeniden paylaşmak.
- Formları (PDF + verisi) kullanıcının **Google Drive**'ında görünür bir klasörde saklamak.

**Hedef olmayanlar (bu sürümde)**
- Birden fazla çalışan / birden fazla telefon, patron paneli, sunucu.
- Randevu ve periyodik ziyaret takibi (randevu-defteri projesi ileride bağlanabilir).
- iOS / App Store yayını, ödeme/abonelik altyapısı.
- Uygulama adının ve paket kimliğinin değişmesi ("GİB Portal" / `com.gibportal` mağazada
  reddedilir) — ayrı bir iş olarak mağaza öncesi yapılacak.

**Kaçınılacaklar (çalışsa bile başarısızlık sayılır)**
- Ek-1'deki zorunlu bir alanın eksik veya yanlış basılması (denetimde firma zor durumda kalır).
- İmzalanmış bir formun kaybolması ya da sessizce değişmesi.
- Formun, elle doldurmaktan daha uzun sürmesi.
- Kullanıcının GİB bilgilerinin veya müşteri verisinin geliştiricinin bir sunucusuna gitmesi.

## 3. Kısıtlar

- Mevcut kod: Expo SDK 56 / React Native 0.85, TypeScript; GİB e-Arşiv portalına telefondan
  doğrudan bağlanıyor; alıcılar SQLite'ta (`buyers` tablosu); PDF `expo-print` ile HTML'den.
  **AGENTS.md:** kod yazmadan önce Expo v56 dokümanları okunmalı.
- Android öncelikli; hedef cihaz **Samsung Galaxy A57**.
- Canlı GİB hesabı tek test ortamı: SMS onay test portalında çalışmıyor; onaylanan fatura geri
  alınamaz. Fatura tarafı testleri buna göre planlanmalı.
- Sahada internet olmayabilir: form ve imza internetsiz tamamlanabilmeli.
- Tek kullanıcı, tek telefon.

## 4. Değerlendirilen yaklaşımlar

| Yaklaşım | Artı | Eksi | Karar |
|---|---|---|---|
| **1. Önce telefon, sunucu ihtiyaç doğunca** — mevcut uygulamaya form modülü eklenir, veriler cihazda + Drive'da | Haftalar içinde kullanımda; sunucu maliyeti ve KVKK yükü yok; çalışan GİB kodu korunur | Ekipli firmalar başta müşteri olamaz | **Seçildi** |
| 2. Baştan sunucu ve ekip desteği | Büyük firmalara satılabilir | Aylar sürer; müşteri verisini taşımak ciddi sorumluluk; henüz ödeyen yok | Reddedildi |
| 3. Sıfırdan ayrı "ilaçlama uygulaması" | Temiz başlangıç | Test edilmiş kodu bırakmak; kazanç yok | Reddedildi |

**İmza:** A) ekranda imza + kayıtlı kaşe görseli **(seçildi)**; B) yazdırıp ıslak imza (taşınabilir
yazıcı gerekir); C) ikisi birden. Not: ekran imzasının denetimde kabulü firma tarafından
Sağlık Müdürlüğü'ne teyit ettirilmeli.

**Depolama:** Drive'da **görünür klasör** (`drive.file` izni) **(seçildi)** — denetimde patron
Drive'ı herhangi bir cihazdan açıp gösterebilir. `appDataFolder` (gizli) reddedildi.

## 5. Kullanıcının karar verdiği kısımlar

- Akış sırası: **form → fatura → SMS onay → paylaşım** (form ve fatura aynı müşteri).
- İmza ekranda (A); PDF paylaşımı WhatsApp ve benzerleri.
- Depolama Google Drive.
- Tek kişi, tek telefon; formu hep firma sahibi dolduruyor.
- Müşteri formu kaybederse firmadan istiyor → arşivden bulup yeniden gönderme şart.
- Firma ağırlıklı olarak kurumsal müşterilerle çalışıyor (fatura varsayılanı Kurumsal — 1.0.3'te yapıldı).
- **İlaçlama yeri her zaman müşterinin kayıtlı (fatura) adresi**; müşteri başına tek adres yeterli.
- **Her ilaçlamaya bir fatura** (form ↔ fatura bire bir; formda tek fatura ETTN'si).
- **Drive'a yükleme otomatik:** imzalanan her form, internet olunca kendiliğinden yüklenir.
- **KDV tevkifatı henüz bilinmiyor:** kullanıcı firmaya/mali müşavire soracak. O zamana kadar
  fatura kalemi varsayılanı %20 KDV, tevkifatsız; fatura onaydan önce her zaman ekranda
  gösterildiği için kullanıcı değiştirebilir. Cevap gelince varsayılan güncellenir.

## 6. Form içeriği (Ek-1)

Kaynak: firmanın kullandığı matbu form (2014 tarihli Ek-1 ile birebir). 2019 yönetmeliğinin
güncel eki doğrulanamadı; alanlar tek yerde tanımlanmalı ki değişirse kolay güncellensin.

| Bölüm | Alan | Kaynak |
|---|---|---|
| İlaçlamayı yapan | Firma adı, açık adres, mesul müdür, uygulayıcı(lar) ad-soyad, telefon/faks (+web), Müdürlük izin tarih ve sayısı, ekip sorumlusu | **Firma profili** (bir kez); uygulayıcı ve ekip sorumlusu formda değiştirilebilir |
| Kullanılan ilaç | Ticari adı, ruhsat tarih ve sayısı; uygulama şekli (Pulvinizatör / ULV / Jel / Diğer); aktif madde; antidot; ambalaj miktarı (kg/litre) | **İlaç kataloğu**ndan seçim; uygulama şekli formda işaretlenir. Bir formda birden fazla ilaç olabilir |
| Uygulama yeri | Açık adres; hedef zararlı türü/adı; tarih, başlangıç ve bitiş saati; mesken/işyeri; mesken ise daire sayısı; alan (m²) | Adres **kayıtlı alıcıdan** (faturayla ortak `buyers`); tarih/saat otomatik, düzenlenebilir; diğerleri hızlı seçim |
| Öneriler | Alınan güvenlik önlemleri, yapılan öneri ve uyarılar | Kayıtlı hazır metinlerden seçim + serbest metin |
| İmzalar | Ekip sorumlusu (ad-soyad, imza); uygulama yapılan yerin sorumlusu/yetkilisi (ad-soyad, imza) | Ekip sorumlusu imzası profilde kayıtlı; yetkili ekranda imzalar, adı yazılır |
| Alt bilgi | Zehirlenmede UZEM 114 ve 112 uyarısı; kaşe | Sabit metin; kaşe görseli profilden |

PDF görünümü matbu forma yakın olmalı (başlık, "EK-1", yeşil bölüm başlıkları, iki imza alanı).

## 7. Akış

1. **İlk kurulum (bir kez):** Firma profili, kaşe görseli (fotoğraftan), ekip sorumlusu imzası,
   ilaç kataloğu, sık kullanılan hedef zararlılar ve öneri metinleri.
2. **Yeni ilaçlama:** Müşteri seç (kayıtlı alıcılar / VKN-TCKN ile GİB'den doldurma — 1.0.3'teki
   özellik yeniden kullanılır) → ilaç(lar) ve uygulama şekli → yer bilgileri → öneriler.
   Başlangıç saati form açılınca, bitiş saati imza adımına geçerken önerilir.
3. **İmza:** Müşteri yetkilisi adını yazar ve ekranda imzalar. İmzadan sonra form **kilitlenir**
   (değiştirilemez; düzeltme gerekirse yeni form).
4. **PDF:** Önizleme → Paylaş.
5. **Fatura kes:** Alıcı bilgileri formdan gelir; kalem "İlaçlama hizmeti" (birim fiyat son
   kullanılan değerden önerilir). Mevcut taslak → SMS onay akışı. Fatura ETTN'si formla
   ilişkilendirilir.
6. **Birlikte paylaş:** Form PDF'i + onaylı fatura PDF'i tek paylaşım işleminde.
7. **Arşiv:** Form listesi; müşteri adı / VKN / tarih araması; bir forma dokununca PDF'i
   yeniden paylaş, bağlı faturayı aç.

Fatura adımı atlanabilir (fatura sonra veya hiç kesilmeyebilir).

## 8. Saklama ve Drive

- Cihazda: SQLite'ta form kaydı (alanlar JSON olarak, kilit durumu, fatura ETTN'si, Drive
  durumu) + PDF ve imza görselleri uygulama klasöründe. Form PDF'i her zaman bu kayıttan
  yeniden üretilebilmeli.
- Drive: Google ile giriş, yalnızca `drive.file` izni. Klasör:
  `İlaçlama Formları/<YYYY>/<MM-Ay>/` içine her form için PDF + aynı adlı `.json`.
  İnternet yoksa kuyruğa alınır.
- Yeni telefona geçişte Drive'daki `.json`'lardan arşiv geri yüklenebilmeli.

## 9. Tasarımcının verdiği kararlar (kullanıcı kontrol etmeli)

- **Form numarası:** Her forma imza anında sıralı bir numara verilir (ör. `2026-0042`). PDF'te
  görünür, dosya adında ve aramada kullanılır. Drive'dan geri yüklemede en büyük numaradan
  devam edilir.
- **Düzeltilen form:** İmzalı form asla silinmez. Düzeltme gerekirse eski form "İptal edildi"
  olarak işaretlenir, yerine geçen yeni forma bağlanır; ikisi de arşivde ve Drive'da kalır.
- **Zorunlu alanlar:** Ek-1'deki tüm alanlar zorunlu; istisnalar: faks/web (isteğe bağlı),
  daire sayısı (yalnızca "Mesken" seçilince zorunlu). Eksik alan varken imzaya geçilemez.
- **Ambalaj miktarı:** Katalogdaki ilacın ambalaj miktarı varsayılan olarak gelir, formda
  değiştirilebilir. **Uygulama şekli** form başına bir kez seçilir (matbu formdaki gibi), birden
  fazla işaretlenebilir.
- **Ekip sorumlusu:** Her zaman profildeki kişi (firma sahibi) ve kayıtlı imzası. Formda
  değiştirilebilen yalnızca uygulayıcı adı(ları).

## 10. Builder'a bırakılanlar

- İmza bileşeni ve kütüphanesi (ör. WebView tabanlı imza tuvali), kaşe görselinin kırpılması.
- PDF HTML şablonunun ayrıntılı tasarımı.
- SQLite şeması, göç (migration) yöntemi, dosya adlandırma.
- Google Sign-In / Drive istemcisinin seçimi ve OAuth kurulumu.
- Ekran yerleşimi ve gezinme (mevcut tasarım sistemi `src/ui` ile).
- Test stratejisi (alan eşleme, PDF verisi, arama gibi saf mantık birim testli olmalı).
