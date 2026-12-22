# Taslak fatura düzenleme — Tasarım

[K] kullanıcının söylediği, [Ö] öneri.

## İstek [K]

Müşteri, oluşturduğu faturayı tekrar düzenleyebilmek istiyor. Sil-yeniden oluştur yolu **yapılmayacak**.
Denemeler test ortamında; gerçek ortam gerekirse kullanıcı müşteriyle konuşacak.

## GİB test ortamında doğrulanan (2026-12-22)

`EARSIV_PORTAL_FATURA_OLUSTUR` (`RG_BASITFATURA`), `faturaUuid` **ve** `belgeNumarasi` doluysa yeni belge açmaz,
mevcut taslağı günceller. ETTN, numara, tarih ve saat aynı kaldı; önceki güne ait taslak da güncellendi.
`EARSIV_PORTAL_FATURA_GETIR` boş alanları hiç döndürmeyebiliyor. Gerçek ortamda henüz denenmedi.

## Yaklaşımlar

| Yol | Karar |
|---|---|
| Aynı taslağı GİB'de güncelle | **Seçildi [K]** |
| Yeni taslak oluştur, eskisini sil | Reddedildi [K]: numara değişir, iki kopya kalma riski |

## Davranış [Ö]

- Onaylanmamış taslakta "Düzenle": fatura listesindeki kartta ve taslak oluşunca çıkan kartta.
- Form GİB'deki haliyle dolar. Fatura no ve tarih üstte görünür, değişmez.
- Kaydetmeden hemen önce durum GİB'den okunur. Onaylanmış, silinmiş ya da okunamıyorsa kaydedilmez.
- Kaydettikten sonra belge GİB'den tekrar okunup tutar karşılaştırılır; doğrulanamazsa kullanıcıya söylenir.
- Uygulamanın gösteremediği bilgi (ek vergi, özel matrah, elle yazılmış iskonto tutarı gibi) içeren taslak
  açılmaz; bilgi sessizce kaybolmasın diye portala yönlendirilir.
- Banka satırları ve tutar yazısı, yeni faturadaki gibi güncel haliyle yeniden yazılır.

## Kapsam dışı

Onaylı faturayı düzenlemek (GİB'de iptal gerekir), fatura tarihini değiştirmek.
