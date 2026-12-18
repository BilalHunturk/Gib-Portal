# GİB Fatura 1.1.6 — SMS kodu kendiliğinden gelir

1.1.5'teki her şey aynen geçerli (bkz. `kullanim-1.1.5.md`). Yeni olan tek şey:
**SMS onay kodu artık kutuya kendisi yazılır. Sana yalnızca "Onayla" kalır.**

## İlk seferde bir kez ayar (sonra bir daha yok)

1. Bir faturada **Onayla → SMS kodu gönder**.
2. Telefon "SMS'lere erişim" izni sorarsa → **İzin ver**. Bitti, aşağıyı atla.
3. Telefon **"Uygulamanın SMS erişimi engellendi"** derse → **Tamam**.
   (Uygulama dosyadan kurulduğu için Android böyle yapar. Normal.)
4. Kod ekranında **"Kod her seferinde izin sormadan gelsin"** yazısına dokun → **Ayarları aç**.
5. Sağ üstteki **⋮** menüsü → **Kısıtlı ayarlara izin ver** (telefon şifresi/parmak izi sorabilir).
6. **İzinler → SMS → İzin ver**.
7. Uygulamaya geri dön. O yazı kaybolur. Artık hazır.

Samsung'da menü adı biraz farklı olabilir ("Kısıtlanmış ayarlara izin ver" gibi).

## Her gün

- **Onayla → SMS kodu gönder** → kod birkaç saniyede kutuya gelir → **Onayla**.
- Uygulamadan çıksan, ekranı kapatsan da olur. Geri dönünce kod kutuda olur.
- Başka SMS'ler (banka, kargo) koda karışmaz. Uygulama yalnızca GİB'in mesajını kullanır.

## Ayarı yapmazsan

Yine çalışır. SMS gelince telefon "okusun mu?" diye sorar → **İzin ver** → kod gelir.
**Yapıştır** butonu da her zaman durur.
