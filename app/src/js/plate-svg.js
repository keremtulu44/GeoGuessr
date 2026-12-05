// Şematik plaka çizimi (SVG). plate-model.js çıktısını alır, çizer.
// Çizim fotoğraf değildir: renk, şerit, biçim ve yazı düzenini gösteren bir şemadır.
//
// options.blur:
//   'net'  : her şey okunur
//   'yari' : seri bulanık; renk, şerit, ülke kodu, ülke/bölge adı, arma ve biçim okunur
//   'tam'  : bütün yazılar bulanık; renk, şerit varlığı, arma silueti ve biçim okunur
// options.mask: gizlenen doğrudan okumalar ('kod', 'ulke_adi'). Şerit, bant ve etiket alanı kalır;
// yalnızca cevabı doğrudan söyleyen metin çizilmez.

import { s } from './dom.js';

let uid = 0;

const INK = '#222b30';
const BAND_BLUE = '#1f4fa3';
const RAINBOW = ['#f3c81f', '#1f8a4c', '#1f4fa3', '#c62828'];
const STRONG = new Set(['always', 'usually']);
// İsteğe bağlı ya da seyrek görülen öğeler soluk çizilir.
const strongOpacity = (status) => (!status || STRONG.has(status) ? 1 : 0.4);

function fillFor(name, palette, fallback) {
  if (name === 'renkli') return fallback;
  return (palette && palette[name]) || fallback;
}

// Metin genişliği kaba tahmini (ölçüm gerektirmez). Kalın büyük harf ve rakam 0,75 em;
// Hangul, CJK ve Tay yazıları yaklaşık 1 em genişliğindedir.
function textEm(text) {
  let em = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0);
    const wide = (c >= 0x0e00 && c <= 0x0e7f) || (c >= 0x1100 && c <= 0x11ff) || (c >= 0x2e80 && c <= 0xa4cf)
      || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xff00 && c <= 0xff60);
    em += wide ? 1 : 0.75;
  }
  return em;
}

function fitFont(text, maxWidth, wanted, min = 8) {
  const em = textEm(text);
  if (!em) return wanted;
  return Math.max(min, Math.min(wanted, maxWidth / em));
}

// Küçük bayrak simgesi: direk + dikdörtgen bez. Renk iddia etmez.
function flag(x, y, w, hgt, colour, fill = 'none', line = colour) {
  const pole = Math.max(1.4, w * 0.07);
  const bodyH = hgt * 0.68;
  return s('g', { class: 'flag' },
    s('rect', { x, y, width: pole, height: hgt, fill: colour }),
    s('rect', { x: x + pole, y, width: w - pole, height: bodyH, fill, stroke: colour, 'stroke-width': Math.max(1.2, w * 0.05) }),
    s('line', { x1: x + pole, y1: y + bodyH / 2, x2: x + w, y2: y + bodyH / 2, stroke: line, 'stroke-width': Math.max(0.8, w * 0.035), opacity: 0.6 }),
  );
}

// Arma / simge yer tutucusu: kalkan ve yıldız.
function shield(cx, cy, size, colour) {
  const r = size / 2;
  return s('g', { class: 'shield', opacity: 0.85 },
    s('path', {
      d: `M${cx - r} ${cy - r} H${cx + r} V${cy} Q${cx + r} ${cy + r * 1.25} ${cx} ${cy + r * 1.6} Q${cx - r} ${cy + r * 1.25} ${cx - r} ${cy} Z`,
      fill: 'none',
      stroke: colour,
      'stroke-width': Math.max(1.5, size * 0.09),
    }),
    s('path', {
      d: `M${cx} ${cy - r * 0.55} L${cx + r * 0.22} ${cy - r * 0.05} L${cx - r * 0.22} ${cy - r * 0.05} Z`,
      fill: colour,
    }),
  );
}

