# Plaka Öğrenme Masası

Plaka ipuçlarını öğretmek için dikey kesit: ipucu katmanı, kanıt katmanı, akıl yürütme katmanı,
eleme masası, rehber, alıştırma ve ilerleme. Arayüz Türkçedir; çıktı tek dosyalık, çevrimdışı bir HTML'dir.

## Çalıştırma

```
npm install          # esbuild + jsdom
npm run build        # app/dist/index.html (yaklaşık 1,2 MB, dış kaynak yok)
npm test             # mantık testleri (32) + arayüz testleri (22, jsdom)
npm run lookalikes   # data/plates/lookalikes.json dosyasını matristen yeniden türetir
```

`app/dist/index.html` doğrudan tarayıcıda açılır; sunucu, ağ bağlantısı ya da hesap gerektirmez.
İlerleme yalnızca tarayıcının `localStorage` alanında tutulur (`plaka-masasi-v1`); dışa ve içe aktarılabilir.

## Kapsam

- 90 ülke profili: 50 çekirdek, 36 genişletme, 4 eksik veri (KP, JM, BB, MU — aday listesine katılmaz).
- 16 ipucu: arka/ön zemin ve yazı, ön-arka farkı, sol şerit, ülke kodu, üst bant, ülke adı, bölge adı,
  bölge kodu, arma, arka/ön biçim, ön plaka yokluğu, yazı.
- 106 kaynak: 93 Vikipedi sayfasının belirli sürümü (`oldid` kalıcı bağlantıları) ve 13 resmî kurum / mevzuat
  kaynağı (AB EUR-Lex, Litvanya Regitra, Hong Kong Ulaştırma Dairesi, legislation.gov.uk, İspanya BOE,
  Légifrance, Japonya Ulaştırma Bakanlığı, Odisha Ulaştırma Dairesi, NSW Hükümeti, Resmî Gazete ×2,
  Kolombiya Senatosu, NZ Transport Agency); erişim 2026-12-03. 35 ülkenin ikinci bir bağımsız kaynak grubu vardır.
- 41 plaka gözlem kaydı ve bunların öğretim şemaları (fotoğraf değildir).
- 970 karıştırılabilir ülke çifti; her biri için en az bir ayırt etme testi.

## Katmanlar

| Katman | İçerik | Dosyalar |
| --- | --- | --- |
| İpucu | Gözlem soruları, değerler, durum ve güven sözlüğü, eleme politikası | `data/traits/plaka.json` |
| Kanıt | Ülke profilleri, kaynaklar, gözlem kayıtları, şemalar | `data/plates/*.json`, `data/observations.json`, `assets/diagrams/` |
| Akıl yürütme | Hücre matrisi, eleme motoru, çelişki denetimi, sonraki ipucu önerisi, drill üretimi | `app/src/js/traits.js`, `engine.js`, `drill-core.js` |

### Veri modeli

- `data/plates/profiles.json`: ülke başına `private` (ön/arka zemin ve yazı, `exhaustive`), `front_required`
  (`always`, `usually`, `sometimes`, `unknown`; `front_required_certainty`),
  `band` (tür, durum, kod, `variants`), `band_right`, `border`, `code_label`, `country_label`, `region_label`,
  `emblem` (`places`: `sol`, `sag`, `orta`, `ust_sol`; `label`), `region_code` (`region_code_certainty`,
  `region_code_status`, `region_code_note_tr`, `region_code_variants`), `side_code`, `serial_format`
  (`serial_prefix`, `serial_format_note_tr`), `shape` (`dims`), `scripts`, `scripts_secondary`, `slogan`,
  `special`, `legacy`, `notes_tr`, `sources`, `source_notes` (kaynak başına neyi doğruladığı), `evidence`,
  `certainty`, `set`.
- `data/plates/sources.json`: `{id, title, url, type, independent_source_group, accessed_on}`; `type`:
  `encyclopedia` (Vikipedi), `legislation` (mevzuat), `official` (resmî kurum sayfası).
