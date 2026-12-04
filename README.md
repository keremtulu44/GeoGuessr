# Atlas — Görselli GeoGuessr öğrenme prototipi 0.4

Türkçe, internetsiz çalışan öğrenme dosyası ve kaynak bağlantılı veri seti. 2 Aralık 2026.

> **Yeni: Plaka eğitimi.** Sıfırdan başlayan, Duolingo benzeri ülke tahmin eğitimi `app/dist/index.html`
> dosyasındadır (kısa dersler, gerekçeli geri bildirim, ustalığa göre tekrar, zayıf ülke modu). Tasarım ve
> faz durumu: `docs/URUN-TASARIMI.md`; çalıştırma: `docs/PLAKA-MASASI.md`.

## Aç

`index.html` dosyasına çift tıkla. Kurulum, API anahtarı, veritabanı veya sunucu gerekmez. Veri ve görseller HTML içine gömülüdür; tek HTML dosyası da çevrimdışı çalışır. Kaynak sitelere gitmek için internet gerekir.

GitHub'a ZIP'in içindeki dosyaları çıkartıp koyabilirsin. GitHub Pages kullanacaksan depo kökünü yayımlamak yeterlidir; build adımı yoktur. Bu oturumda GitHub'a gönderim veya Supabase'e yazma yapılmadı.

## Gerçek içerik

| Kapsam | Sonuç |
|---|---:|
| Ülke | 50 |
| Ülkeye bağlı gözlem | 1.000; her ülkede tam 20 |
| Önceki 355 kayda eklenen | 645 |
| Ülke başına kategori | En az 6 |
| Ülke başına bölgesel/yerel gözlem | En az 3 |
| Ülke gözlemi açıklayıcı şeması | 1.000 |
| Ortak güneş kuralı ve şeması | 14; ülke sayacına dahil değil |
| Lisanslı fotoğraf | 18; bunlardan biri müze nesnesi fotoğrafı |
| Ek lisanslı levha çizimi | 3 |
| Fotoğrafla desteklenen ülke gözlemi | 18 / 1.000 = %1,8 |

**%100 görsel eşleştirme, %100 saha fotoğrafı kapsamı demek değildir.** Şemalar çizgi, renk, yazı, biçim, yapı veya manzara ayrımını öğretir; ülkeye özgülüğü, gerçek sıklığı ve dağılım sınırlarını ispatlamaz. Basitleştirilmiş ölçüler resmî üretim standardı değildir. Manzara şemaları gerçek bir panoramanın yerine geçmez.

## Nasıl kullanılır?

1. Ülke rotalarında ülke veya ipucu metni ara; bir öğretim grubu seç.
2. Bir ülkeyi aç. Gözlem–görsel–sınır–kaynak birlikte gösterilir. Sol rotadaki gözlem kimlikleri ilgili karta gider.
3. Karşılaştır düğmesiyle iki ülkeyi yan yana aç. Karşılaştırma tek başına kesin eleme değildir.
4. Ülkeyi farklı ipucu aileleriyle destekledikten sonra yerel/bölgesel gözlemleri kullan.
5. Güneş laboratuvarında gerçek ufuktan yüksekliği ve hata payını gir. Görüntü tarihi bilinmiyorsa boş bırak. Yerel güneş öğlesi bilinmiyorsa kutuyu işaretleme.
6. Çıkarım dersleri ve alıştırmalar, gözlem ile sonuç arasındaki hataları çalıştırır.

## Veri yapısı

