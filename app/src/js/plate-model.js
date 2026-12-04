// Şematik plaka modeli (DOM'dan bağımsız).
// Bir ülke profili + taraf (on/arka) -> çizim için gereken tüm bilgi.
// Çizim fotoğraf değildir; renk, şerit, biçim ve yazı düzenini gösteren bir şemadır.
// Seri karakterleri kurgusaldır; yalnızca biçim ve düzen anlatılır.

const SERIALS = {
  AR: ['AB 123 CD'],
  AT: ['S 123 AB'],
  AU: ['ABC-123'],
  BO: ['1234 ABC'],
  BR: ['ABC1D23'],
  BW: ['B 123 BCD'],
  CA: ['ABC-123'],
  CH: ['ZH 123456'],
  CL: ['ABCD-12'],
  CO: ['ABC 123'],
  CR: ['ABC-123'],
  DE: ['B MW 1234'],
  DK: ['AB 12 345'],
  DZ: ['02639-126-09'],
  EC: ['ABC-1234'],
  ES: ['1234 ABC'],
  FI: ['ABC-123'],
  FR: ['AA-123-AA'],
  GB: ['AB12 CDE'],
  GT: ['123ABC'],
  HK: ['AB 1234'],
  HR: ['ZG 123-AB'],
  HU: ['AA AB-123'],
  ID: ['B 1234 XYZ'],
  IE: ['241-D-1234'],
  IN: ['DL 01 AB 1234'],
  IT: ['AB 123 CD'],
  JP: ['さ 21-41'],
  KE: ['KDA 123A'],
  KH: ['2D-0888'],
  KR: ['123가 4567'],
  LK: ['ABC 1234'],
  LU: ['AB 1234'],
  MN: ['1234 УБА'],
  MX: ['ABC-123-A'],
  NG: ['ABC-123DE'],
  MY: ['WXY 1234'],
  NL: ['AB-123-C'],
  NO: ['AB 12345'],
  NZ: ['ABC-123'],
  PE: ['ABC-123'],
  PH: ['ABC 1234'],
  PT: ['AA-00-AA'],
  RU: ['А 123 ВС'],
  SE: ['ABC 12A'],
  SG: ['SGP 1234 A'],
  TH: ['กข 1234'],
  TR: ['34 ABC 123'],
  TW: ['ABC-1234'],
  UA: ['АА 1234 ВС'],
  US: ['ABC-1234'],
  UY: ['ABC 1234'],
  VE: ['AB123CD'],
  ZA: ['ABC 123'],
};

// Seri içinde arma bulunan ülkelerde armanın konumu (karakter dizini).
const SERIAL_SPLIT = { AT: 1, HR: 2, HU: 5 };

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

export function describePlate(profile, side) {
  const key = side === 'on' ? 'front' : 'rear';
  const priv = pickPrivate(profile.private[key]);
  const shape = profile.shape[key] === 'bilinmiyor' ? 'orta' : profile.shape[key];
  const exact = profile.shape.dims && profile.shape.dims[key];
  const dims = exact ? { w: exact[0], h: exact[1] } : DIMS[shape] || DIMS.orta;
  const band = profile.band || {};
  const cc = profile.cc || profile.name_en;
  const serialLines = SERIALS[cc] || ['ABC 123'];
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
    serialSplit,
    twoLine: serialLines.length > 1,
    trim: null,
  };
  const trim = profile.trim;
  if (trim && trim.where === 'ust_alt' && Array.isArray(trim.colors) && trim.colors.length) {
    out.trim = { where: 'ust_alt', colors: trim.colors, status: trim.status };
  }
  if (band.kind === 'ab' || band.kind === 'ulke_kodu') {
    out.band = { kind: band.kind, code: band.code || null, status: band.status };
  }
  const br = profile.band_right;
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
    };
  }
  return out;
}
