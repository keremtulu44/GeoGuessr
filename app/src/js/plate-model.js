// Şematik plaka modeli (DOM'dan bağımsız).
// Bir ülke profili + taraf (on/arka) -> çizim için gereken tüm bilgi.
// Çizim fotoğraf değildir; renk, şerit, biçim ve yazı düzenini gösteren bir şemadır.
// Seri karakterleri kurgusaldır; yalnızca biçim ve düzen anlatılır.

const SERIALS = {
  AR: ['AB 123 CD'],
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
  ID: ['B 1234 XYZ'],
  IE: ['241-D-1234'],
  IN: ['DL 01 AB 1234'],
  IT: ['AB 123 CD'],
  JP: ['500', 'さ 21-41'],
  KE: ['KDA 123A'],
  KH: ['2D-0888'],
  KR: ['123가 4567'],
  LK: ['WP ABC 1234'],
  LU: ['AB 1234'],
  MN: ['1234 УБА'],
  MX: ['ABC-123-A'],
  MY: ['WXY 1234'],
  NL: ['AB-123-C'],
  NO: ['AB 12345'],
  NZ: ['ABC-123'],
  PE: ['ABC-123'],
  PH: ['ABC 1234'],
  PT: ['AA-00-AA'],
  RU: ['А 123 ВС 77'],
  SE: ['ABC 12A'],
  SG: ['SGP 1234 A'],
  TH: ['กข 1234'],
  TR: ['34 ABC 123'],
  TW: ['ABC-1234'],
  UA: ['АА 1234 ВС'],
  US: ['ABC-1234'],
  UY: ['ABC 1234'],
  VE: ['AB123CD'],
  ZA: ['ABC 123 GP'],
};

const DIMS = {
  uzun: { w: 520, h: 110 },
  orta: { w: 390, h: 130 },
  kısa: { w: 305, h: 152 },
};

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
  const dims = DIMS[shape] || DIMS.orta;
  const band = profile.band || {};
  const cc = profile.cc || profile.name_en;
  const serialLines = SERIALS[cc] || ['ABC 123'];
  const out = {
    cc,
    side,
    shape,
    widthMm: dims.w,
    heightMm: dims.h,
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
    slogan: null,
    emblem: null,
    serial: serialLines[0],
    serialLines,
    twoLine: serialLines.length > 1,
  };
  if (band.kind === 'ab' || band.kind === 'ulke_kodu') {
    out.band = { kind: band.kind, code: band.code || null, status: band.status };
  }
  const br = profile.band_right;
  if (br && br.kind && br.kind !== 'yok') out.bandRight = { kind: br.kind, color: br.color || 'mavi', status: br.status };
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
    out.regionText = rl.text || (rl.where === 'sag' ? 'GP' : 'BÖLGE');
    out.regionWhere = rl.where === 'degisken' ? 'alt' : rl.where;
    out.regionStrong = STRONG.has(rl.status) && rl.where !== 'degisken';
    if (rl.where === 'ust' || rl.where === 'ust_alt') out.twoLine = true;
  }
  if (profile.slogan && profile.slogan.text) out.slogan = profile.slogan.text;
  const em = profile.emblem;
  if (em.kind === 'arma' || em.kind === 'sembol') {
    out.emblem = { kind: em.kind, status: em.status, inBand: false };
  } else if (em.kind === 'bayrak') {
    out.emblem = { kind: 'bayrak', status: em.status, inBand: band.kind === 'ulke_kodu' || band.kind === 'ab' };
  }
  return out;
}
