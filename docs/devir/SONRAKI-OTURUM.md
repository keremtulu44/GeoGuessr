# Sonraki oturuma bağlam

Çalışan teslim sürümü 0.4. README ve docs/QUALITY.md önce okunmalı. 50 × 20 = 1000 ülke gözlemi, 1000 şema, 14 ortak güneş şeması, 18 lisanslı fotoğraf ve 3 lisanslı levha çizimi. Öğrenme HTML'i internet gerektirmez. Ana doğruluk kaynağı data/observations.json, görseller için data/visuals.json. Çekirdek 355 kayıt ve yeni 645 kaydın doğrulama alanlarını birbirine karıştırma. Gözlem sayısına ders, soru veya rota ekleme. Fotoğraf kapsamını %100 diye sunma. Her ülke 20 diye konu derinliği eşit iddia etme. Video ve bağımsız çok-kaynak doğrulama eksik. GitHub'a gönderim/Supabase yazımı yapılmadı.

Veri düzenleme sonrası scripts/build_viewer.py ile HTML yenilenir; scripts/test_release.py teknik kontrolü çalıştırır. İkinci kaynak doğrulama veya gerçek sahne fotoğraflarıyla genişletme yapılırken lisansları koru; GeoGuessr/Street View ekran görüntülerini pakete ekleme. category-country-index.json tüm 1000 kaydı kapsar, eski feature-country.json ise küratörlü alt kümedir.

## Plaka Öğrenme Masası (yeni)

Plaka dikey kesiti `docs/PLAKA-MASASI.md` içinde anlatılıyor. Kaynak: `app/src/` (şablon, CSS, JS modülleri), veri: `data/plates/`, `data/traits/plaka.json`. `npm run build` tek dosyalık `app/dist/index.html` üretir; `npm test` mantık (19) ve arayüz (10, jsdom) testlerini çalıştırır. İpucu sayısı 16'dır (bölge kodu eklendi); seri biçimi ipucu değil, profil alanıdır. `data/plates/lookalikes.json` türetilmiş dosyadır: `npm run lookalikes` ile yeniden üretilir, elle yazılan ayırt etme testleri `data/plates/lookalike-notes.json` içinde durur. İlerleme localStorage'dadır; Supabase'e yazım yoktur. Eski görüntüleyiciye (scripts/build_viewer.py, scripts/test_release.py) dokunulmadı.
