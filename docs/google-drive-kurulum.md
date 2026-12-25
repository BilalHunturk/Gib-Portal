# Google Drive yedeği — tek seferlik Google Cloud kurulumu

Uygulamanın "Drive yedeği" ekranındaki **Google hesabıyla bağlan** düğmesi, aşağıdaki
kurulum yapılmadan çalışmaz. Hata olarak "Google bağlantısı yapılandırılmamış
(OAuth istemcisi / SHA-1 eşleşmiyor)" görünür.

Bu kurulumu uygulamanın sahibi (geliştirici) bir kez yapar. Müşterinin Google
hesabıyla ilgisi yoktur; müşteri yalnızca telefonda kendi hesabını seçer.

## Gerekli değerler

| Alan | Değer |
|---|---|
| Paket adı | `com.ilaclamadefteri` |
| SHA-1 | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` |
| Yetki (scope) | `https://www.googleapis.com/auth/drive.file` |

Bu SHA-1 deneme imzasınındır (`android/app/debug.keystore`). Google Play sürümü
başka anahtarla imzalanır; onun için **ikinci bir Android istemcisi** daha açılır
(bkz. [play-yayin.md](play-yayin.md)).

> **Dikkat:** `android/` klasörü git'te değil. `debug.keystore` kaybolur ya da
> `expo prebuild --clean` ile yeniden üretilirse imza değişir. O zaman iki şey olur:
> - telefondaki deneme sürümünün üzerine güncelleme kurulamaz,
> - Drive bağlantısı bozulur.
>
> Bu dosyayı güvenli bir yere yedekleyin.

## Adımlar

1. **Proje oluşturun.** https://console.cloud.google.com adresinde **yeni** bir
   proje açın (örn. "Ilaclama Defteri"). Eski uygulamanın projesini kullanmayın:
   izin ekranındaki ad ve e-posta projeye aittir, iki uygulamada ortak olur.
2. **Drive API'yi açın.** *APIs & Services → Library* bölümünde
   **Google Drive API**'yi bulun ve **Enable**'a basın.
3. **İzin ekranını kurun.** *Google Auth Platform → Branding*:
   - Uygulama adını ("İlaçlama Defteri") ve destek e-postasını girin.
   - *Audience*: **External** seçin.
4. **Yetkiyi ekleyin.** *Google Auth Platform → Data access → Add or remove scopes*
   bölümünde `.../auth/drive.file` yetkisini ekleyip kaydedin.
   - Bu yetki "hassas olmayan" sınıftadır, Google incelemesi gerekmez.
5. **Yayına alın.** *Audience* sayfasında **Publish app** ile durumu
   **In production** yapın.
   - "Testing" durumunda kalırsa yalnızca *Test users* listesine eklenen Gmail
     hesapları bağlanabilir ve bağlantı birkaç günde bir düşebilir.
6. **Android istemcisi oluşturun.** *Google Auth Platform → Clients → Create client*:
   - Application type: **Android**
   - Package name: `com.ilaclamadefteri`
   - SHA-1: yukarıdaki değer
   - **Create**'e basın.

Başka bir şey gerekmez. Uygulamaya istemci kimliği yazılmaz; Google eşleşmeyi
paket adı ve SHA-1 üzerinden kurar. Değişikliğin yayılması birkaç dakika sürebilir.

## Sorun giderme

- **"OAuth istemcisi / SHA-1 eşleşmiyor" (DEVELOPER_ERROR):**
  - Paket adı ile SHA-1'i yeniden kontrol edin ve birkaç dakika bekleyin.
  - Hata sürerse *Clients* altında ayrıca bir **Web application** istemcisi
    oluşturun. Onun Client ID'sini `.env.local` dosyasına yazın:
    `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=...apps.googleusercontent.com`
  - Ardından APK'yı yeniden derleyin.
- **"Drive erişimi reddedildi":** Google Drive API 2. adımda açılmamış olabilir.

## Drive'da ne oluşur

```
Ek-1 Formları/
  2026/
    11-Kasım/
      Ilaclama-2026-0045-Ornek_Otel.pdf
  _uygulama-verisi (silmeyin)/
    form-<id>.json          ← form verisi + imzalar (geri yükleme için)
    uygulama-verisi-<telefon>.json  ← firma profili, ilaçlar, ayarlar, kayıtlı alıcılar
```

- Taslaklar yüklenmez. İmzalanan her form, uygulama açıkken kendiliğinden yüklenir.
- Telefondan silinen formun Drive'daki kopyasına dokunulmaz.
