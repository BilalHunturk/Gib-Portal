# Risk Analizi ve Ekipman Yerleşim Planı — Tasarım

Tarih: 2026-12-20 · Durum: kroki onaylandı (2026-12-20); risk analizi bölümü (12) onaylandı (2026-12-20)

Bu belgede **[K]** kullanıcının kararını, **[Ö]** geliştiricinin önerisini gösterir. [Ö] olanlar
onay sırasında değiştirilebilir.

## 1. Amaç ve neden

İlaçlama firması, hizmet verdiği yerin krokisini telefonda kabaca çıkarıp hangi ekipmanı nereye
koyduğunu **rahat ve kolayca** işaretlemek istiyor [K]. Sonuç, örnek PDF'teki gibi bir "Zararlı
Mücadelesi Ekipman Yerleşim Planı" olacak. Belgenin işletmeye verildiği ve denetimde
gösterildiği varsayılıyor [Ö].

Müşteri buna "risk analizi" diyor. Örnek belge yalnızca yerleşim planıydı; iki örnek gösterilince
**ikisini birden** istediği netleşti [K]: kroki ve bölgelere göre risk tablosu (bölüm 12).

## 2. Hedefler, hedef olmayanlar, kaçınılacaklar

**Hedefler**
- Krokiyi yalnızca dokunarak çizmek; karmaşık yerde fotoğraf üstünde çalışabilmek.
- 5 ekipman türünü sırayla, otomatik numarayla yerleştirmek.
- Örnekteki düzende yatay A4 PDF üretip paylaşmak.
- Planı müşteriyle saklamak, ekipman değişince açıp güncellemek.

**Hedef olmayanlar**
- Ölçekli mimari çizim, metre cinsinden ölçü.
- Teklif metni (sıradaki ayrı iş; ekipman sayısı ve ziyaret sıklığını bu plandan alacak).
- Ekipmanların ziyaret ziyaret kontrol takibi.
- İşletmenin logosunu PDF'e koymak.

**Kaçınılacaklar**
- Çizmenin kâğıda çizmekten yorucu olması.
- Yarım kalan çizimin kaybolması.
- Sahada etiketlenmiş bir ekipmanın numarasının kendiliğinden değişmesi.

## 3. Kısıtlar

- Expo SDK 56 / React Native 0.85; kod yazmadan önce Expo v56 belgeleri okunmalı (AGENTS.md).
- Hedef cihaz orta boy Android telefon, dikey kullanım. İnternetsiz çalışmalı.
- Uygulamada bugün çizim kütüphanesi yok (`react-native-svg` kurulu değil).

## 4. Yaklaşımlar

| Çizim yolu | Artı | Eksi | Karar |
|---|---|---|---|
| **Noktalarla çizim** | Dokunmak kolay; L şekli ve girintiler kendiliğinden çözülür | Çok odalı yerde zaman alır | **Seçildi [K]** |
| Sürükleyerek oda çizme | Basit yerde hızlı | Hassasiyet ister, karmaşık yerde zor | Elendi [K] |
| Hazır oda kutusu ekleme | Hızlı başlangıç | Yalnızca dikdörtgen; noktalarla çizim varken gereksiz | Elendi |
| **Fotoğraf üstüne işaretleme** | Karmaşık yerde en hızlısı | Çizim kadar temiz görünmez | İkinci yol olarak eklendi [Ö] |

**Teknik yol [Ö]:** Çizim ekranı `react-native-svg` ile uygulamanın kendi içinde yapılır; yeni
kütüphane için geliştirme sürümü bir kez yeniden derlenir. WebView içinde çizim (imza alanındaki
gibi) yeni kütüphane istemez, ama çizim kuralları test edilemeyen bir metne gömülür.

## 5. Çizim ekranı

```
┌─────────────────────────────────────┐
│ ‹  Yerleşim Planı            PDF    │
│ [Tüm alan] [+ Bölüm]                │
│                                     │
│    ●───────●──────────●             │
│    │       │          │             │
│    │ DEPO  │       C2 │             │
│    ●───────●          │             │
│    │ C1   MUTFAK  E1  │             │
│    ●──────────⇔───────●             │
│                                     │
│ [  Geri al  ]   [     Tamamla     ] │
├─────────────────────────────────────┤
│   Duvar     Kapı     Yazı   Ekipman │
└─────────────────────────────────────┘
```

