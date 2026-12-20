# Faturalardan Firma Aktarımı — Tasarım

Tarih: 2026-12-20 · Durum: onaylandı (2026-12-20); sayım sonucuna göre sadeleştirildi (aynı gün)

**[K]** kullanıcının kararı ya da söylediği, **[Ö]** geliştiricinin önerisi. [Ö] olanlar değiştirilebilir.

## 1. Amaç ve neden

Randevu defteri bu uygulamanın içine taşınacak [K]. Müşteri 2000-3000 firmayla çalıştığını söylüyor ve
liste yalnızca kestiği faturalarda duruyor [K]. Firmaları elle girmek gerekmemeli [K]. Bu iş, sonraki
iki adımın (ziyaret/periyot listesi ve randevu defteri) dayanacağı firma listesini kurar.

## 2. Hedefler, hedef olmayanlar, kaçınılacaklar

**Hedefler**
- Son 5 yılda onaylı faturası olan **bütün** firmaları tek tuşla getirmek [K]. Bugünkü sayı: 221.
- 1 yıldır faturası olmayanları da aynı listede göstermek; istenirse süzülebilir.
- Adres, telefon ve son fatura kalemlerini kendiliğinden doldurmak.
- Yarıda kesilen aktarımı kaldığı yerden sürdürmek.

**Hedef olmayanlar (bu adımda)**
- Periyot tahmini, ziyaret listesi, randevu. Fatura tarihleri onlar için saklanır.
- GİB girişi olmadan açılan ekran. Ziyaret listesiyle birlikte yapılacak.
- PDF indirmek. Fatura PDF'i bugünkü gibi gerektiğinde GİB'den açılır.
- Excel veya rehberden aktarım.

**Olursa başarısız sayılır**
- Müşterinin elle düzelttiği bilgi sonraki taramada ezilirse.
- Aktarım sürerken fatura kesmek ya da onaylamak aksarsa.
- Eksik kalan haftalar sessizce atlanırsa.

## 3. Yaklaşımlar

| Yol | Artı | Eksi | Karar |
|---|---|---|---|
| **Önce liste, sonra adresler** | Liste hemen kullanılır, istekler zamana yayılır | İki aşama, biraz daha çok kod | **Seçildi [K]** |
| Hepsi tek seferde | Basit | ~3200 istek bitene kadar beklenir, GİB kesebilir | Elendi |
| Adres firma açılınca | GİB'i en az yorar | Adreslerin çoğu eksik, ilçeye göre gruplanamaz | Elendi |

## 4. Adım 0: deneme

Gerçek hesapta bilinmeyenler var. Asıl koddan önce **yalnızca okuyan**, atılacak bir deneme yapılır:

- Bugünden geriye 4 yılın her birinden 2 hafta, toplam 8 sorgu.
- En yeni 5 onaylı faturanın ayrıntısı, toplam 5 sorgu.
- Sonuç metni yalnızca sayıları içerir: hafta başına fatura ve farklı alıcı sayısı, sorgu süresi, hata
  metni, görülen durum adları, kaç faturada adres/telefon dolu. Firma adı, VKN veya tutar yazılmaz.

Girişi hesabın sahibi kendisi yapar. Sonuca göre:

| Görülen | Yapılacak |
|---|---|
| 4 yıl da geliyor | Tasarım aynen uygulanır |
| Belli bir tarihten öncesi gelmiyor | Tarama o tarihte durur, ekran bunu söyler |
| Hafta sonucu yuvarlak bir sayıda kesiliyor (ör. tam 100) | O hafta günlere bölünerek sorgulanır |
| Fatura sayısı beklenenden çok az | Faturalar başka yerden de kesiliyor demektir; durulur, müşteriye sorulur |

Deneme 210 sorgunun art arda kabul edileceğini kanıtlamaz; bunun için bölüm 6'daki bekleme kuralları var.

**Sonuç (gerçek hesap, 2026-12-20, 5 yılın 261 haftası, hata yok):** 1533 onaylı fatura, **221 farklı firma**; 167'sinin
son 1 yılda faturası var, 54'ünün yok. Haftada en çok 32 belge, sonuç kesilmesi görülmedi. Ayrıntı sorgusu 5/5 geldi,
adres ve ilçe dolu, telefon boş. 3+ farklı günde faturası olan 121 firmanın 92'sinde aralık aylık. Beklenen 2000-3000
firma bu hesapta yok; kaynağı müşteriye sorulacak. Tarama 5 yıl olacak [K].

## 5. Müşterinin göreceği

Faturalar ekranının başlığına "Firmalar" bağlantısı eklenir. İlk açılışta tek düğme vardır:
**"Faturalardan firmaları getir"**. Aktarım birkaç dakika sürer, ilerleme ekranda görünür.

