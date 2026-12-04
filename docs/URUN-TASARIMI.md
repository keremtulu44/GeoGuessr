# Atlas — Ürün Tasarımı

GeoGuessr'da ülke tahminini sıfırdan öğreten, Duolingo benzeri bir eğitim ürünü.
Bu belge 4 Aralık 2026'da yapılan dört tasarım turunda verilen kararları ve eğitim
fazlarının uygulama notlarını kaydeder. Uygulama `app/` altındadır; veri `data/` altında kalır.

## 1. Amaç

- Sıfırdan başlayan bir kullanıcıyı kısa derslerle ilerletmek.
- Zayıf ya da hiç bilinmeyen ülkelere doğrudan çalışma açmak.
- Plakayı yalnızca net göstermek değil; bulanıklaştırarak ve başka ipuçlarıyla
  çeşitlendirerek çalıştırmak.
- "Hangi ülke?" cevabını vermekle kalmayıp **nereye bakılacağını** öğretmek.
- Veriyi kaynak bağlantılı tutmak; uydurma zaman damgası, ekran görüntüsü ve
  lisanssız görsel kullanmamak.

## 2. Karar özeti

| Konu | Karar |
|---|---|
| Yol | Temeller + sahne ipuçları + 17 çekirdek küme + plaka varyantları + 9 genişletme kümesi |
| Ders | 6–8 kart, 3–5 dakika; birim içi merdiven: tanı → ayırt et → ele → bölgesel ipucu → hız ve karma |
| Ustalık | Birim ve ülke başına 0–5 taç; çatlak; ülke, çift ve ipucu için güç + sonraki tekrar zamanı |
| Veri sırası | Önce tipik olan; nadir, eski ve özel plakalar ileri seviyeye ve tuzak seçeneklere |
| Zayıf ülke | Ana ekranda 3 öneri + ülke kartı + "Bu ülkeyi çalış" + ülke arama |
| Seviye belirleme | Herkes yolun başından başlar; isteğe bağlı 24 soruluk uyarlamalı test |
| Görsel | Daha gerçekçi vektör plakalar, ülkeye özgü varyantlar; fotoğraf yok |
| Bulanıklık | Seviye 1 net, 2 yarı bulanık, 3–4 tam bulanık, 5 karma; rehber her zaman net |
| Sahne kartı | Kutu ızgarası: plaka, levha, direk, yol çizgisi, yazı, araç; başlıklar cevaptan sonra açılır |
| Geri bildirim | Gerekçe izi + "nereye bak" notu + kaynak bağlantısı; yanlış soru ders sonunda tekrarlanır |
| Oyunlaştırma | XP, günlük seri, haftalık hedef, birim taçları; can ve lig yok |
| Süreç | Faz kapılı; her faz yayımlanabilir bir bütün; sonunda kısa inceleme ve onay |
| Veri fazları | Faz 1: çekirdek plakalar · Faz 2: yazı ve levhalar · Faz 3: direk ve yol çizgileri · Faz 4: varyantlar ve genişletme kümeleri |
| Yayımlama | Henüz seçilmedi (GitHub Pages, Vercel, dosya açık) |
| Supabase | Şimdilik gerekli değil; hesap ve eşitleme sonraya |

## 3. Öğrenme yolu

### Bölüm 0 — Temeller (5 ders)

| Ders | Seviye | İçerik |
|---|---:|---|
| Trafik yönü | 1 | Soldan/sağdan trafik, direksiyon yönü tuzağı, tek ipucunun yetersizliği |
| Plakada yazı | 2 | Plakada görünen yazılar (Latin, kanji + hiragana, Hangul, Tay), Latin gibi görünen Kiril |
| Plaka rengi | 3 | Arka zemin ve yazı rengi; sarı arka plaka |
| Şerit ve bant | 4 | AB şeridi, bayrak + kod şeridi, Mercosur üst bandı, şeritsiz plakalar |
| Eleme mantığı | 5 | Yalnızca "asla + yüksek güven" eler; bilinmiyor elemez; özel/eski plaka çelişkidir |

