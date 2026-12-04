// Şematik plaka modeli (DOM'dan bağımsız).
// Bir ülke profili + taraf (on/arka) -> çizim için gereken tüm bilgi.
// Çizim fotoğraf değildir; renk, şerit, biçim ve yazı düzenini gösteren bir şemadır.
// Seri karakterleri kurgusaldır: ülkenin belgelenmiş seri biçimi (profile.serial_format) bir şablon olarak
// kullanılır; harf ve rakam yuvaları ülkeye özgü sabit bir sırayla doldurulur, ayırıcılar korunur.
const LATIN = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const CYRILLIC = 'АВЕКМНОРСТУХ';
const DIGITS = '123456789';
const FALLBACK_SERIAL = 'ABC 123';

function seedOf(cc) {
  let s = 0;
  for (const ch of String(cc)) s = (s * 31 + ch.charCodeAt(0)) % 9973;
  return s;
}

export function fictionalSerial(cc, format) {
  // Doğrusal karıştırıcı: aynı ülke için her zaman aynı, ardışık yuvalarda tekrarlanmayan dizi.
  let d = seedOf(cc) % DIGITS.length;
  // Harf dizisi 23 modunda sabit noktası olan 5'e (F) düşmesin: FFF gibi tekrarlar oluşmasın.
  let l = seedOf(cc) % (LATIN.length - 1);
  if (l >= 5) l += 1;
  let c = seedOf(cc) % CYRILLIC.length;
  let out = '';
  for (const ch of String(format)) {
    if (ch >= '0' && ch <= '9') {
      out += DIGITS[d];
      d = (d * 4 + 5) % DIGITS.length;
    } else if (/[A-Za-z]/.test(ch)) {
      out += LATIN[l];
      l = (l * 5 + 3) % LATIN.length;
    } else if (/[\u0400-\u04FF]/.test(ch)) {
      out += CYRILLIC[c];
      c = (c * 5 + 1) % CYRILLIC.length;
    } else {
      out += ch;
    }
  }
  return out;
}

// Seri içinde arma bulunan ülkelerde armanın konumu (şablon karakter dizini).
const SERIAL_SPLIT = { AT: 1, HR: 2, HU: 5, ME: 2, MK: 2, RS: 2 };

const DIMS = {
  uzun: { w: 520, h: 110 },
  orta: { w: 390, h: 130 },
  kısa: { w: 305, h: 152 },
};

const SHAPE_LABEL = { uzun: 'uzun boy', orta: 'orta boy', kısa: 'kısa boy' };

function pickPrivate(entries) {
  let best = null;
  for (const e of entries || []) {
    if (!best || (e.status === 'always' && best.status !== 'always')) best = e;
  }
  return best || { bg: 'beyaz', fg: 'siyah', status: 'unknown' };
}

const STRONG = new Set(['always', 'usually']);

// ---------- varyant plakalar (özel araç sınıfları ve eski plakalar) ----------

export const VARIANT_STATUS_TR = { always: 'her zaman', usually: 'genellikle', sometimes: 'bazen', rare: 'nadir' };
const COMMERCIAL_CLASSES = new Set(['ticari', 'taksi', 'taksi_otobus', 'kamyon_otobus', 'minibus', 'kiralik']);

function sideMatches(entrySide, side) {
  return !entrySide || entrySide === 'ikisi' || entrySide === side;
}

// Profildeki, zemini ve yazı rengi ayrı verilmiş varyantlar. Şerit/etiket rengi veren (kind="serit")
// ya da renk vermeyen girdiler çizilemez; listelenmez. classLabel verilmezse sınıf adı olduğu gibi kullanılır.
export function plateVariants(profile, classLabel = (c) => c) {
  const out = [];
  const add = (v) => out.push({
    cc: profile.cc,
    band: null,
    evidence: [],
    ...v,
    // "Nadir" varyantlar yalnızca öğretimde gösterilir; puanlanan kartta kullanılmaz.
    scored: v.status !== 'rare',
    group: v.kind === 'legacy' ? 'eski' : COMMERCIAL_CLASSES.has(v.class) ? 'ticari' : 'ozel',
  });
  (profile.special || []).forEach((s, i) => {
    if (s.kind === 'serit' || !s.bg || !s.fg) return;
    add({
      id: `special:${i}`,
      kind: 'special',
      class: s.class,
      label_tr: classLabel(s.class),
      bg: s.bg,
      fg: s.fg,
      status: s.status,
      side: s.side || 'ikisi',
      note_tr: s.note_tr || null,
      band: s.band || null,
      evidence: s.evidence || [],
    });
  });
  (profile.legacy || []).forEach((l, i) => {
    if (!l.bg || !l.fg) return;
    add({
      id: `legacy:${i}`,
      kind: 'legacy',
      class: null,
      label_tr: l.what_tr,
      bg: l.bg,
      fg: l.fg,
      status: l.status,
      side: l.side || 'ikisi',
      note_tr: l.what_tr,
      band: l.band || null,
      evidence: l.evidence || [],
    });
  });
  return out;
}