```
‹ Firmalar
[ Ad, VKN, ilçe veya telefon ara        ]
[Tümü 221] [Son 1 yıl 167] [Daha eski 54]

Faturalar taranıyor: 120 / 261 hafta   [Durdur]

ABC Gıda Ltd. Şti.
Atakum · son fatura 18 Ekim 2026 · 7 fatura
```

Liste "Tümü" ile açılır. **Firma ekranı:** ad, VKN, adres(ler), telefon, e-posta, fatura tarihleri; düğmeler: Ara,
Haritada aç, Fatura kes, İlaçlama formu. Ad, adres ve telefon düzenlenebilir, "Adres ekle" ile şube yazılabilir.

## 6. Kurallar

**Tarama**
- 5 yıl, 7 günlük parçalar (261 sorgu), yeniden eskiye; ardından firma başına bir ayrıntı sorgusu (221).
- Aynı anda tek istek, aralarda en az 0,5 saniye. Hatada 5 sn, sonra 30 sn beklenir; üçüncü hatada geçilir.
  Art arda 4 hata olursa aktarım durur ve nedenini yazar.
- Biten hafta kaydedilir. Uygulama kapanırsa "Devam et" düğmesi kaldığı yerden sürdürür.
- Alınamayan haftalar ekranda sayılır ve yeniden denenir; sessizce atlanmaz.
- Başka ekrana geçilince sürer. Uzaktan kilitleme gelirse ya da oturum düşerse durur.
- "Yenile" son 35 günü tarar (5 sorgu). 35 gün, sonradan onaylanan taslakları yakalamak içindir.

**Hangi fatura sayılır**
- Yalnızca onaylılar (`isApprovedStatus`); bu telefondan iptal talebi gönderilenler (`cancel_requests`) sayılmaz.
- Daha önce sayılan fatura sonra iptal görünürse firmanın sayısı ve tarihleri yeniden hesaplanır.

**Aynı firma nedir**
- VKN/TCKN aynıysa aynı firmadır. `11111111111` ve boş numara ada göre ayrılır. Ad en yeni faturadan alınır.

**Adres**
- En yeni onaylı faturanın ayrıntısından alınır; daha yeni fatura gelirse yenilenir.
- **Elle değiştirilen alan hiçbir zaman ezilmez.** Gelmeyen adres "adres alınamadı" diye görünür, yeniden denenebilir.
- Farklı bir adres gelirse ikinci adres olarak eklenir. Şubeler kendiliğinden bulunamaz, elle yazılır.
- Telefon faturalarda büyük olasılıkla yok; elle girilir.

## 7. Veri

| Tablo | İçerik |
|---|---|
| `firms` | kimlik (`vkn:<no>` ya da `ad:<sadeleştirilmiş ad>`), no, ad, tür, vergi dairesi, telefon, e-posta, ilk/son fatura, fatura sayısı, son fatura kalemleri, elle değişen alanlar, ayrıntı durumu |
| `firm_addresses` | firma, adres, ilçe, şehir, kaynağı (fatura / elle) |
| `firm_invoices` | ETTN, belge no, firma, tarih, tutar, sayılır mı |
| `firm_scan_weeks` | hafta başı, durumu |

- Fatura ve Ek-1 ekranındaki alıcı önerisi `buyers` ile `firms`i birlikte arar; aynı VKN varsa `buyers` kaydı gelir.
  `searchBuyers`teki son 300 kayıt sınırı kalkar.
- **Drive yedeği:** `firms` ve `firm_addresses` mevcut uygulama verisi dosyasına eklenir (221 firma için ayrı dosya
  gerekmez). Fatura özetleri yedeklenmez, yeni telefonda yeniden taranır.
- **Uzaktan silme** bütün tabloları boşalttığı için yenileri de kapsar.

## 8. Yapımcıya bırakılanlar

- Dosya düzeni ve görsel ayrıntılar; mevcut `src/ui` parçaları kullanılır. Saf kurallar önce testiyle yazılır. Yeni paket yok.

## 9. Bitti sayılması için

1. Sahte GİB ile aktarım emülatörde biter; aktarım ortasında kapatılıp açılınca sürer, firma iki kez oluşmaz.
2. Elle düzeltilen telefon yeniden taramadan sonra aynı kalır.
3. Gerçek hesapta firma sayısı sayımla tutar (221 ya da o günden sonra eklenenler kadar fazla).

## 10. Açık sorular

- 2000-3000 firmanın kalanı nerede? Cevap gelince o kaynak aynı firma listesine eklenir (ayrı iş).
- Aylık fatura aylık ilaçlama mı demek? Periyot adımını belirler, bu adımı değiştirmez.