- `data/observations.json`: 1.000 gözlem; kararlı kimlikler, kategori, kapsam, uyarı, kaynak ve görsel ilişkileri.
- `data/countries.json`, `data/countries/`: 50 profil; ülke başına JSON ve görselli Markdown.
- `data/visuals.json`: görsel türü, dosya, yazar, lisans, kaynak, sınır ve SHA-256.
- `assets/diagrams/`, `assets/photos/`: gerçek dosyalar. HTML ayrıca bunları içine gömer.
- `data/graph.json`: ülke → gözlem → görsel/kaynak bağlantıları.
- `data/learning/`: 50 güncellenmiş rota, güneş kuralları, gruplar ve sorular.
- `data/relations/`: öğretim amaçlı karşılaştırma ve karıştırılabilen ülkeler. Eski özellik indeksi çekirdek alt küme olabilir; tam gözlem kapsamı için observations/graph kullan.
- `data/geography/`: Natural Earth genelleştirilmiş geometri ve enlem bağlamı; yol kapsaması değil.
- `data/observations.csv`: düz tablo dışa aktarımı.
- `data/balance.json`: kategori ve bölge dağılımı. Sayısal denge eşit konu derinliği anlamına gelmez.
- `ATTRIBUTION.md`, `docs/Noto-OFL.txt`: görsel atıfları ve yazı tipi lisansı.
- `docs/test-report.json`: çalıştırılmış teknik testlerin sonucu.

## Kaynak ve güvenilirlik

Temel ülke kaynağı Plonk It ülke rehberleridir; metinler Türkçe yeniden ifade edilmiştir. Eklenen 645 gözlem kaynak madde kimliği ve madde metni hash'i taşır. Kaynak sayfasındaki bir madde tek bir görüntü/örnek sunabilir; bu, bağımsız doğrulama veya istatistiksel yaygınlık ölçümü değildir. Önceki çekirdek gözlemlerin bir kısmı bu tur madde düzeyinde yeniden kontrol edilmemiştir; alanlarda bu durum korunur. Tüm 1.000 kayıt bağımsız kaynaklarla doğrulanmış diye sunulmaz.

Ülke sayıları dengelendi; konular eşit dağıtılmadı. Örneğin Hindistan yazı sistemlerinde, bazı Amerika ülkeleri bölgesel peyzajda daha derindir. Bu seçilmiş öğrenme seti resmî çıkma sıklığı sıralaması değildir. Video ayrıntılandırması tamamlanmış değildir; uydurma zaman damgası eklenmedi.

Lisanslı fotoğraflar 90 adayın içerik/lisans incelemesinden seçildi. Fotoğraf, gösterdiği nesne/yer için örnektir; o özelliğin ülke genelinde yaygınlığına delil değildir. Müzedeki ger fotoğrafı özellikle nesne fotoğrafı olarak etiketlidir. Reddedilmiş veya lisansı uygun bulunmamış görseller pakette yoktur. Hiçbir Google Street View / GeoGuessr ekran görüntüsü eklenmedi. Kaynak rehberlerin ham metin önbellekleri dağıtılmadı.

## Yeniden arayüz üretme ve test

Hazır dosyayı kullanmak için Python gerekmez. Veri/görsel düzenleyip HTML'i yenilemek istersen:

```sh
python scripts/build_viewer.py
pip install playwright
python -m playwright install --with-deps chromium
python scripts/test_release.py
```

Görsel eklediğinde/değiştirdiğinde visuals.json SHA-256 değerini de güncelle. build_viewer yalnız yerel kayıtları HTML'e gömer, webden araştırma yapmaz. Toplama çalışma alanındaki özel kaynak önbellekleri ve tarihsel, dış yola bağımlı jeneratörler dağıtımın parçası değildir. Hazır veri ve görseller pakete dahildir.

## Lisans

Özgün arayüz kodu MIT; özgün Türkçe metin ve açıklayıcı şemalar CC BY 4.0. Üçüncü taraf fotoğraf/levha çizimleri kendi kayıtlarındaki lisanslarda kalır. Natural Earth kamusal alandır. Noto yazı tipi örnekleri SIL OFL 1.1 ile kullanılmıştır; lisans docs içindedir. Bu toplu lisans notu kaynak sitelerin içeriğini veya üçüncü taraf görselleri yeniden lisanslamaz. Her görselin ayrı kaydını koru.