### 5.1 Duvar [K]
1. Boş yere dokununca nokta oluşur. Her yeni nokta bir öncekine otomatik bağlanır.
2. Altta iki düğme vardır: **Geri al** son noktayı siler, **Tamamla** şekli bitirir.
3. Tamamlanan şeklin **köşesine veya kenarına** dokununca oradan bağlantılı yeni bir oda başlar.
   Var olan duvar ortak duvar olur, yeniden çizilmez.

"Tamamla" kuralları [Ö]:
- Şekil boş yerden başladıysa son nokta ilk noktaya bağlanır ve şekil kapanır (en az 3 nokta).
  İlk noktaya dokunmak da aynı işi yapar.
- Şekil var olan bir duvardan başladıysa çizildiği gibi kalır. Son nokta da bir duvardaysa oda
  kapanmış olur; boştaysa açık duvar olarak kalır (açık oturma alanı, tezgâh gibi).
- Yeterli nokta yoksa düğme soluk durur.

Kolaylaştırıcılar [Ö]:
- Nokta önce yakındaki köşeye, sonra duvara, sonra ızgaraya yapışır. Yakınlık parmağa göre
  ölçülür, yakınlaştırınca hassasiyet artar.
- Yataya veya dikeye yakın çizgi düzleşir. Belirgin çapraz çizgi çapraz kalır.
- İki parmakla yakınlaştırılır ve kaydırılır; bu sırada nokta konmaz.
- Çizim bittikten sonra bir köşe basılı tutulup taşınabilir. Ona bağlı duvarlar ve küçük odalar
  birlikte gelir. **Duvarın kendisi** de basılı tutulup kaydırılır: oda dikdörtgen kalarak büyür,
  içerideki duvarlar ve kapılar hizasını korur.
- Silmek için ayrı bir "Sil" aracı vardır; seçilip silinecek şeye dokunulur.
- Geri al yalnızca noktaları değil, son yapılan her işlemi geri alır.

### 5.2 Kapı ve yazı [Ö]
- **Kapı:** Duvara dokununca örnekteki yeşil çift yönlü ok o duvarın yönünde konur.
- **Yazı:** Yere dokununca hazır adlar çıkar (Mutfak, Depo, Soğuk oda, Bulaşıkhane, Üretim alanı,
  Soyunma odası, WC, Kasa, Oturma alanı, Elektrik panosu) veya elle yazılır.

### 5.3 Ekipman
Tür bir kez seçilir, sonra konan her noktaya dokunulur. Numara kendiliğinden verilir.

| Ekipman | İşaret (örnekteki gibi) | Harf |
|---|---|---|
| Sinek Yakalama Cihazı | kırmızı yıldız | E (örnekte) |
| Böcek Monitörü | yeşil baklava | B [Ö] |
| Canlı Yakalama İstasyonu | turuncu daire | C (örnekte) |
| Kilitli Kemirgen Monitörü | mavi kare | K [Ö] |
| Güve Tuzağı | mor beşgen | G [Ö] |

Kurallar [Ö]: İşaret tutulup taşınır, dokunulup silinir. Silince **diğer numaralar kaymaz**;
yeni konan ekipman en küçük boş numarayı alır. Numaralar bölümler arasında devam eder.

### 5.4 Fotoğraf ve bölümler [Ö]
- Yeni bölüm açılınca "Kendim çizeyim" veya "Fotoğraftan" seçilir. Fotoğraf kameradan veya
  galeriden alınır, kırpılır ve soluk gösterilir. Duvar, kapı, yazı ve ekipman üstünde aynı çalışır.
- Üstünden çizen kişi fotoğrafı PDF'te gizleyebilir.
- Bölüm adı PDF'te "Bölge Kılavuzu" alanına yazılır; ilk bölüm "TÜM ALAN" adıyla gelir.

## 6. PDF

