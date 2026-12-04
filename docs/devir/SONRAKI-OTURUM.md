# Sonraki oturuma bağlam

Çalışan teslim sürümü 0.4. README ve docs/QUALITY.md önce okunmalı. 50 × 20 = 1000 ülke gözlemi, 1000 şema, 14 ortak güneş şeması, 18 lisanslı fotoğraf ve 3 lisanslı levha çizimi. Öğrenme HTML'i internet gerektirmez. Ana doğruluk kaynağı data/observations.json, görseller için data/visuals.json. Çekirdek 355 kayıt ve yeni 645 kaydın doğrulama alanlarını birbirine karıştırma. Gözlem sayısına ders, soru veya rota ekleme. Fotoğraf kapsamını %100 diye sunma. Her ülke 20 diye konu derinliği eşit iddia etme. Video ve bağımsız çok-kaynak doğrulama eksik. GitHub'a gönderim/Supabase yazımı yapılmadı.

Veri düzenleme sonrası scripts/build_viewer.py ile HTML yenilenir; scripts/test_release.py teknik kontrolü çalıştırır. İkinci kaynak doğrulama veya gerçek sahne fotoğraflarıyla genişletme yapılırken lisansları koru; GeoGuessr/Street View ekran görüntülerini pakete ekleme. category-country-index.json tüm 1000 kaydı kapsar, eski feature-country.json ise küratörlü alt kümedir.

## Plaka Öğrenme Masası (yeni)

Plaka dikey kesiti `docs/PLAKA-MASASI.md` içinde anlatılıyor. Kaynak: `app/src/` (şablon, CSS, JS modülleri), veri: `data/plates/`, `data/traits/plaka.json`. `npm run build` tek dosyalık `app/dist/index.html` üretir; `npm test` mantık (20) ve arayüz (10, jsdom) testlerini çalıştırır. İpucu sayısı 16'dır (bölge kodu eklendi); seri biçimi ipucu değil, profil alanıdır. `data/plates/lookalikes.json` türetilmiş dosyadır: `npm run lookalikes` ile yeniden üretilir, elle yazılan ayırt etme testleri `data/plates/lookalike-notes.json` içinde durur. Adım 3 (ikinci bağımsız kaynak grubu) tamam: `data/plates/sources.json` içinde 93 Vikipedi + 13 resmî/mevzuat kaynağı var; 35 ülkede iki bağımsız kaynak grubu bulunuyor. Profillerde `source_notes` ve `front_required_certainty` alanları eklendi. Resmî kaynaklarla düzeltilenler: ES 520×110 mm ve taksi arka plakası (mavi/beyaz), LT ve TR ölçüleri, FR sol şerit durumu (`always`), GB 1973 öncesi siyah plakalar, AU ön plaka (NSW; `usually`, orta güven), NZ ön plaka (`always`, NZTA). Çift sayısı 970. İlerleme localStorage'dadır; Supabase'e yazım yoktur. Eski görüntüleyiciye (scripts/build_viewer.py, scripts/test_release.py) dokunulmadı.

### Eğitim (Faz 1) — 4 Aralık 2026

`docs/URUN-TASARIMI.md` dört tasarım turunun kararlarını, §14 uygulama notlarını içerir. Faz 1 kodda tamam:
`app/src/js/trainer/` (core, env, cues, vehicle, generate, progress, placement), `app/src/js/ui/trainer.js`,
`data/learning/path.json` ve `data/learning/trafik-yonu.json`. `npm test` şimdi 28 mantık + 18 arayüz testidir;
`app/dist/index.html` 1,15 MB. Eğitim ilerlemesi `plaka-masasi-v1` kaydının `trainer` alanındadır.

Bilerek yapılan seçimler: tam bulanıkta ülke/bölge etiketi ipucu değildir; maskeli kartta "ülke adı var" ipucu
kullanılmaz; trafik yönü kartında ülke puanlanmaz; seviye 0 taç sayılmaz; seviye belirleme testi puan yazmaz.
Üretim doğrulaması: 107 ders × 3 tohum = 2.262 kart, 0 sorun, 9 bulanıklık düşüşü (hepsi Kuzey Amerika;
ABD/Kanada tam bulanıkta havuzdan ayrılmıyor). Zayıf ülke dersleri 50 ülke × 2 tohum, 0 sorun.

### Eğitim (Faz 2: levha ve yazı) — 4 Aralık 2026

Kullanıcı "Faz 2'ye geç, işin bitince Faz 3'e geç" dedi; Faz 3 için yeniden onay istenmeyecek.
Faz 2 kodda tamam: `data/learning/sahne-ipuclari.json` (46 aile, 156 özellik, 198 gözlem kaydı),
`app/src/js/trainer/scene.js`, `scene-draw.js`; `env.js` içinde `sahne` birimi (5 ders, her zaman açık,
kapı değil), `generate.js` içinde sahne kartları ve plaka kartlarına sahne kutusu, `progress.js` içinde
`sahne:` ipucu puanı. `npm test` şimdi 31 mantık + 21 arayüz testidir; `app/dist/index.html` 1,29 MB.
Üretim doğrulaması: 112 ders × 3 tohum = 2.415 kart, 0 sorun, 9 bulanıklık düşüşü (hepsi Kuzey Amerika).

