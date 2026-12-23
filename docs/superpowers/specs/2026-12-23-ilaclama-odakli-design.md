# İlaçlama odaklı uygulama — Tasarım

Tarih: 2026-12-23 · Durum: kullanıcı onayladı ("Evet, başla") · Dal: `feat/ilaclama-odakli`

**[K]** kullanıcının onayladığı madde, işaretsiz olan Claude'un kararıdır.

## Amaç

Uygulama fatura aracı olarak başladı, bugün ilaçlama firmalarının iş defteri. İlaçlama işi
merkeze geçer, fatura onun bir adımı olur [K]. Uygulama başka ilaçlama firmalarına da verilebilmeli.

## Kapsam

1. Açılışta ilaçlama **ana sayfası**: yeni form / teklif / risk analizi / fatura, bekleyen işler, son ilaçlamalar [K].
2. Altta dört sekme: Ana sayfa, Firmalar, Belgeler, Faturalar [K].
3. Uygulama GİB girişi olmadan açılır, giriş yalnız gerektiğinde istenir [K].
4. Firmanın bütün belgeleri kendi ekranında [K].
5. Yeni kurulumda Samsun İlaçlama bilgileri gelmez, firma kendininkini girer; mevcut müşterinin bilgileri kalır [K].
   Ek-1 üst başlığı ve teklif logosu da gömülü resimdi: bunlar yalnız Samsun İlaçlama'da kullanılır,
   diğer firmalarda firma adı yazıyla çıkar.
6. Ad "İlaçlama Defteri" [K].

**Değişmez [K]:** fatura kesme, SMS onayı, yedekleme, kayıtlı veriler. `com.gibportal` kimliği, imza anahtarı,
veritabanı adı ve SecureStore anahtarları da kalır (üstüne kurulum ve Drive bağlantısı bunlara bağlı).

**Kapsam dışı:** ziyaret planlama (sonraki aşama), firmayı elle ekleme, firma logosu yükleme, yeni simge, mağaza kimliği.

## Kurallar

- Bekleyen işler: imzalanmamış = taslak formlar. Faturası kesilmemiş = imzalı, faturasız ve ilaçlaması son 30 gün
  içinde olan formlar (faturayı formdan kesmeyen kullanıcıda sayı sonsuza dek büyümesin).
- Belge firmaya aitse: iki tarafta da VKN varsa VKN eşit; yoksa ad (Türkçe harf ve boşluk farkı yok sayılarak) firmanın
  adına ya da faturalarındaki bir ada eşit. 11111111111 VKN sayılmaz.
- Mevcut müşteri: güncellemeden sonraki ilk açılışta firma bilgisi kaydedilmemişse **ve** telefonda eski kayıt varsa
  Samsun bilgileri kaydedilir. Bu kontrol bir kez çalışır; sonradan veri giren yeni firmaya bulaşmaz.
- GİB oturumu yazı sırasında düşerse açık fatura ekranı kapanmaz, üstünde yeniden giriş çubuğu çıkar.
- Uzaktan imha kontrolü bugünkü gibi ekran açılmadan önce yapılır.

## Yaklaşımlar

- **Seçilen: mevcut ekranları sekmelerin altına taşımak** (`@react-navigation/bottom-tabs`; yalnız JS, yeni yerel modül yok).
- Expo Router'a geçmek: bütün gezinme yeniden yazılır, bu iş için kazancı yok.
- Sekmesiz, yalnız açılış ekranını değiştirmek: ucuz, ama belgeler yine menüde gizli kalır.