### Bölüm 1 — Sahne ipuçları (10 ders)

Plaka dışındaki ipuçları için ayrı bir birim. Her zaman açıktır; ülke tacı vermez ve
bölge kümelerinin açılmasını geciktirmez. Sahne ipuçları ülkeyi **elemez, destekler**.

| Ders | Seviye | İçerik |
|---|---:|---|
| Levha yazısı | 1 | Dur, yol ver, tek yön, hız, yol numarası ve durak levhalarındaki yazı |
| Levha rengi ve biçimi | 2 | Viraj oku, uyarı levhası, yön levhası, yaya geçidi, yerleşim levhası, levha arkası ve ayağı |
| Harfler | 3 | Ülkeye özgü harfler ve aksanlar (ä ö ü ß, ı İ ğ ş, Ł Ą Ę Ń, Æ Ø Å, ы э ё ъ …) |
| Sokak adları | 4 | Sokak adı sözcükleri ve son ekleri (utca, tie, -vej, -vägen, Rua, улица …) |
| Yazı sistemi | 5 | Latin dışı yazılar (Hangul, Tay, Khmer, Sinhala, kanji + hiragana, Devanagari, Yunan, Kiril) ve çift dilli yazı |
| Direk gövdesi ve kesiti | 6 | Beton direkte delik ve oyuk düzenleri, kafes/sekizgen/çift/A biçimli direk, taban bloğu |
| Direk boyası ve etiketi | 7 | Sarı-siyah şerit, kırmızı-beyaz boya, uyarı ve tanımlama etiketleri |
| Direk başlığı ve bölgeler | 8 | Üç çatal, travers ve izolatör düzenleri, lamba kolları; Endonezya, Japonya, Malezya bölgeleri |
| Kenar çizgileri | 9 | Kesik sarı, kare parça, uzun kesik, sürekli beyaz, kırmızı kenar, bisiklet şeridi |
| Orta çizgi ve yol işaretleri | 10 | Üçlü orta çizgi, orta çizgisiz yol, reflektör, yaya geçidi, kırmızı blok, kasis |

Her ders iki ya da üç öğretim kartıyla açılır, ardından 8 puanlanan kart gelir. Kart
ya "Bu levha/yazı/direk/yol çizgisi hangi ülkeyi destekler?" (ülke kartı) ya da "… ülke
içinde hangi bölgeyi destekler?" (bölge kartı) sorar. Doğru yanıt, değerin kayıtlı olduğu ülkedir
(ya da bölge kümesidir); yanlış seçeneklerin aynı ailede kayıtlı başka bir değeri vardır.

### Bölge kümeleri (17 çekirdek + 9 genişletme birimi)

Sıra, plaka karışabilirliğine göre kolaydan zora dizildi: önce dışarıdan en az
benzeyen kümeler, sonra Avrupa'nın birbirine benzeyen plakaları. Her küme 6 derslik
bir merdiven izler:

| Sıra | Birim | Ülkeler |
|---:|---|---|
| 1 | Doğu Asya | JP KR TW |
| 2 | Güneydoğu Asya | TH KH MY ID PH |
| 3 | Güney Asya | IN LK |
| 4 | Afrika seti | ZA KE |
| 5 | Okyanusya | AU NZ |
| 6 | Avrupa soldan trafik çifti | GB IE |
| 7 | Batı Avrupa | FR BE NL |
| 8 | And ülkeleri | CO EC PE BO CL |
| 9 | Güney Amerika güneyi | AR UY CL |
| 10 | Brezilya | BR |
| 11 | Orta Amerika | MX GT |
| 12 | Kuzey Amerika | US CA |
| 13 | Akdeniz | ES PT IT GR TR |
| 14 | Almanca/Alpler | DE AT CH |
| 15 | Kuzey Avrupa | DK NO SE FI |
| 16 | Orta/doğu Avrupa | PL CZ RO HU |
| 17 | Kiril | RU UA MN |