// Bu ülkenin bir tarafında, verilen zemin/yazı rengi özel araçta ya da bir varyant bağlamında görülüyor mu?
export function profileHasColours(profile, side, bg, fg) {
  const key = side === 'on' ? 'front' : 'rear';
  if ((profile.private[key] || []).some((e) => e.bg === bg && e.fg === fg)) return true;
  const list = [...(profile.special || []).filter((s) => s.kind !== 'serit'), ...(profile.legacy || [])];
  return list.some((e) => e.bg === bg && e.fg === fg && sideMatches(e.side, side));
}

// variant: plateVariants() çıktısındaki bir kayıt (ya da null). Varyant o tarafa uygulanmıyorsa
// (ör. yalnız arka plakaya ait eski plaka, ön plakada) o tarafın olağan modeli döner.
export function describePlate(profile, side, variant = null) {
  const key = side === 'on' ? 'front' : 'rear';
  const vApplies = Boolean(variant) && sideMatches(variant.side, side);
  const priv = vApplies
    ? { bg: variant.bg, fg: variant.fg, status: variant.status, note_tr: variant.note_tr }
    : pickPrivate(profile.private[key]);
  const shape = profile.shape[key] === 'bilinmiyor' ? 'orta' : profile.shape[key];
  const exact = profile.shape.dims && profile.shape.dims[key];
  const dims = exact ? { w: exact[0], h: exact[1] } : DIMS[shape] || DIMS.orta;
  // Notu "şeritsiz" diyen varyantta sol şerit ve sağ şerit çizilmez.
  const noBand = vApplies && variant.band === 'yok';
  const band = noBand ? {} : profile.band || {};
  const cc = profile.cc || profile.name_en;
  const serialFormat = profile.serial_format || null;
  // Bazı ülkelerde baştaki harf sabittir (ör. Guatemala: P = binek araç); şablonun geri kalanı kurgusal doldurulur.
  const prefix = serialFormat && profile.serial_prefix ? String(profile.serial_prefix) : '';
  const serial = serialFormat ? prefix + fictionalSerial(cc, serialFormat.slice(prefix.length)) : FALLBACK_SERIAL;
  const serialLines = [serial];
  const serialSplit = SERIAL_SPLIT[cc] ?? null;
  const out = {
    cc,
    side,
    shape,
    widthMm: dims.w,
    heightMm: dims.h,
    sizeLabel: exact ? `${dims.w}×${dims.h} mm` : `${SHAPE_LABEL[shape] || shape} (≈${dims.w}×${dims.h} mm)`,
    bg: priv.bg,
    fg: priv.fg,
    status: priv.status,
    note_tr: priv.note_tr,
    band: { kind: 'yok', code: null, status: null },
    bandRight: null,
    topBand: null,
    countryText: null,
    countryWhere: null,
    regionText: null,
    regionWhere: null,
    regionStrong: false,
    regionVariable: false,
    slogan: null,
    emblem: null,
    serial: serialLines[0],
    serialLines,
    serialFormat,
    serialSplit,
    twoLine: serialLines.length > 1,
    trim: null,
    scripts: profile.scripts || [],
  };
  const trim = profile.trim;
  if (trim && trim.where === 'ust_alt' && Array.isArray(trim.colors) && trim.colors.length) {
    out.trim = { where: 'ust_alt', colors: trim.colors, status: trim.status };
  }
  if (band.kind === 'ab' || band.kind === 'ulke_kodu') {
    out.band = { kind: band.kind, code: band.code || null, status: band.status };
  }
  const br = noBand ? null : profile.band_right;
  if (br && br.kind && br.kind !== 'yok') {
    out.bandRight = {
      kind: br.kind,
      color: br.color || 'mavi',
      status: br.status,
      text: br.text || null,
      code: br.code || null,
    };
  }
  if (band.kind === 'mercosur') {
    out.topBand = { text: profile.country_label.text || '', status: band.status };
  }
  const cl = profile.country_label;
  if (!['yok', 'bilinmiyor'].includes(cl.where) && cl.text) {
    out.countryText = cl.text;
    out.countryWhere = cl.where;
  }
  const rl = profile.region_label;
  if (['ust', 'alt', 'ust_alt', 'sol', 'sag', 'degisken'].includes(rl.where)) {
    const strong = STRONG.has(rl.status);
    out.regionText = rl.text || (rl.where === 'sag' ? 'GP' : 'BÖLGE');
    out.regionWhere = rl.where === 'degisken' ? 'alt' : rl.where;
    out.regionStrong = strong;
    out.regionVariable = rl.where === 'degisken';
    if (strong && (rl.where === 'ust' || rl.where === 'ust_alt')) out.twoLine = true;
  }
  if (profile.slogan && profile.slogan.text) out.slogan = profile.slogan.text;
  const em = profile.emblem;
  const sideOk = !em.side || em.side === 'ikisi' || (em.side === 'on' && side === 'on') || (em.side === 'arka' && side === 'arka');
  if (sideOk && (em.kind === 'arma' || em.kind === 'sembol' || em.kind === 'bayrak')) {
    // Şeritte yalnız bayrak (varsayılan) ya da profilde açıkça belirtilmişse arma / simge çizilir.
    const bandOk = band.kind === 'ulke_kodu' || band.kind === 'ab';
    const inBand = bandOk && (em.in_band !== undefined ? em.in_band : em.kind === 'bayrak');
    const inBox = Boolean(out.bandRight) && (em.in_box !== undefined ? em.in_box : out.bandRight.kind === 'bolge_kodu' && em.kind === 'bayrak');
    out.emblem = {
      kind: em.kind,
      status: em.status,
      inBand,
      inBox,
      places: em.places || ['sol'],
      label: em.label || null,
    };
  }
  const sc = profile.side_code;
  if (sc && sc.text) out.sideCode = { text: sc.text, status: sc.status };
  // Varyant bağlamı: çizimde görünen renklerin hangi sınıfa/eski plakaya ait olduğu.
  out.variant = vApplies
    ? { id: variant.id, kind: variant.kind, label_tr: variant.label_tr, status: variant.status, note_tr: variant.note_tr || null, side: variant.side }
    : null;

  // Çizimde gerçekten görünen etiketlerin özeti. renderPlate ile aynı koşullardan türetilir;
  // egzersiz üreticileri "ayrı bir bölge etiketi var mı?" sorusunu bununla yanıtlar.
  const labelWhere = profile.region_label ? profile.region_label.where : null;
  const freeEmblem = out.emblem && !out.emblem.inBand && !out.emblem.inBox ? out.emblem : null;
  const regionDrawn = Boolean(out.regionText) && (out.regionStrong || out.regionVariable);
  let regionMode = 'none';
  if (regionDrawn) {
    if (out.bandRight) regionMode = 'band';
    else if (labelWhere !== 'sol' && labelWhere !== 'sag') regionMode = 'separate';
    else if (freeEmblem && freeEmblem.places.includes(labelWhere)) regionMode = 'block';
    else regionMode = 'tail';
  }
  const emblemLabel = freeEmblem && freeEmblem.label && freeEmblem.places.includes('sol') ? freeEmblem.label : null;
  let countryMode = 'none';
  if (out.topBand) countryMode = 'topband';
  else if (out.countryText && ['ust', 'ust_alt', 'alt'].includes(out.countryWhere)) countryMode = 'separate';
  else if (out.countryText && out.countryWhere === 'sol' && out.band.kind !== 'yok') countryMode = 'band';
  else if (out.countryText && out.countryWhere === 'sol' && emblemLabel) countryMode = 'block';
  // Doğrudan okunan metinler: şeritteki ülke kodu ve plakada yazan ülke adı.
  const reads = [];
  if (out.band.code) reads.push({ kind: 'kod', text: out.band.code, place: 'band' });
  if (out.topBand && out.topBand.text) reads.push({ kind: 'ulke_adi', text: out.topBand.text, place: 'topband' });
  else if (countryMode === 'separate' || countryMode === 'band') reads.push({ kind: 'ulke_adi', text: out.countryText, place: countryMode === 'band' ? 'band' : 'country' });
  else if (countryMode === 'block') reads.push({ kind: 'ulke_adi', text: out.countryText, place: 'block' });
  else if (emblemLabel) reads.push({ kind: emblemLabel.length <= 3 ? 'kod' : 'ulke_adi', text: emblemLabel, place: 'block' });
  out.labels = {
    region: regionMode,
    country: countryMode,
    countryDrawn: countryMode !== 'none',
    emblemLabel,
    slogan: Boolean(out.slogan),
    bandRight: out.bandRight ? out.bandRight.kind : null,
  };
  out.reads = reads;
  return out;
}