Bilerek yapılan seçimler: sahne ipucu ülkeyi elemez, yalnızca destekler; plaka kartındaki sahne kutusu
yanlış seçeneklerin hiçbirini ilgilendirmez; yanlış seçeneklerin aynı ailede kayıtlı başka bir değeri
vardır; bölge kartında ülke puanlanmaz; 15 özellik `usable: false` (ülke kartında görünür, puanlanan
kartta yok). `sahne-ipuclari.json` elle küratörlüdür; üretim betiği depoya alınmadı, tutarlılığı
mantık testi denetler.

### Eğitim (Faz 3: direk ve yol çizgisi) — 4 Aralık 2026

Kullanıcı Faz 2'yi bitirince Faz 3'e geçilmesini söyledi; Faz 3 tamamlandı ve commit edildi.
`data/learning/sahne-ipuclari.json` şimdi 70 aile, 273 özellik (Faz 3: 24 aile, 117 özellik; 85 direk,
32 yol çizgisi) ve 352 bağlı gözlem kaydı içeriyor. `scene-draw.js` içine `pole` ve `road` çizim
türleri eklendi (toplam 17). `path.json` içindeki `sahne` birimi 10 ders oldu (seviye 6–10: direk
gövdesi, direk boyası ve etiketi, direk başlığı ve bölgeler, kenar çizgileri, orta çizgi ve yol
işaretleri). `npm test`: 31 mantık + 21 arayüz testi; `app/dist/index.html` 1,41 MB.
Üretim doğrulaması: 117 ders × 3 tohum = 2.565 kart, 0 sorun; sahne dersleri × 40 tohum = 4.040 kart,
0 sorun; 10 bulanıklık düşüşü (9 Kuzey Amerika, 1 Temeller renk dersi).

Bilerek yapılan seçimler: kaydın kendi uyarısı "ortak" ya da "tek başına ayırt edici değil" diyorsa
özellik `usable: false` oldu (13 özellik); uyarıda adı geçen ülkeler `also`/`contrasts` olarak işlendi;
direk etiketlerindeki harf ve rakamlar örnektir, yalnızca TEL TNB ve Q olduğu gibi yazılır. Artık 50
çekirdek ülkenin hepsinde puanlanabilir bir sahne özelliği var (Faz 2'de AR ve PH yoktu).
`/tmp/faz3/gen_scene3.mjs` üretim betiği depoya alınmadı; dosya elle küratörlüdür.

Sıradaki: Faz 4 (plaka varyantları, 90 ülke) — kullanıcı onayı bekliyor. Açık kalanlar: yayımlama hedefi,
Faz 4'te 36 genişletme ülkesinin yolu, kaynak bekleyen plaka ayrıntıları (URUN-TASARIMI §13).
Gerçek tarayıcıda görsel denetim yapılmadı (ortamda chromium yok); arayüz jsdom testleriyle doğrulandı,
117 yeni sahne şeması resvg ile resme çevrilip gözle denetlendi.

### Eğitim (Faz 4: varyantlar ve genişletme yolu) — uygulandı / doğrulandı

Faz 4 uygulaması mevcut çalışma dalındadır; Faz 1–3 commit'leri de aynı dalda duruyor.
Bu çalışmada push/yayımlama yapılmadı. `data/learning/trafik-yonu.json` 86 etkin ülkeyi (22 LHT / 64 RHT)
kapsar; `expansion-clusters.json` dokuz kümeyi ve 36 genişletme ülkesini taşır. `path.json`
29 birim / 174 ders içerir: 17 çekirdek küme, daima açık varyant birimi ve son çekirdek
kapısına bağlı dokuz genişletme kümesi. Seviye belirleme çekirdek kümelerde kalır.

`plate-model.js` varyantları ticari, eski ve özel gruplara ayırır, bağlam renklerini çizer ve
"bantsız" varyantlarda bandı gizler. 42 görünür varyant puanlanabilir; nadir varyantlar yalnızca
ülke kartında gösterilir. Varyant kartında ülke kodu/adı maskeli, renk ipuçları yumuşak ve
eleme yapmaz. `progress.js` açılma/tekrar/zayıf ülke yollarını 86 etkin ülkeye uyarladı;
ülke araması ve ülke kartı varyantları arayüzde vardır.

Son doğrulama: `npm test` 32 mantık + 22 arayüz testi; `npm run build` başarılı (1,42 MB).
Üç tohumla tüm ders kartları testten geçer; altı tohumda 36 genişletme ülkesinin tamamı hedef olur (en az 11 kez), 0 üretim sorunu;
40 tohum × 174 ders = 50.040 kartlık tam taramada da 0 sorun. Gerçek tarayıcı/Chromium
kontrolü mevcut değil. Kaynak bekleyen plaka ayrıntıları `URUN-TASARIMI.md`
§13/§17'de listelidir ve resmi kaynak gelmeden değiştirilmemelidir. Supabase bağlı olsa da
kullanılmayacak; vercel, google_docs, google_drive ve notion kapalı.

Bu oturumda `npm test` ve `npm run build` son kez çalıştırıldı. Kullanıcı istemedikçe bu
çalışma dalına push veya yayımlama yapma; kaynak bekleyen plaka ayrıntılarını resmî metin
gelmeden değiştirme.