function emblemNode(kind, cx, cy, size, colour) {
  return kind === 'bayrak'
    ? flag(cx - size * 0.4, cy - size * 0.45, size * 0.8, size * 0.9, colour)
    : shield(cx, cy, size, colour);
}

export function renderPlate(model, palette, options = {}) {
  const blur = options.blur || 'net';
  const mask = new Set(options.mask || []);
  const pad = 14;
  const w = model.widthMm;
  const hgt = model.heightMm;
  const bg = fillFor(model.bg, palette, '#f6f6f2');
  const fg = fillFor(model.fg, palette, '#16181b');
  const x0 = pad;
  const y0 = pad;
  const svg = s('svg', {
    viewBox: `0 0 ${w + pad * 2} ${hgt + pad * 2}`,
    class: 'plate-svg',
    role: 'img',
    'aria-label': `${model.side === 'on' ? 'Ön' : 'Arka'} plaka şeması: ${model.bg} zemin, ${model.fg} yazı, ${model.sizeLabel}`,
  });
  const defs = s('defs');
  // Kimlikler ülke kodunu taşımaz: egzersizde cevap DOM'dan okunmasın.
  const gradId = `gökkuşağı-${model.side}-${(uid += 1)}`;
  if (model.bg === 'renkli') {
    defs.append(s('linearGradient', { id: gradId, x1: 0, x2: 1, y1: 0, y2: 0 },
      ...RAINBOW.map((c, i) => s('stop', { offset: (i / (RAINBOW.length - 1)).toFixed(2), 'stop-color': c })),
    ));
  }
  // Bulanıklık metin rolüne göre uygulanır: 'serial' yarı bulanıkta, diğer yazılar tam bulanıkta.
  // Tam bulanıkta (Street View görünümü) harf, rakam ve ülke kodu gerçekçi biçimde okunmaz olur;
  // yalnızca zemin rengi, şerit/bant rengi, yazı tonu ve plaka oranı kalır.
  function blurWrap(node, role, size, place) {
    node.setAttribute('data-role', role);
    if (place) node.setAttribute('data-place', place);
    if (blur === 'net') return node;
    if (blur === 'yari' && role !== 'serial') return node;
    const factor = blur === 'tam' ? (role === 'serial' ? 0.36 : 0.56) : 0.32;
    const std = Math.max(blur === 'tam' ? 2.8 : 1.5, size * factor);
    const id = `plaka-bulanik-${(uid += 1)}`;
    defs.append(s('filter', { id, x: -0.4, y: -0.8, width: 1.8, height: 2.6 },
      s('feGaussianBlur', { stdDeviation: std.toFixed(2) })));
    const g = s('g', { filter: `url(#${id})`, 'data-blur': role });
    g.append(node);
    return g;
  }

  // Arma, bayrak ve AB yıldızları tam bulanıkta yumuşatılır; siluet/renk lekesi seçilir.
  function emblemWrap(node) {
    if (blur !== 'tam') return node;
    const id = `plaka-bulanik-${(uid += 1)}`;
    defs.append(s('filter', { id, x: -0.35, y: -0.35, width: 1.7, height: 1.7 },
      s('feGaussianBlur', { stdDeviation: Math.max(1.4, hgt * 0.032).toFixed(2) })));
    const g = s('g', { filter: `url(#${id})`, 'data-blur': 'arma' });
    g.append(node);
    return g;
  }

  // Yazı ve arma sarmalayıcıları: rol ve yer etiketleri testlerde ve üreticilerde kullanılır.
  // Maskelenen metin çizilmez (add(null) hiçbir şey eklemez).
  function text(attrs, content, role, place) {
    if (mask.has(role)) return null;
    return blurWrap(s('text', attrs, content), role, Number(attrs['font-size']) || hgt * 0.15, place);
  }

  function add(node) {
    if (node) svg.append(node);
  }

  function emblemGroup(opacity, node) {
    return emblemWrap(s('g', { opacity }, node));
  }

  // Metalik plaka derinliği: hafif gölge + üst parlama eğimi.
  const sheenId = `plaka-parlama-${(uid += 1)}`;
  defs.append(s('linearGradient', { id: sheenId, x1: 0, x2: 0, y1: 0, y2: 1 },
    s('stop', { offset: 0, 'stop-color': '#ffffff', 'stop-opacity': 0.26 }),
    s('stop', { offset: 0.4, 'stop-color': '#ffffff', 'stop-opacity': 0.03 }),
    s('stop', { offset: 1, 'stop-color': '#000000', 'stop-opacity': 0.09 }),
  ));

  svg.append(defs);
  // Tampon gölgesi + plaka çerçevesi
  svg.append(s('rect', {
    x: x0 + 2,
    y: y0 + 4,
    width: w,
    height: hgt,
    rx: 8,
    fill: 'rgba(10, 15, 24, 0.28)',
  }));
  svg.append(s('rect', {
    x: x0,
    y: y0,
    width: w,
    height: hgt,
    rx: 7,
    fill: model.bg === 'renkli' ? `url(#${gradId})` : bg,
    stroke: INK,
    'stroke-width': 3,
  }));
  svg.append(s('rect', {
    x: x0 + 2.5,
    y: y0 + 2.5,
    width: w - 5,
    height: hgt - 5,
    rx: 5,
    fill: `url(#${sheenId})`,
    stroke: 'rgba(255,255,255,0.35)',
    'stroke-width': 1,
  }));

  let left = x0 + 5;
  let right = x0 + w - 5;
  let top = y0 + 5;
  let bottom = y0 + hgt - 5;
  const bandW = Math.min(0.42 * hgt, 56);
  const emblem = model.emblem;
  // Üst köşeye çizilen arma (ör. Peru, Bolivya, Nijerya bayrağı) üstteki yazıya yer bırakır.
  const cornerEmblem = Boolean(emblem && !emblem.inBand && !emblem.inBox && (emblem.places.includes('ust_sol') || emblem.places.includes('ust_sag')));
  const cornerPad = cornerEmblem ? hgt * 0.3 : 0;
  const bandEmblem = emblem && emblem.inBand ? emblem : null;
  const boxEmblem = emblem && emblem.inBox ? emblem : null;

  // Sol şerit: AB yıldızları ya da bayrak / arma (yalnız profilde varsa) ve ülke kodu
  if (model.band.kind !== 'yok') {
    svg.append(s('rect', {
      x: x0 + 1.5,
      y: y0 + 1.5,
      width: bandW,
      height: hgt - 3,
      rx: 5,
      fill: BAND_BLUE,
      opacity: strongOpacity(model.band.status) === 1 ? 1 : 0.55,
    }));
    const cx = x0 + 1.5 + bandW / 2;
    if (model.band.kind === 'ab') {
      const ring = 0.13 * hgt;
      const stars = s('g', { class: 'eu-stars' });
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        stars.append(s('circle', { cx: cx + Math.cos(a) * ring, cy: y0 + hgt * 0.27 + Math.sin(a) * ring, r: Math.max(1.1, hgt * 0.016), fill: '#f6d743' }));
      }
      svg.append(emblemWrap(stars));
    } else if (bandEmblem && bandEmblem.kind === 'bayrak') {
      svg.append(emblemGroup(strongOpacity(bandEmblem.status),
        flag(cx - hgt * 0.13, y0 + hgt * 0.12, hgt * 0.26, hgt * 0.3, '#ffffff', '#ffffff', BAND_BLUE)));
    } else if (bandEmblem) {
      svg.append(emblemGroup(strongOpacity(bandEmblem.status), shield(cx, y0 + hgt * 0.24, hgt * 0.24, '#ffffff')));
    }
    if (model.band.code) {
      add(text({
        x: cx,
        y: y0 + hgt * (model.band.kind === 'ab' || bandEmblem ? 0.76 : 0.62),
        'text-anchor': 'middle',
        'font-size': fitFont(model.band.code, bandW - 6, hgt * (model.band.kind === 'ab' || bandEmblem ? 0.22 : 0.27)),
        'font-weight': 700,
        fill: '#ffffff',
      }, model.band.code, 'kod', 'band'));
    }
    if (model.countryText && model.countryWhere === 'sol') {
      const parts = model.countryText.split('/').map((t) => t.trim()).filter(Boolean);
      parts.forEach((t, i) => {
        add(text({
          x: cx,
          y: y0 + hgt * (0.86 + i * 0.1),
          'text-anchor': 'middle',
          'font-size': fitFont(t, bandW - 4, hgt * 0.085, 5),
          fill: '#ffffff',
        }, t, 'ulke_adi', 'band'));
      });
    }
    left = x0 + bandW + 6;
  }

  // Sağ şerit: il kodu / tarih şeridi (renkli) ya da bölge kutusu (beyaz, çerçeveli)
  if (model.bandRight) {
    const br = model.bandRight;
    const bx = x0 + w - bandW - 1.5;
    const cx = bx + bandW / 2;
    const opacity = strongOpacity(br.status);
    if (br.kind === 'bolge_kodu') {
      svg.append(s('rect', {
        x: bx,
        y: y0 + 1.5,
        width: bandW,
        height: hgt - 3,
        rx: 4,
        fill: '#ffffff',
        stroke: INK,
        'stroke-width': 2,
        opacity,
      }));
      if (br.text) {
        add(text({
          x: cx,
          y: y0 + hgt * 0.48,
          'text-anchor': 'middle',
          'font-size': fitFont(br.text, bandW - 8, hgt * 0.3),
          'font-weight': 700,
          fill: INK,
          opacity,
        }, br.text, 'etiket', 'box'));
      }
      if (br.code) {
        add(text({
          x: cx,
          y: y0 + hgt * 0.74,
          'text-anchor': 'middle',
          'font-size': fitFont(br.code, bandW - 8, hgt * 0.17),
          'font-weight': 700,
          fill: INK,
          opacity,
        }, br.code, 'etiket', 'box'));
      }
      if (boxEmblem) {
        svg.append(emblemGroup(strongOpacity(boxEmblem.status),
          flag(cx - hgt * 0.09, y0 + hgt * 0.79, hgt * 0.18, hgt * 0.15, INK)));
      }
    } else {
      svg.append(s('rect', {
        x: bx,
        y: y0 + 1.5,
        width: bandW,
        height: hgt - 3,
        rx: 5,
        fill: fillFor(br.color, palette, BAND_BLUE),
        opacity: opacity === 1 ? 1 : 0.55,
      }));
      const label = br.text || (br.kind === 'tarih' ? 'YIL' : 'İL');
      if (boxEmblem) {
        svg.append(emblemGroup(strongOpacity(boxEmblem.status),
          emblemNode(boxEmblem.kind, cx, y0 + hgt * 0.27, hgt * 0.22, '#ffffff')));
      }
      add(text({
        x: cx,
        y: y0 + hgt * (boxEmblem ? 0.76 : 0.62),
        'text-anchor': 'middle',
        'font-size': fitFont(label, bandW - 8, hgt * (boxEmblem ? 0.17 : 0.22)),
        'font-weight': 700,
        fill: '#ffffff',
        opacity,
      }, label, 'etiket', 'box'));
    }
    right = bx - 5;
  }

  // Üst ve alt kenar şeritleri (ör. Avusturya: kırmızı-beyaz-kırmızı)
  if (model.trim && model.trim.where === 'ust_alt') {
    const n = model.trim.colors.length;
    const th = hgt * 0.02;
    const opacity = strongOpacity(model.trim.status);
    model.trim.colors.forEach((name, i) => {
      const fill = fillFor(name, palette, '#ffffff');
      svg.append(s('rect', { x: x0 + 1.5, y: y0 + 1.5 + i * th, width: w - 3, height: th, fill, opacity }));
      svg.append(s('rect', { x: x0 + 1.5, y: y0 + hgt - 1.5 - (i + 1) * th, width: w - 3, height: th, fill, opacity }));
    });
    top += n * th + 2;
    bottom -= n * th + 2;
  }

  // Mercosur üst bandı
  if (model.topBand) {
    const th = hgt * 0.27;
    svg.append(s('rect', { x: x0 + 1.5, y: y0 + 1.5, width: w - 3, height: th, rx: 5, fill: BAND_BLUE, opacity: strongOpacity(model.topBand.status) }));
    svg.append(emblemWrap(flag(x0 + 12, y0 + th * 0.2, th * 0.6, th * 0.62, '#ffffff', '#ffffff', BAND_BLUE)));
    add(text({
      x: x0 + w / 2,
      y: y0 + th * 0.72,
      'text-anchor': 'middle',
      'font-size': fitFont(model.topBand.text, w * 0.6, th * 0.58),
      'font-weight': 700,
      'letter-spacing': 1.5,
      fill: '#ffffff',
    }, model.topBand.text, 'ulke_adi', 'topband'));
    top = y0 + th + 6;
  }

  // Ülke adı (üst / alt)
  if (model.countryText && ['ust', 'ust_alt', 'alt'].includes(model.countryWhere) && !model.topBand) {
    const atTop = model.countryWhere !== 'alt';
    add(text({
      x: (left + right) / 2,
      y: atTop ? top + hgt * 0.15 : bottom - hgt * 0.05,
      'text-anchor': 'middle',
      'font-size': fitFont(model.countryText, right - left - 40 - cornerPad, hgt * 0.15, 6),
      'font-weight': 700,
      'letter-spacing': 1,
      fill: fg,
    }, model.countryText, 'ulke_adi', 'country'));
    if (!mask.has('ulke_adi')) {
      if (atTop) top += hgt * 0.2;
      else bottom -= hgt * 0.2;
    }
  }

  // Bölge adı: güçlü (her zaman / genellikle) ya da değişken ise çizilir; seyrek görülenler profilde kalır.
  // Sağ şerit varsa bölge bilgisi şeritte gösterilir; yoksa üst / alt ya da yan blokta çizilir.
  const drawRegion = model.regionText && (model.regionStrong || model.regionVariable);
  const sideRegion = drawRegion && !model.bandRight && (model.regionWhere === 'sol' || model.regionWhere === 'sag') ? model.regionWhere : null;
  if (drawRegion && !sideRegion) {
    const small = fitFont(model.regionText, (right - left) * 0.5 - cornerPad * 0.5, hgt * 0.15, 6);
    if (model.regionWhere === 'ust' || model.regionWhere === 'ust_alt') {
      add(text({ x: (left + right) / 2, y: top + small, 'text-anchor': 'middle', 'font-size': small, fill: fg }, model.regionText, 'etiket', 'region'));
      top += small + 4;
    }
    if (model.regionWhere === 'alt' || model.regionWhere === 'ust_alt') {
      add(text({ x: (left + right) / 2, y: bottom - 2, 'text-anchor': 'middle', 'font-size': small, fill: fg }, model.regionText, 'etiket', 'region'));
      bottom -= small + 4;
    }
  }

  // Slogan
  if (model.slogan) {
    const fs = fitFont(model.slogan, (right - left) * 0.6, hgt * 0.13, 6);
    add(text({ x: (left + right) / 2, y: bottom - 2, 'text-anchor': 'middle', 'font-size': fs, 'font-style': 'italic', fill: fg }, model.slogan, 'etiket', 'slogan'));
    bottom -= fs + 3;
  }

  // Arma / bayrak (şerit ve kutu dışında) ve yan blok
  let serialLeft = left;
  let serialRight = right;
  const freeEmblem = emblem && !emblem.inBand && !emblem.inBox ? emblem : null;
  const midEmblem = freeEmblem && freeEmblem.places.includes('orta') ? freeEmblem : null;
  // Yan blok: bölge adı + arma (ör. Sri Lanka), etiketli arma (ör. Kenya: bayrak + KENYA)
  // ya da bölge kodu üstte, arma altta (ör. Slovenya).
  let block = null;
  if (sideRegion && freeEmblem && freeEmblem.places.includes(sideRegion)) {
    block = { where: sideRegion, emblem: freeEmblem, text: model.regionText, codeAbove: false };
  } else if (model.sideCode && freeEmblem && freeEmblem.places.includes('sol')) {
    block = { where: 'sol', emblem: freeEmblem, text: model.sideCode.text, codeAbove: true };
  } else if (freeEmblem && freeEmblem.label && freeEmblem.places.includes('sol')) {
    block = { where: 'sol', emblem: freeEmblem, text: freeEmblem.label, codeAbove: false };
  }
  const sideTail = sideRegion && !block ? model.regionText : '';
  if (block) {
    const size = hgt * 0.3;
    const rfs = Math.max(6, Math.min(hgt * 0.17, (size * 1.5 - 4) / Math.max(textEm(block.text), 0.01)));
    const blockW = Math.max(size * 1.5, textEm(block.text) * rfs + 6);
    const cx = block.where === 'sag' ? right - blockW / 2 : left + blockW / 2;
    // Kalkanın yüksekliği 1,3×boyut, bayrağınki 0,9×boyut; metin bunun altına ya da üstüne gelir.
    const emH = block.emblem.kind === 'bayrak' ? size * 0.9 : size * 1.3;
    const totalH = emH + 3 + rfs;
    const yTop = (top + bottom) / 2 - totalH / 2;
    const emOff = block.codeAbove ? rfs + 3 : 0;
    const node = block.emblem.kind === 'bayrak'
      ? flag(cx - size * 0.4, yTop + emOff, size * 0.8, size * 0.9, fg)
      : shield(cx, yTop + size / 2 + emOff, size, fg);
    svg.append(emblemGroup(strongOpacity(block.emblem.status), node));
    const blockRole = block.emblem.label && block.text === block.emblem.label
      ? (block.text.length <= 3 ? 'kod' : 'ulke_adi')
      : 'etiket';
    add(text({
      x: cx,
      y: block.codeAbove ? yTop + rfs * 0.8 : yTop + emH + 3 + rfs * 0.8,
      'text-anchor': 'middle',
      'font-size': rfs,
      'font-weight': 600,
      fill: fg,
    }, block.text, blockRole, 'block'));
    if (block.where === 'sag') serialRight -= blockW + 6;
    else serialLeft += blockW + 6;
  }
  if (freeEmblem) {
    const size = hgt * 0.34;
    const cy = (top + bottom) / 2 - size * 0.2;
    const opacity = strongOpacity(freeEmblem.status);
    for (const place of freeEmblem.places) {
      if (place === 'orta') continue;
      if (block && place === block.where) continue;
      if (place === 'ust_sol' || place === 'ust_sag') {
        // Köşe arması: seriyi daraltmaz, plakanın üst köşesine küçük çizilir.
        const cs = hgt * 0.2;
        const ccx = place === 'ust_sag' ? right - cs * 0.7 : left + cs * 0.7;
        svg.append(emblemGroup(opacity, emblemNode(freeEmblem.kind, ccx, y0 + cs * 0.8, cs, fg)));
        continue;
      }
      const cx = place === 'sag' ? right - size * 0.75 : left + size * 0.75;
      svg.append(emblemGroup(opacity, emblemNode(freeEmblem.kind, cx, cy, size, fg)));
      if (place === 'sag') serialRight -= size * 1.6;
      else serialLeft += size * 1.6;
    }
  }
  if (midEmblem && model.serialSplit == null) {
    // Seri içi arma konumu tanımlı değilse sol başa çizilir.
    const size = hgt * 0.3;
    svg.append(emblemGroup(strongOpacity(midEmblem.status), emblemNode(midEmblem.kind, left + size * 0.75, (top + bottom) / 2 - size * 0.2, size, fg)));
    serialLeft += size * 1.6;
  }

  // Seri
  const lines = model.twoLine ? model.serialLines : [model.serialLines[0]];
  const areaW = serialRight - serialLeft;
  const areaH = bottom - top;
  const lineH = areaH / lines.length;
  const midW = midEmblem && model.serialSplit != null ? hgt * 0.36 : 0;
  lines.forEach((line, i) => {
    const last = i === lines.length - 1;
    const tail = last && sideTail ? sideTail : '';
    const fs = fitFont(line + (tail ? ` ${tail}` : ''), areaW * 0.9 - midW, Math.min(lineH * 0.78, hgt * (lines.length > 1 ? 0.62 : 0.5)));
    const cyLine = top + lineH * i + lineH / 2;
    const yText = cyLine + fs * 0.36;
    // Seri sonundaki bölge etiketi ayrı çizilir: yarı bulanıkta okunur, tam bulanıkta bulanıklaşır.
    const tailNode = (x) => text({ x, y: yText, 'text-anchor': 'start', 'font-size': fs * 0.78, 'font-weight': 600, fill: fg }, tail, 'etiket', 'region');
    if (midEmblem && last && model.serialSplit != null && model.serialSplit > 0 && model.serialSplit < line.length) {
      // Seri içi arma: baş kısım, arma, kalan kısım.
      const head = line.slice(0, model.serialSplit);
      const rest = line.slice(model.serialSplit).trimStart();
      const size = Math.min(fs * 0.95, lineH * 0.62);
      const gap = size * 0.55;
      const totalW = (textEm(head) + textEm(rest)) * fs + size + gap * 2;
      const xStart = (serialLeft + serialRight) / 2 - totalW / 2;
      const headW = textEm(head) * fs;
      add(text({ x: xStart + headW, y: yText, 'text-anchor': 'end', 'font-size': fs, 'font-weight': 700, 'letter-spacing': fs * 0.04, fill: fg }, head, 'serial', 'serial'));
      svg.append(emblemGroup(strongOpacity(midEmblem.status), emblemNode(midEmblem.kind, xStart + headW + gap + size / 2, cyLine - size * 0.15, size, fg)));
      add(text({ x: xStart + headW + gap * 2 + size, y: yText, 'text-anchor': 'start', 'font-size': fs, 'font-weight': 700, 'letter-spacing': fs * 0.04, fill: fg }, rest, 'serial', 'serial'));
      if (tail) svg.append(tailNode(xStart + totalW + fs * 0.3));
      return;
    }
    const cx = (serialLeft + serialRight) / 2;
    add(text({ x: cx, y: yText, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700, 'letter-spacing': fs * 0.04, fill: fg }, line, 'serial', 'serial'));
    if (tail) svg.append(tailNode(cx + (textEm(line) * fs * 1.04) / 2 + fs * 0.3));
  });

  // İki küçük vida deliği: gerçek araç plakası hissi verir.
  const boltY = y0 + Math.max(8, hgt * 0.13);
  const boltR = Math.max(2.2, Math.min(3.5, hgt * 0.025));
  const boltX1 = x0 + Math.max(w * 0.19, model.band.kind !== 'yok' ? bandW + 18 : 24);
  const boltX2 = x0 + w - Math.max(w * 0.19, model.bandRight ? bandW + 18 : 24);
  if (boltX2 - boltX1 > 30) {
    for (const bx of [boltX1, boltX2]) {
      svg.append(s('circle', { cx: bx, cy: boltY, r: boltR, fill: 'rgba(15, 23, 42, 0.2)', stroke: 'rgba(255,255,255,0.45)', 'stroke-width': 0.8 }));
    }
  }

  return svg;
}