Örnekteki düzen, yatay A4, Türkçe ve altında İngilizce başlıklar. Her bölüm bir sayfadır.
- **Üst:** Kendi firmasının adı, belge başlığı, müşteri adı ve 5 ekipmanın adet tablosu.
  Kullanılmayan ekipmanda "-" yazar. Birden çok bölüm varsa "3 (toplam 8)" biçimi kullanılır [Ö].
  Örnekteki web tanıtımının yerine firmanın telefonu ve web adresi gelir [Ö].
- **Orta:** Çizim sayfaya sığdırılıp ortalanır; işaret ve yazılar çizim büyüse de okunur kalır.
- **Alt:** Belge no, belge tarihi, yenileme tarihi, bölge kılavuzu, hazırlayan, imza, sayfa, firma
  adı ve adresi.
- Hazırlayan olarak firma ayarlarındaki ekip sorumlusu ve kayıtlı imzası gelir; ad
  değiştirilebilir [Ö]. Müşteri imzası yoktur, örnekte de yok.

## 7. Kayıt ve yaşam döngüsü [Ö]

- Planlara ilaçlama formlarının yanındaki yeni "Yerleşim planları" düğmesinden girilir. Listede
  müşteri adıyla aranır. Müşteri kayıtlı alıcılardan seçilir veya serbest yazılır.
- Her işlem anında kaydedilir; uygulama kapansa da çizim kalır.
- İlk PDF'te belge no verilir (`RA-2026-0001`) ve belge tarihi yazılır. Silinen planın numarası
  yeniden kullanılmaz. Sonraki değişiklikten sonra alınan ilk PDF'te yenileme tarihi güncellenir;
  yalnızca yeniden paylaşmak tarihi değiştirmez.
- **Eski PDF'ler saklanır [K]:** Her güncellemenin PDF'i tarihiyle arşivde kalır ve plandan
  açılıp paylaşılabilir; yenisi eskisinin üzerine yazılmaz.
- Firma ayarları sonradan değişirse plan yeni PDF'te güncel bilgiyi kullanır.
- **Drive yedeği:** PDF'ler "Yerleşim Planları" klasörüne, plan verisi ve fotoğraflar mevcut veri
  klasörüne yüklenir. Geri yükleme bunları da getirir. Yalnızca PDF'i alınmış planlar yedeklenir.
  Silinmiş plan numaraları, form numaralarında olduğu gibi iki taraftan birleştirilmelidir.
- **Uzaktan imha:** Mevcut kod bütün tabloları ve belge klasörünü sildiği için planlar ve
  fotoğraflar kapsam içindedir; bunun testle doğrulanması gerekir.

## 8. Hata durumları

- Kamera veya galeri izni verilmezse açıklama gösterilir, çizerek devam edilir.
- Boş bölüm varken PDF istenirse o bölüm atlanır ve bildirilir; tümü boşsa PDF üretilmez.
- PDF üretilemezse plan korunur, yeniden denenebilir.

## 9. Doğrulama

- Yapışma, düzleşme, tamamlama, köşe taşıma, geri alma, numaralama ve PDF içeriği saf işlevler
  olarak yazılıp birim testleriyle sınanır.
- Emülatörde örnek PDF'teki plan baştan çizilir ve çıktı yan yana karşılaştırılır. Ayrıca en az
  12 odalı bir yer hem noktalarla hem fotoğrafla denenir.
- Kullanım kolaylığına müşterinin kendi telefonunda karar verilir.

## 10. Yapım sırası

1. **Çizim ekranı [K]:** yapıldı (2026-12-20), müşteri telefonunda deneyecek.
2. **Risk tablosu ve PDF:** yapıldı (2026-12-20). Bölüm 12, risk analizi ile krokinin tek PDF'i, belge no, eski PDF'ler.
3. **Fotoğraf ve bölümler.**
4. **Drive yedeği** en sonda; mevcut form yedeğinin testleri yeniden çalıştırılır.

## 11. Uygulayıcıya bırakılanlar

Veri yapısı, ızgara aralığı, yapışma mesafesi, düzleşme açısı, fotoğraf boyutu ve soluklaştırma
oranı, dosya yerleşimi.

## 12. Risk analizi