Kümeler öğrenme birimidir, coğrafi sınır değildir; bir ülke birden çok kümede
bulunabilir (ör. Şili). `role: learning_cluster_not_exclusive_filter`.

### Varyantlar ve genişletme yolu

Varyant birimi üç dersle (ticari/taksi, eski, elektrikli ve özel sınıflar) daima açıktır;
ülke tacı vermez, çekirdek kümeleri kapılamaz. 36 genişletme ülkesi 9 öğrenme kümesine
ayrılmıştır: Doğu Asya, Güneydoğu Asya, Afrika, Latin Amerika, Akdeniz, Kuzey Avrupa,
Orta Avrupa, Doğu Avrupa ve Balkanlar. Genişletme birimleri çekirdek yolun sonuna eklenir;
ilk genişletme kümesi son çekirdek kümenin 1. seviyesi geçilince açılır. Bu kümelerdeki
kart havuzları çekirdek ve genişletme ülkelerini birlikte kullanır. Seviye belirleme testi
çekirdek kümelerde kalır; genişletme birimlerine yerleştirmez.

### Açılma kuralı

- Temeller, sahne ve varyant birimlerinin ilk dersi açıktır; sahne ve varyant kapı değildir.
- Birim içinde sonraki ders, bir önceki ders geçilince açılır.
- Çekirdek kümeler, bir önceki çekirdek kümenin (ya da Temeller'in) 1. seviyesi geçilince açılır.
- Genişletme kümeleri, son çekirdek kümeden başlayarak aynı kapı kuralıyla açılır.
- Seviye belirleme testi yalnızca 17 çekirdek kümeyi ölçer ve yerleştirilen birime kadar olan
  çekirdek dersleri açar; test taç vermez.
- Geçme ölçütü: ilk denemede doğru sayısı `round(0,7 × soru sayısı)`.

## 4. Egzersiz türleri

| Tür | Kart | Ne yaptırır |
|---|---|---|
| `ipucu` | Öğretim kartı | Kısa açıklama ve örnek plaka; puanlanmaz |
| `tani` | Plaka + 4 ülke | Ülkeyi tanı |
| `ayirt` | Plaka + 2 ülke | Karışabilir çifti ayır |
| `ayirt-test` | 4 ipucu seçeneği | İki ülkeyi hangi ipucunun ayırdığını seç |
| `ele` | İpucu çipleri + 6–8 ülke | Her ülkeyi "Kalır" ya da "Elenir" işaretle |
| `bolgesel` | Tam bulanık plaka | Bölgeyi ya da bölgesel ipucunun ülkesini bul |
| `nereye` | Plaka + aday listesi | "İlk nereye bakarsın?" |
| `yeterli` | Tek ipucu ya da bulanık plaka | "Bu ipucu yeterli mi?" |
| `hiz` | Karma, süreli | Hız ve karma (seviye 5) |

Her çoktan seçmeli kartın **tek doğru yanıtı vardır**: üretici, hedef ülkenin o
bulanıklık düzeyinde görünen ipuçlarıyla seçenekler arasında yalnızca hedefin
uyumlu kaldığını doğrular. Seçenekler, hedefle en çok ipucuyu paylaşan ama en az
bir ipucuda ayrılan ülkelerden seçilir; böylece soru hem adil hem de öğreticidir.

### Görünen ipuçları

| Bulanıklık | Okunabilenler |
|---|---|
| Net | Zemin ve yazı rengi, sol şerit, ülke kodu, üst bant, ülke adı, bölge adı, arma, biçim, yazı |
| Yarı bulanık | Zemin ve yazı rengi, sol şerit, ülke kodu, üst bant, ülke adı, bölge adı, arma, biçim |
| Tam bulanık | Zemin ve yazı rengi, sol şerit (mavi şerit), üst bant, arma, biçim |

Seri yalnızca net plakada okunur. Seri içindeki bölge kodu ve "ön plaka yok"
ipucu görsel olarak seçilemediği için üretilen kartlarda kullanılmaz. Yazı ipucu
yalnızca plaka çiziminde Latin dışı harf gerçekten görünüyorsa kullanılır.

## 5. Sahne kartı

- Izgara: plaka kutusu üstte tam genişlik; altında levha, direk, yol çizgisi, yazı, araç.
- Kutuların başlıkları cevap verilene kadar gizlidir; cevaptan sonra açılır.
- Faz 1'de plaka ve araç (trafik yönü) kutuları doludur. Faz 2'de levha ve yazı kutuları
  dolur: kutuya kaynakta tanımlanan görünür özelliği şemalaştıran bir çizim konur
  (`app/src/js/trainer/scene-draw.js`; fotoğraf ya da resmî standart çizimi değildir).
  Faz 3'te direk ve yol çizgisi kutuları doldu. Boş kutular "bu derste yok" olarak soluk
  görünür; "Nereye bakmalı?" dersinde tam ızgara gösterilir.
- Plaka kartında sahne kutusu yalnızca seçeneklerin hiçbirini ilgilendirmeyen bir özellikse
  gösterilir: özelliğin desteklediği, "ayrıca" gösterdiği ya da uyarıda "farklı" dediği
  ülkeler yanlış seçenek olamaz. Böylece kutu, plaka ipuçlarının eleme sonucunu değiştirmez.
- Sahne kartında plaka ve araç kutuları boştur; yalnızca sorulan kutu doludur.
- Plaka kutusu seviyenin bulanıklığını taşır. Araç kutusu direksiyon yönünü ve
  şeridi gösteren bir şemadır; ülke kodu içermez.
- Gerçek turda aynı anda birden çok ipucu görünür; kartlar bunu kutu ızgarasıyla
  hatırlatır.

## 6. Geri bildirim

Her cevaptan sonra:

1. **Sonuç**: doğru, yanlış ya da süre doldu.
2. **Gerekçe izi**: seçenekler × görünen ipuçları tablosu (destekler / elenir / doğrulanmalı).
3. **Nereye bak**: bu kartta ilk ve ikinci bakılacak ipucu.
4. **Kaynak**: ülke profilinin kaynak bağlantıları ve tür rozeti.
5. **Sahne kaydı** (sahne kutusu varsa): gözlem metni, kayıt numarası, uyarısı ve
   "Bu ipucu ülkeyi destekler; elemez." notu; yaygın düzenlerde ayrıca "Bu düzen
   yaygındır; başka ülkelerde de görülebilir." notu.
6. Yanlış cevapta doğru yanıt gösterilir ve soru dersin sonunda tekrarlanır.

## 7. Ustalık

- **Güç** 0–1 arasıdır. Doğru cevap +0,25, yanlış cevap −0,35.
- **Sonraki tekrar**: güce göre 6 saat, 1, 3, 7, 14 ya da 30 gün.
- **Ülke tacı**: bir seviyede o ülke hakkında en az 2 doğru cevap verilince o seviyenin tacı.
- **Birim tacı**: geçilen merdiven seviyelerinin sayısı (0–5).
- **Çatlak**: taçlı bir ülkenin gücü 0,35'in altına düşerse ya da tekrarı gecikirse taç çatlar;
  güç 0,6'ya çıkınca onarılır. Çatlak ülke tekrar kuyruğuna girer.
- **Tekrar kuyruğu**: zamanı gelen ülke, çift ve ipuçlarından bir tekrar dersi üretilir.
- **Sahne ailesi**: her sahne ailesi (`sahne:<aile>`) ayrı bir ipucu olarak puanlanır; ülke
  puanı yalnızca yanıtı ülke olan sahne kartında yazılır, bölge kartında yazılmaz.

## 8. Oyunlaştırma

- İlk denemede doğru +10 XP, tekrarda doğru +5 XP, ders tamamlama +15 XP, kusursuz ders +10 XP,
  süreli derste zamanında doğru +5 XP.
- Günlük seri: XP kazanılan ardışık günler.
- Haftalık hedef: 100 / 200 / 300 / 500 XP (varsayılan 200).
- Can, lig ve mağaza yok.

## 9. Seviye belirleme testi

- İsteğe bağlı, 24 soru, uyarlamalı: doğru cevap birimi bir yukarı, yanlış bir aşağı taşır.
- Sorular tanı, ayırt et ve "ilk nereye bakarsın" türlerinden gelir; bulanıklık zorlaştıkça artar.
- Sonuç: yol sırasına göre, yumuşatılmış yanılma oranı %30'u aşan ilk birime yerleştirilir.
- Yerleştirilen birimden önceki birimlerin dersleri açılır; taç verilmez.

## 10. Zayıf ülke modu

- Ana ekran, gücü ve hata oranına göre en zayıf üç ülkeyi önerir.
- Ülke kartı: taç, hata oranı, son çalışma zamanı, karıştırılan komşular.
- "Bu ülkeyi çalış": hedef ülke ve komşularından 8 kartlık özel ders üretir.
- Ülke arama: ad ya da kodla 50 ülkeden herhangi biri seçilip çalışılabilir.

## 11. Veri ve fazlar

| Faz | Kapsam | Durum |
|---|---|---|
| 1 | 50 ülkenin plakaları + Temeller (trafik yönü dahil) | tamam |
| 2 | Yazı ve levhalar (yer adı örnekleri) | tamam |
| 3 | Direkler ve yol çizgileri | tamam |
| 4 | Plaka varyantları, 86 etkin ülke ve genişletme yolu | uygulanıp test edildi |

Faz 1'de üretilen içerik tamamen mevcut veriden türetilir:
`data/plates/profiles.json`, `data/traits/plaka.json`, `data/plates/lookalikes.json`,
`data/relations/confusion-neighbours.json`, `data/relations/comparisons.json`,
`data/learning/clusters.json`, `data/learning/country-routes.json` ve yeni
`data/learning/trafik-yonu.json` (50 ülkenin trafik yönü, Vikipedi tablosunun
belirli sürümüne bağlı).

Faz 2 ve 3'ün verisi `data/learning/sahne-ipuclari.json` dosyasıdır: 70 aile, 273 özellik
(Faz 2: 46 aile, 156 özellik; Faz 3: 24 aile, 117 özellik). Her özellik
`data/observations.json` içindeki levha, yazı, direk ve yol çizgisi kayıtlarına (365
kaydın 352'si) bağlıdır; gözlem metni ve uyarısı olduğu gibi kullanılır. Kullanılmayan
13 kayıt gerekçesiyle `unused_clues` altında durur. Dosya elle küratörlüdür; tutarlılığı
mantık testi denetler (kayıt bağlantıları, kapsam, çizim tarifleri, bölge grupları).

## 12. Çalışma yöntemi

1. Her fazın sonunda `npm run build` ve `npm test` çalışır; testler yeşil olmadan faz kapanmaz.
2. Her faz commit edilir; push ve yayımlama kararı kullanıcıda kalır.
3. Faz sonunda kısa inceleme yazılır; bir sonraki faza kullanıcı onayıyla geçilir.
4. Üretilen her kart için tek doğru yanıt ve kaynak bağlantısı test edilir.
5. Veri iddiaları kaynak notlarıyla birlikte tutulur; açık sorular kapatılmadan kesinleştirilmez.

## 13. Açık sorular

- Yayımlama hedefi seçilmedi.
- Kaynak bekleyen plaka ayrıntıları: Endonezya ölçüleri, Kolombiya renkleri, FR ve JP resmî
  ölçüleri, TR 2025 sonrası yeni yönetmelik, KR ticari renk, MY diplomatik renkler, NG yazı rengi,
  GT tonu, UY 2016 öncesi zemin, ZW renkleri, UG seri biçimi.

## 14. Faz 1 uygulama notları (4 Aralık 2026)

Tasarım kararlarının uygulanırken netleşen ya da daraltılan noktaları:

- **Taç sayımı.** Birim ve ülke taçları 0–5'tir. Merdivenin 0. seviyesi ("Nereye bakmalı?") giriş dersidir;
  geçilmesi sıradaki dersi açar ama taç sayılmaz. Ülke tacı 1–5. seviyelerde, o seviyede ülke hakkında
  ilk denemede iki doğru cevapla kazanılır.
- **Görünen ipuçları.** Tam bulanıkta ülke ve bölge etiketinin varlığı ipucu değildir (tasarım tablosuyla aynı);
  etiket yalnızca net ve yarı bulanıkta okunur. Ülke kodu ya da ülke adı maskelenen kartta "ülke adı etiketi var"
  ipucu da kullanılmaz, çünkü etiket çizilmez.
- **Ülke puanı.** Ülke gücü; plakası gösterilen ya da cevabı ülke olan kartlarda güncellenir. Trafik yönü
  kartında ülke görünmediği için yalnızca ipucu puanlanır.
- **İpucu puanı.** Bir kartta yalnızca adaylardan en az birini eleyen ipuçları puanlanır; "nereye bakarsın?" ve
  "hangi ipucu ayırır?" kartlarında doğru ipucu ve seçilen ipucu puanlanır.
- **Seviye belirleme.** Yerleştirilen birimden önceki birimlerin bütün dersleri açılır; yerleştirilen birimin
  ilk dersi açıktır, kalanları sırayla açılır. Test puan, XP ve taç yazmaz.
- **Bulanıklık düşüşü.** Hedef ülke dersin bulanıklığında ayırt edilemiyorsa üretici bir alt düzeye iner
  (tam → yarı → net). 107 ders × 3 tohumda üretilen 2.262 kartın 9'unda bu düşüş olur; hepsi Kuzey Amerika
  birimindedir: tam bulanıkta ABD ve Kanada, havuzdaki öteki ülkelerden (Meksika, Guatemala, Tayvan) plaka ve
  trafik yönüyle ayrılmaz.
- **Kayıt.** Eğitim ilerlemesi `localStorage` içindeki `plaka-masasi-v1` kaydının `trainer` alanında durur.
- **Doğrulama.** `npm test`: 28 mantık testi (bütün dersler için tek doğru yanıt ve kaynak bağlantısı, bulanıklık
  ipucu tablosu, açılma kuralı, ustalık, seviye belirleme) ve 18 arayüz testi (yol, ders akışı, eleme kartı,
  süre dolması, tekrar kuyruğu).

## 15. Faz 2 uygulama notları (4 Aralık 2026)

- **Kural.** Sahne ipucu ülkeyi elemez. `sceneOutcome` yalnızca destek / olası / çelişki /
  bilinmiyor döndürür; sahne ipucu eleme tablosuna hiç girmez. Plaka kartında sahne kutusu
  kaldırılsa da çözüm aynıdır (mantık testi bunu doğrular).
- **Seçenekler.** Ülke kartında yanlış seçenek, aynı ailede kayıtlı başka bir değeri olan
  çekirdek ülkedir; özelliğin desteklediği, "ayrıca" gösterdiği ya da "karşıt" dediği
  ülkeler seçenek olamaz. Bölge kartında seçenek, aynı ülkede kayıtlı başka bir bölge
  kümesidir; bölge etiketi başka bir kayıtla örtüşen üç özellik bölge kartı seçeneği
  olmaktan çıkarılmıştır (`option: false`).
- **Puanlanmayan özellikler.** 15 özellik `usable: false` işaretlidir: ya yaygındır ya da
  tek başına ayırt edici değildir. Ülke kartında ve öğretimde görünür, puanlanan kartta
  kullanılmaz. On bir kullanılabilir özellik de yeterli yanlış adayı olmadığı için ülke
  kartı üretemez; yalnızca öğretim kartlarında görünür.
- **Kapsam.** 48 ülkenin puanlanabilir sahne özelliği vardır (AR ve PH yok); 25 ülkede
  hem levha hem yazı kutusu dolabilir. Filipinler'in hiç levha/yazı kaydı yoktur.
- **Çizimler.** 15 çizim türü vardır (dur, yol ver, levha metni, hız, flama, kalkan,
  durak, viraj oku, uyarı, yön, yaya, yerleşim, levha arkası, levha ayağı, harf/yazı
  örneği). Yazı örnekleri yazı sistemini gösterir, belirli bir tabela metni değildir.
  Latin dışı yazılar için yazı tipi yedeği tanımlıdır; şemalar 240×132 görünüm alanındadır.
- **Ülke puanı.** Yanıtı ülke olan sahne kartı ülke gücünü günceller (taç vermez, çünkü
  seviyesi yoktur); bölge kartı yalnızca aileyi puanlar.
- **Tekrar.** Tekrar kuyruğundaki `sahne:<aile>` ipucundan o aileden bir sahne kartı
  üretilir.
- **Doğrulama.** `npm test`: 31 mantık + 21 arayüz testi. 112 ders × 3 tohum = 2.415 kart,
  0 sorun; bulanıklık düşüşü 9 (hepsi Kuzey Amerika). Gerçek tarayıcı denetimi yapılmadı
  (ortamda chromium yok); şemalar resvg ile resme çevrilip gözle denetlendi.

## 16. Faz 3 uygulama notları (4 Aralık 2026)

- **Veri.** 24 yeni aile ve 117 özellik eklendi (85 direk, 32 yol çizgisi). 157 direk
  ve yol çizgisi kaydının 154'ü bir özelliğe bağlıdır; kalan üçü (trafo kutusunun yola
  dönük olması ve yönü, genel sarı çizgi gözlemi) şemayla gösterilmediği için
  gerekçesiyle `unused_clues` altındadır.
- **Puanlanmayan özellikler.** 13 özellik `usable: false` işaretlidir; kaydın kendi
  uyarısı özelliğin başka ülkelerle ortak olduğunu ya da tek başına ayırt edici
  olmadığını söyler (ör. çift sarı orta çizgi, tek sarı orta çizgi, tümüyle beyaz
  çizgiler, yuvarlak ahşap direk). Ülke kartında ve öğretimde görünür, puanlanan kartta
  kullanılmaz.
- **Uyarıdan gelen bağlantılar.** Kayıt uyarılarında adı geçen ülkeler `also` ya da
  `contrasts` olarak işlendi: İspanya (basamak), Sri Lanka ve Fransa (küçük delik),
  Kolombiya, Ekvador ve Malezya (sekizgen), Bolivya (çift direk), Ukrayna (taban bloğu),
  Rusya (çapraz destek), Yeni Zelanda (kesik sarı kenar), İsveç ve Danimarka (kenar
  parçaları), İsveç ve Finlandiya (turuncu-sarı orta), Finlandiya, Norveç ve Danimarka
  (siyah metal başlık), Almanya (orta çizgisiz yol). Karşıtlar: Tayvan–Kore (çapraz
  şeridin zemine ulaşması), Brezilya (oyuk düzenleri), Macaristan (dar uzun delik),
  İrlanda–Birleşik Krallık (uyarı etiketi).
- **Dersler.** Beş yeni ders (seviye 6–10), her biri iki öğretim kartı ve 8 puanlanan
  kart. Bölge kartı üretebilen ülkeler: AT, CA, ES, FR, ID, IN, JP, MY, ZA (AU'da da
  üç bölge kümesi vardır). MN, CO, NL, NZ, EC, GT ve UA'nın bölge kayıtları, aynı
  ülkede yeterli başka bölge kümesi olmadığı için bölge kartı üretmez.
- **Çizimler.** İki yeni çizim türü: `pole` (gövde kesiti, delik/oyuk ayrıntısı, boya,
  etiket, başlık, taban) ve `road` (üstten görünüm: kenar, orta, bisiklet şeridi, yaya
  geçidi, blok, kasis, yol ortası karesi, kilometre işareti). Toplam 17 çizim türü.
  Direk etiketlerindeki harf ve rakamlar örnektir; yalnızca kayıtta adı geçen yazılar
  (TEL TNB, Q) olduğu gibi yazılır.
- **Kapsam.** Faz 2'de sahne kaydı olmayan Arjantin ve Filipinler de dahil, 50
  çekirdek ülkenin hepsinde artık en az bir puanlanabilir sahne özelliği vardır.
- **Doğrulama.** `npm test`: 31 mantık + 21 arayüz testi. 117 ders × 3 tohum = 2.565
  kart, 0 sorun; sahne dersleri × 40 tohum = 4.040 kart, 0 sorun. Bulanıklık düşüşü 10
  (9 Kuzey Amerika, 1 Temeller renk dersi). `npm run build`: `app/dist/index.html`
  1,41 MB. 117 yeni şema resvg ile resme çevrilip gözle denetlendi; gerçek tarayıcı
  denetimi yapılmadı (ortamda chromium yok).


## 17. Faz 4 uygulama notları

- **Kapsam.** 90 profilin 86'sı etkin ülkedir (50 çekirdek + 36 genişletme); KP, JM, BB ve MU
  eksik profil olarak aday havuzunun dışında kalır. Genişletme ülkeleri 9 ayrı kümede ve
  `data/learning/expansion-clusters.json` içinde tutulur.
- **Trafik yönü.** `trafik-yonu.json` 86 etkin ülkeyi kapsar: 22 soldan, 64 sağdan.
  Trafik gözlemleri, geçiş tarihleri ve kaynak başvuruları plaka gözlemlerinden ayrı kalır.
- **Varyant dersi.** `plateVariants` ticari/taksi, eski ve diğer özel sınıfları ayırır.
  Nadir varyantlar ülke kartında görülebilir ama puanlanan kartta kullanılmaz. Varyant
  kartlarında ülke kodu ve adı maskelenir; renk ipuçları `olası`/`bilinmiyor` düzeyindedir,
  hiçbir adayı elemez. Bantı olmayan varyantlar çizimde bandı gizler.
- **Açılma ve arama.** Varyant biriminin ilk dersi daima açıktır ve küme kapısı değildir.
  Seviye belirleme yalnızca çekirdek 17 kümeyi ölçer. Ülke araması 86 etkin ülkeyi bulur;
  genişletme ülkelerinin profili etkin ülke kartlarında varyantlarıyla görünür.
- **Doğrulama.** `npm test`: 32 mantık + 23 jsdom arayüz testi. 29 birim / 174 ders;
  üç tohumda bütün dersler tek doğru yanıt ve kaynakla üretilir. Ayrı altı tohumlu denetimde
  36 genişletme ülkesinin tamamı hedef olarak en az 11 kez üretilmiş, hedefi olmayan ülke
  ve kart sorunu görülmemiştir. Görünür, puanlanabilir varyant sayısı 42. Derleme tek HTML'dir;
  gerçek tarayıcı denetimi yapılamadı (ortamda Chromium yok).
- **Açık kaynak alanları.** Endonezya ölçüleri, Kolombiya renkleri, FR/JP resmî ölçüleri,
  TR 2025 sonrası düzenleme, KR ticari rengi, MY diplomatik renkleri, NG yazı rengi, GT tonu,
  UY eski zemin, ZW renkleri ve UG seri biçimi yeni resmî metin bulunmadan değiştirilmedi.
