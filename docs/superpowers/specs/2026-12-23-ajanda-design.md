# Ajanda (ziyaret planlama) — Tasarım

Tarih: 2026-12-23 · Durum: kullanıcı onayladı ("Evet, yap")
Kaynak: `C:/work/randevu-defteri/docs/superpowers/specs/2026-12-21-ziyaret-planlama-design.md` ([K] kararları orada).

**Amaç:** Tek kişilik ilaçlama firması kâğıt ajandayı bıraksın; bütün işini tek uygulamadan yapsın. Ölçüt: "ajanda kadar kolay".

**Yaklaşımlar:** (a) kuralları taşıyıp ekranları bu uygulamaya göre yazmak — seçildi; (b) randevu defterinin ekranlarını olduğu gibi almak — Expo 58 ve saatli çizelge gerektirir; (c) iki ayrı uygulama — müşteri tek uygulama istiyor.

## Ne yapılacak
- Alt sekme **Ajanda**: hafta şeridi, seçili günün düz listesi, sağ altta sabit "+ Firma ekle", sağda Bekleyenler sekmesi.
- Karta basılı tutunca çubuk: Yapıldı · Yarına · Bekleyene · Gün seç · Sil. Dokunarak ya da parmağı kaydırıp bırakarak. Hepsi geri alınır.
- Kart ya da bekleyen firma hafta şeridindeki güne sürüklenir; bekleyen firma günün sayfasına da bırakılabilir.
- Karta dokununca: saat, not, Ara, Harita, Ek-1 formu, Firma.
- "Her ay" anahtarı firmada, varsayılan açık. **Ayı hazırla:** son gidişi önceki ayda olan, hedef ayda kaydı olmayan aylık firmalar ayın aynı gününe (kapalı güne denk gelirse en yakın iş gününe) soluk taslak. **Ayı onayla** hepsini kesinleştirir. Düğme ayın son 7 gününde; ayarlardan her zaman.
- Ek-1 karttan açılıp imzalanınca ziyaret "Yapıldı" olur; karttan açılmadıysa aynı firmanın o günkü planlı ziyareti işaretlenir.
- Ana sayfada "Bugün gidilecekler". Firma ekranında ziyaretler. Firmalar'da "Yeni firma".
- GİB girişi ve internet istemez; Drive yedeğine girer.

## Kararlar
- Saat çizelgesi yok; saat isteğe bağlı.
- **Son gidiş:** ajandada yapılmış ziyareti olan firmada ziyaretler ve imzalı formların en yenisi; olmayanda imzalı form ile son faturanın en yenisi (tahmin).
- Kendiliğinden bekleyene düşme yalnız son gidişi önceki üç ay içinde olanlar için.
- Yapılmadan geçen planlı ziyaretler (son 30 gün) bugünün sayfasında "Önceki günlerden kalanlar" altında görünür; unutulmasın diye.
- "Yarına" bugünden ya da kaydın gününden (hangisi geç ise) sonraki iş günüdür.
- Elle eklenen firma sonradan aynı adla faturadan gelirse ziyaretleri ve adresi o firmaya geçer.
- Listede olmayan ad düz kayıt olur; "Firmalara da ekle" seçilirse firma açılır.
- Silinen ziyaret işaretlenir; yedekten geri gelmesin diye satır kalır.

**Değişiklik (2026-12-28):** "Her ay" anahtarının yerini ziyaret sıklığı aldı (haftada bir, 15 günde bir, ayda bir, 2 ayda bir, 3 ayda bir, düzenli değil). Eski kayıttaki açık anahtar ayda bir, kapalı anahtar düzenli değil sayılır. Bekleyene düşme sınırı artık son gidişten değil, sıranın geldiği günden iki ay.

**Kapsam dışı:** saat çizelgesi, Excel'den alma, bildirim, rota, birden çok kullanıcı.