Örnek çıktı: müşteriye gösterilen tek sayfalık PDF (bölge tablosu, puan açıklaması, sonuç,
işletmenin yapacakları, imza). Yapı bir sektör şablonundan uyarlandı; resmî bir form yoktur.

### Yaklaşımlar

| Yol | Artı | Eksi | Karar |
|---|---|---|---|
| **Krokiye bağlı tablo** | Bölge ve ekipman bir kez girilir, iki belge birbirini tutar | Eşleştirme bazen düzeltme ister | **Öneri [Ö]** |
| Ayrı form | Yapımı kolay | Her şey iki kez yazılır, belgeler çelişebilir | Elendi |

### Ekran [Ö]

Planın içinde üç sekme: **Kroki**, **Risk** ve **PDF** (belge bilgileri, işletme imzası, eski PDF'ler).

- Krokideki her yazı (Mutfak, Depo…) tabloda bir bölge olur. Çöp alanı ve dış çevre gibi krokide
  olmayan yerler "Bölge ekle" ile eklenir. Gerekmeyen bölge tablodan çıkarılabilir.
- Ekipman, duvarlarla çevrili aynı alandaki yazıya kendiliğinden bağlanır. Aynı alanda birden çok
  yazı varsa en yakını alınır. Kullanıcı bölgesini değiştirebilir; hiçbir bölgeye düşmeyen
  ekipman ekranda uyarıyla gösterilir.
- Her bölge için seçilenler: zararlı (fare/sıçan, hamam böceği, sinek, güve, karınca, diğer), giriş ve
  barınma yeri, olasılık 1-3, sonuç 1-3, önlem. Hepsi dokunarak seçilen hazır seçeneklerdir,
  elle de yazılabilir. Yeni yazılan seçenek bir sonraki plan için hatırlanır.
- Bölge adına göre zararlı ve giriş yeri önerilir (Depo: fare; Mutfak: hamam böceği).
  **Olasılık ve sonuç puanı önerilmez**, boş gelir: değerlendirmeyi uygulayıcı yapmalıdır.
- Puan = olasılık x sonuç: 1-2 düşük, 3-4 orta, 6-9 yüksek. Kontrol sıklığı puandan dolar
  (yüksek 15 günde bir, orta ve düşük ayda bir) ve değiştirilebilir. Planın ziyaret sıklığı en sık
  kontrol edilen bölgeninkidir.
- İşletme bilgileri: faaliyet, çevre, son 12 ay. İşletmenin yapacakları: iş ve son tarih.

### PDF [Ö]

- Tek dosya: önce risk analizi, sonra kroki sayfaları. Belge no ve tarihler ortaktır.
- Tablo uzarsa ikinci sayfaya taşar, başlık satırı yinelenir, imza bölünmez.
- Yalnızca krokiyi paylaşmak da mümkündür; risk kısmı boşsa PDF yalnızca krokiyi içerir.
- Hazırlayanın kayıtlı imzası basılır. İşletme yetkilisi isterse ekranda imzalar, yoksa alan boş kalır.
  İmzadan sonra değişiklik yapılırsa işletme imzası yeni PDF'e taşınmaz.
- Puanı verilmemiş bölge varken PDF alınmak istenirse hangi bölgelerin eksik olduğu söylenir.
- "Sonraki gözden geçirme" tarihi bir yıl sonrası olarak önerilir. Krokideki "Yenileme Tarihi" ise
  son güncellemenin tarihidir; ikisi ayrı alanlardır.

### Doğrulama

Ekipman-bölge eşleştirme (kapalı oda, açık alan, birden çok yazı), puan, sıklık ve PDF içeriği birim
testleriyle; akışın tamamı emülatörde örnek lokanta doldurularak denenir.

## 13. Ekipman işaretleri [K]

Örnekteki geometrik şekiller yerine, ekipmanın kendi rengindeki dairede beyaz hayvan çizimi kullanılır:
sinek, hamam böceği, yandan fare (canlı yakalama), önden fare (kilitli kemirgen) ve güve. Koyu
çerçeve yoktur. Renkler ve kodlar (E, B, C, K, G) örnekteki gibi kalır. Ekran, risk tablosu ve PDF aynı
çizimi kullanır; önceden alınmış PDF'ler değişmez.
