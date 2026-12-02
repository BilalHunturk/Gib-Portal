# Uzaktan imha (kill switch)

Sunucu yok: uygulama, GitHub Pages'teki herkese açık bir dosyayı okur.
Dosya: `https://bilalhunturk.github.io/gib-portal-site/durum.json` (repo: `BilalHunturk/gib-portal-site`).

## Kullanım

Dosyada amacı belli eden bir şey yazmaz; tek alan `v`'dir.

Normal hâl (parola değil, parola dışındaki her değer aynı işi görür):

```json
{ "v": "1" }
```

İmha etmek için `v` değeri gizli parola yapılır (parola `docs/imha-kodu.local.txt` içindedir, git'e girmez):

```json
{ "v": "<gizli parola>" }
```

Komutla:

```powershell
$sha = gh api repos/BilalHunturk/gib-portal-site/contents/durum.json --jq .sha
$json = '{"v": "PAROLAYI-BURAYA-YAZIN"}'
gh api -X PUT repos/BilalHunturk/gib-portal-site/contents/durum.json -f message="durum" -f sha=$sha -f content=([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
```

GitHub web'den de `durum.json` düzenlenip commit edilebilir. Yayına girmesi bir dakika kadar sürer.
İşi bitirince `v`'yi tekrar `"1"` yapın (kilit açılır). Commit mesajına da bir şey yazmayın ("durum" yeterli).

## Uygulama ne yapar

- Açılışta, öne her gelişte (en fazla 20 sn'de bir) ve açıkken 10 dakikada bir dosyayı okur.
- `v` değerinin SHA-256 özeti uygulamadaki `KOD_SHA256` ile eşleşirse:
  Google/Drive bağlantısını keser, veritabanındaki tüm tabloları boşaltır (VACUUM ile), form PDF'lerini ve önbelleği siler,
  kullanıcı kodu/parola/GİB oturumunu siler ve uygulamayı "Uygulamada bir sorun tespit edildiği için
  uygulama durduruldu. Lütfen geliştiriciyle iletişime geçin." ekranına kilitler.
- Kilit telefonda kalıcıdır; internet olmasa da açılmaz. Silme yarım kalırsa sonraki açılışta tamamlanır.
- Kilitliyken `v` parolaya eşit olmaktan çıkarsa kilit açılır (silinen veri geri gelmez; giriş yeniden istenir).
- Yanlış değer ya da bozuk dosya imha etmez; internet yoksa hiçbir şey olmaz.

## Sınırlar

- Drive'a yüklenmiş yedek dosyalarına dokunulmaz (kullanıcının kendi Drive'ındadır).
- Android, uygulamanın kendini sessizce kaldırmasına izin vermez; uygulama telefonda kurulu kalır ve yalnızca bu kilitli ekranı gösterir.
- Bu özelliği içermeyen eski APK'lar (1.1.3 ve öncesi) bayrağı okumaz.
- İnternet gerekir; kapalı telefon ya da çevrimdışı cihaz bir sonraki bağlantıda etkilenir.

## Kodu değiştirmek

```powershell
node -e "const c=require('crypto');const k=c.randomBytes(12).toString('hex');console.log(k, c.createHash('sha256').update(k).digest('hex'))"
```

Çıkan özeti `src/modules/killswitch/killSwitchPlan.ts` içindeki `KOD_SHA256` yerine yazın, kodu `docs/imha-kodu.local.txt`'e koyun ve yeni APK çıkarın.
