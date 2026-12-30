# İlaçlama Defteri: Google Play'e çıkarma

- Uygulama kimliği: `com.ilaclamadefteri`. İlk yüklemeden sonra **değiştirilemez**.
- Eski uygulama (`com.gibportal`, 1.2.x) ayrıdır; ikisi aynı telefonda yan yana durabilir.
- `android/` klasörü git'te değildir. Kimlik, sürüm ve imza ayarı `android/app/build.gradle` içindedir.

## 1. Yayın anahtarı (bir kez)

Klasörü oluşturup anahtarı üretin. Komut parola ve ad sorar; parolayı siz belirleyin.

```powershell
New-Item -ItemType Directory -Force "$HOME\ilaclama-defteri-anahtar"
keytool -genkeypair -v -keystore "$HOME\ilaclama-defteri-anahtar\yayin.jks" -alias yayin -keyalg RSA -keysize 2048 -validity 10000
```

Sonra `android/keystore.properties` dosyasını yazın (yolda `/` kullanın):

```
storeFile=C:/Users/KULLANICI/ilaclama-defteri-anahtar/yayin.jks
storePassword=PAROLA
keyAlias=yayin
keyPassword=PAROLA
```

Anahtarı ve parolayı bilgisayar dışında bir yere de yedekleyin. İkisi de git'e girmez.
Bu dosya yoksa derleme deneme anahtarıyla imzalanır; Play onu kabul etmez.

## 2. Play paketi

Komut gerçek GİB ayarını kendisi verir; verilmezse paket GİB'in deneme portalına bağlanır.

```powershell
$env:EXPO_PUBLIC_GIB_ENV='prod'; $env:NODE_ENV='production'; cd android; .\gradlew.bat :app:bundleRelease "-PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86_64"
```

Çıktı: `android/app/build/outputs/bundle/release/app-release.aab`.
Paketi küçülten ayarlar `android/gradle.properties` içindedir (git'te değil; dosya yenilenirse tekrar yazılmalı):

```
android.enableMinifyInReleaseBuilds=true
android.enableShrinkResourcesInReleaseBuilds=true
expo.gif.enabled=false
expo.webp.enabled=false
```

Bu ayarlar kullanılmayan kodu siler; her pakette form, imza, PDF, paylaşma, logo ve Drive girişi yeniden denenmelidir.

Her yeni yüklemede `versionCode` bir artırılır (`build.gradle` ve `app.json`).

## 3. Google Drive bağlantısı

Play uygulamayı kendi anahtarıyla yeniden imzalar. İlk yüklemeden sonra Play Console'daki
**uygulama imzalama** sayfasından *App signing key* SHA-1 değerini alın;
[google-drive-kurulum.md](google-drive-kurulum.md) 6. adımla `com.ilaclamadefteri` için
Android istemcisi açın (deneme sürümü için de ayrı bir tane). Açılmazsa yedekleme bağlanmaz.

## 4. Play Console'da doldurulacaklar

- Gizlilik adresi: `https://bilalhunturk.github.io/gib-portal-site/ilaclama-defteri/gizlilik.html`
- Mağaza açıklamasının başına yazılmalı: "İlaçlama Defteri, Gelir İdaresi Başkanlığı'nın (GİB) resmî uygulaması değildir ve GİB ile bağlantılı değildir. Fatura işlemleri kullanıcının kendi hesabıyla https://earsivportal.efatura.gov.tr üzerinden yapılır."
- Geliştirici adı `Hunied`, iletişim e-postası `huniedtech@gmail.com` (gizlilik sayfasındakiyle aynı olmalı).
- Giriş bilgileri (Sign in details): hesap verilmez, deneme modu anlatılır. Deneme modu versionCode 2 ve sonrasında vardır; o paket yüklenmeden form gönderilmemeli. Metin:
  > No account is needed. Open the "Faturalar" tab (bottom right) and tap "Deneme modunu aç" (Open demo mode). All invoice features work there with sample data: list, create, edit, approve (code: 123456), cancel and PDF. In demo mode, importing companies from invoices ("Firmalar" tab) only shows the companies it finds and does not save them. All other sections work without signing in.
- Veri güvenliği formu: gizlilik sayfasıyla aynı şeyleri söylemeli.
- 13.11.2023'ten sonra açılmış kişisel hesapta: en az 12 kişiyle kesintisiz 14 gün kapalı deneme.
