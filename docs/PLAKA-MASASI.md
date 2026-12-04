# Plaka Öğrenme Masası

Plaka ipuçlarını öğretmek için dikey kesit: ipucu katmanı, kanıt katmanı, akıl yürütme katmanı,
eleme masası, rehber, alıştırma ve ilerleme. Arayüz Türkçedir; çıktı tek dosyalık, çevrimdışı bir HTML'dir.

## Çalıştırma

```
npm install          # esbuild + jsdom
npm run build        # app/dist/index.html (yaklaşık 0,9 MB, dış kaynak yok)
npm test             # mantık testleri (19) + arayüz testleri (10, jsdom)
npm run lookalikes   # data/plates/lookalikes.json dosyasını matristen yeniden türetir
```

`app/dist/index.html` doğrudan tarayıcıda açılır; sunucu, ağ bağlantısı ya da hesap gerektirmez.
İlerleme yalnızca tarayıcının `localStorage` alanında tutulur (`plaka-masasi-v1`); dışa ve içe aktarılabilir.

## Kapsam

- 90 ülke profili: 50 çekirdek, 36 genişletme, 4 eksik veri (KP, JM, BB, MU — aday listesine katılmaz).
- 16 ipucu: arka/ön zemin ve yazı, ön-arka farkı, sol şerit, ülke kodu, üst bant, ülke adı, bölge adı,
  bölge kodu, arma, arka/ön biçim, ön plaka yokluğu, yazı.
- 93 kaynak: Vikipedi sayfalarının belirli sürümleri (`oldid` kalıcı bağlantıları), erişim 2026-12-03.
- 41 plaka gözlem kaydı ve bunların öğretim şemaları (fotoğraf değildir).
- 968 karıştırılabilir ülke çifti; her biri için en az bir ayırt etme testi.

## Katmanlar

| Katman | İçerik | Dosyalar |
| --- | --- | --- |
| İpucu | Gözlem soruları, değerler, durum ve güven sözlüğü, eleme politikası | `data/traits/plaka.json` |
| Kanıt | Ülke profilleri, kaynaklar, gözlem kayıtları, şemalar | `data/plates/*.json`, `data/observations.json`, `assets/diagrams/` |
| Akıl yürütme | Hücre matrisi, eleme motoru, çelişki denetimi, sonraki ipucu önerisi, drill üretimi | `app/src/js/traits.js`, `engine.js`, `drill-core.js` |

### Veri modeli

- `data/plates/profiles.json`: ülke başına `private` (ön/arka zemin ve yazı, `exhaustive`), `front_required`,
  `band` (tür, durum, kod, `variants`), `band_right`, `border`, `code_label`, `country_label`, `region_label`,
  `emblem` (`places`: `sol`, `sag`, `orta`, `ust_sol`; `label`), `region_code` (`region_code_certainty`,
  `region_code_status`, `region_code_note_tr`, `region_code_variants`), `side_code`, `serial_format`
  (`serial_prefix`, `serial_format_note_tr`), `shape` (`dims`), `scripts`, `scripts_secondary`, `slogan`,
  `special`, `legacy`, `notes_tr`, `sources`, `evidence`, `certainty`, `set`.
- `data/plates/sources.json`: `{id, title, url, type, independent_source_group, accessed_on}`.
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

1. **Eleme masası**: ipucu seçici, gözlem listesi, aday/elenen sayıları, çelişki uyarısı, sıradaki en ayırt edici
   ipucu önerisi, eleme tablosu (hücre başına gerekçe izi), satır ayrıntısında plaka şemaları, "Örnek vaka yükle"
   ve "Kendini dene" (doğrulama) modu.
2. **Rehber**: ipucu kartları (değer → ülkeler) ve ülke profilleri (plaka şeması, düzen, özel sınıflar, eski
   plakalar, gözlem kayıtları, kaynaklar, karıştırılabilir ülkeler).
3. **Alıştırma**: eleme drill'i (ızgara ülkelerini ipucu ipucu işaretleme, motor puanlar) ve ikili ayırt etme.
4. **İlerleme**: vaka sayısı, seri, ipucu bazında doğruluk, ülke ve çift istatistikleri; dışa/içe aktarma, sıfırlama.

## Fazlar

| Faz | İçerik | Durum |
| --- | --- | --- |
| 0 | Veri ve mantık: profiller, kaynaklar, ipucu sözlüğü, matris, eleme motoru, drill çekirdeği, testler | Tamam |
| 1 | Eleme masası: seçici, tablo, gerekçe izi, çelişki, sonraki ipucu, kapsam seçimi | Tamam |
| 2 | Rehber ve alıştırma: ipucu kartları, ülke profilleri, plaka şemaları, iki drill türü | Tamam |
| 3 | Doğrulama, ilerleme ve tek dosya: kendini dene, localStorage, dışa/içe aktarma, çevrimdışı derleme, jsdom testleri | Tamam |

## Bilinen sınırlar

- Tek kaynak grubu (Vikipedi); alan bazında güven değerlendirmesi proje yargısıdır.
- Bölge kodu 16. ipuçtur. Seri biçimi ipucu değildir: profilde `serial_format` alanında belgelenir, şemadaki
  kurgusal seri bu biçimden üretilir ve karıştırılabilir çiftlerde ayırt etme testi olarak kullanılır.
  Seri biçimi doğrulanmamış ülkeler (KP, UG, JM, MU) şemada "ABC 123" yer tutucusuyla çizilir.
- Şemalar öğretim amaçlıdır; seri karakterleri kurgusaldır ve fotoğraf değildir.
- Bölge kodu güveni: kaynak metninde açıkça belirtilen ülkeler yüksek, diğerleri orta güvendir; orta güvenli
  "asla" hücreleri eleme yapmaz, yalnızca "doğrulanmalı" işaretler.
- Açık veri soruları: PE ölçü çelişkisi, CR ölçü çelişkisi, CO ölçü bilgisi, AU ön plaka zorunluluğu, KR güncel
  ticari renk, MY diplomatik renkleri, NG yazı rengi (kaynaklar çelişiyor), GT zemindeki yeşilimsi iz,
  UG seri biçimi.