- `data/plates/lookalike-notes.json`: elle yazılmış ayırt etme testleri (anahtar: `AR-BR`).
- `data/plates/lookalikes.json`: matristen türetilmiş çiftler (`similarity`, `discriminators`, `direct_reads`,
  `serial_read`, `test_shown_tr`). Türetilmiş dosyadır; elle notlar ayrı dosyada durur ve yeniden üretimde korunur.

### Eleme kuralları

- Yalnızca `asla` + yüksek güven hücreleri ülkeyi eler.
- `Asla` + orta güven ülkeyi elemez; "doğrulanmalı" olarak işaretler.
- `Bilinmiyor` hiçbir zaman eleme nedeni değildir.
- Özel araçta `asla` olan ama ticari, taksi, eski plaka gibi başka bağlamda görülen değerler ülkeyi elemez;
  çelişki olarak gösterilir.
- Bölge kodu ipucunda eski plaka bağlamı (ör. İspanya 2000 öncesi, Arnavutluk 2011 öncesi) "asla" hücresini
  yumuşatır; ülke elenmez.
- Gözlemler birlikte hiçbir ülkede görülmüyorsa çelişki uyarısı verilir ve çelişen çiftler gösterilir.

## Arayüz

1. **Eğitim** (varsayılan sekme): öğrenme yolu (29 birim / 174 ders: Temeller, sahne, 17 çekirdek küme, varyantlar, 9 genişletme kümesi), ders akışı
   (sahne kartı, gerekçeli geri bildirim, yanlış sorunun ders sonunda tekrarlanması), ustalık (güç, taç, çatlak,
   tekrar kuyruğu), zayıf ülke modu ve isteğe bağlı seviye belirleme testi. Tasarım: `docs/URUN-TASARIMI.md`.
2. **Eleme masası**: ipucu seçici, gözlem listesi, aday/elenen sayıları, çelişki uyarısı, sıradaki en ayırt edici
   ipucu önerisi, eleme tablosu (hücre başına gerekçe izi), satır ayrıntısında plaka şemaları, "Örnek vaka yükle"
   ve "Kendini dene" (doğrulama) modu.
3. **Rehber**: ipucu kartları (değer → ülkeler) ve ülke profilleri (plaka şeması, düzen, özel sınıflar, eski
   plakalar, gözlem kayıtları, kaynaklar, karıştırılabilir ülkeler).
4. **Alıştırma**: eleme drill'i (ızgara ülkelerini ipucu ipucu işaretleme, motor puanlar) ve ikili ayırt etme.
5. **İlerleme**: vaka sayısı, seri, ipucu bazında doğruluk, ülke ve çift istatistikleri; dışa/içe aktarma, sıfırlama.

### Eğitim modülleri

| Dosya | İçerik |
| --- | --- |
| `app/src/js/trainer/core.js` | Tohumlu rastgelelik, karıştırma, Türkçe küçük harf |
| `app/src/js/trainer/env.js` | Veri erişimi: birimler, dersler, komşular, çiftler, plaka modelleri, trafik yönü |
| `app/src/js/trainer/cues.js` | Bulanıklık ve maskeye göre görünen ipuçları, eleme sonucu, gerekçe tablosu |
| `app/src/js/trainer/vehicle.js` | Araç kutusu şeması (trafik yönü; ülkeye özgü işaret içermez) |
| `app/src/js/trainer/generate.js` | Kart ve ders üretimi, doğrulama (`solveCard`, `checkCard`) |
| `app/src/js/trainer/progress.js` | Ustalık, XP, günlük seri, haftalık hedef, açılma kuralı, tekrar kuyruğu |
| `app/src/js/trainer/placement.js` | 24 soruluk uyarlamalı seviye belirleme testi |
| `app/src/js/ui/trainer.js` | Eğitim sekmesinin arayüzü |
| `data/learning/` | Yol (`path.json`), kümeler, rotalar, trafik yönü (`trafik-yonu.json`) |

## Fazlar

| Faz | İçerik | Durum |
| --- | --- | --- |
| 0 | Veri ve mantık: profiller, kaynaklar, ipucu sözlüğü, matris, eleme motoru, drill çekirdeği, testler | Tamam |
| 1 | Eleme masası: seçici, tablo, gerekçe izi, çelişki, sonraki ipucu, kapsam seçimi | Tamam |
| 2 | Rehber ve alıştırma: ipucu kartları, ülke profilleri, plaka şemaları, iki drill türü | Tamam |
| 3 | Doğrulama, ilerleme ve tek dosya: kendini dene, localStorage, dışa/içe aktarma, çevrimdışı derleme, jsdom testleri | Tamam |
| 4 | Varyant öğretimi, 86 etkin ülke, 36 genişletme ülkesi ve dokuz genişletme kümesi | Uygulandı ve test edildi |

## Eğitim Faz 4

Öğrenme yolu 29 birim ve 174 derstir. Seviye belirleme testi 17 çekirdek kümeyle sınırlıdır;
9 genişletme kümesi son çekirdek kapısına bağlıdır. Varyant biriminin ilk dersi her zaman
açıktır ve küme birimlerini kapılamaz. Etkin havuz 86 ülke (50 çekirdek + 36 genişletme);
4 eksik profili aday havuzuna girmez. Ticari/taksi, eski, elektrikli ve özel plaka varyantları
ülke kartında çizilir. Nadir varyantlar gösterilir ancak puanlanan kartta kullanılmaz; varyant
renkleri tek başına eleme ipucu değildir. Öğrenme ve UI ilerlemesi localStorage'dadır;
Supabase eşitlemesi yapılmaz. Ayrıntılar `docs/URUN-TASARIMI.md` §3 ve §17'dedir.

## Bilinen sınırlar

- İkinci kaynak grubu 35 ülkeyi kapsar: 27 AB ülkesinde EUR-Lex yalnız sol şeridi doğrular; renk, ölçü, ön plaka
  ve seri için ülke bazında resmî kaynak LT, GB, ES, FR, HK, JP, IN, AU, TR, CO ve NZ profillerine bağlanmıştır.
  Kalan 55 ülke yalnız Vikipedi'ye dayanır; alan bazında güven değerlendirmesi proje yargısıdır.
- Bölge kodu 16. ipuçtur. Seri biçimi ipucu değildir: profilde `serial_format` alanında belgelenir, şemadaki
  kurgusal seri bu biçimden üretilir ve karıştırılabilir çiftlerde ayırt etme testi olarak kullanılır.
  Seri biçimi doğrulanmamış ülkeler (KP, UG, JM, MU) şemada "ABC 123" yer tutucusuyla çizilir.
- Şemalar öğretim amaçlıdır; seri karakterleri kurgusaldır ve fotoğraf değildir.
- Bölge kodu güveni: kaynak metninde açıkça belirtilen ülkeler yüksek, diğerleri orta güvendir; orta güvenli
  "asla" hücreleri eleme yapmaz, yalnızca "doğrulanmalı" işaretler.
- Açık veri soruları: PE ölçü çelişkisi, CR ölçü çelişkisi, CO ölçü ve renk bilgisi (kanun rengi belirlemez),
  AU ön plaka zorunluluğu (yalnız NSW doğrulandı), ID ölçü çelişkisi (460×135 mm Vikipedi; 430×135 mm polis
  sayfası, sayfa açılamadı), TR 2025 sonrası plaka hükümleri (Karayolları Trafik Yönetmeliği'nin plaka
  maddeleri yürürlükten kaldırıldı; renk ve ölçü 2018 tarihli Satış, Devir ve Tescil Yönetmeliği'nden alındı),
  JP ve FR ölçüleri (resmî metinlerde bulunamadı), KR güncel ticari renk, MY diplomatik renkleri, NG yazı
  rengi (kaynaklar çelişiyor), GT zemindeki yeşilimsi iz, UY 2016 öncesi zemin, ZW renkleri, UG seri biçimi.
