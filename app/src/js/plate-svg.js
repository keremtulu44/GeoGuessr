// Şematik plaka çizimi (SVG). plate-model.js çıktısını alır, çizer.

import { s } from './dom.js';

const INK = '#222b30';
const BAND_BLUE = '#1f4fa3';
const RAINBOW = ['#f3c81f', '#1f8a4c', '#1f4fa3', '#c62828'];

function fillFor(name, palette, fallback) {
  if (name === 'renkli') return fallback;
  return (palette && palette[name]) || fallback;
}

// Metin genişliği kaba tahmini (ölçüm gerektirmez).
function fitFont(text, maxWidth, wanted, min = 8) {
  const len = [...text].length;
  const est = len * 0.62;
  if (!est) return wanted;
  return Math.max(min, Math.min(wanted, maxWidth / est));
}

function star(cx, cy, r, colour) {
  return s('circle', { cx, cy, r, fill: colour });
}

// Küçük bayrak simgesi: renk iddia etmeyen beyaz flama.
function pennant(x, y, w, hgt, colour = '#ffffff') {
  return s('g', { class: 'pennant' },
    s('rect', { x, y, width: Math.max(1.6, w * 0.08), height: hgt, fill: colour }),
    s('path', { d: `M${x + w * 0.08} ${y} L${x + w} ${y + hgt * 0.3} L${x + w * 0.08} ${y + hgt * 0.6} Z`, fill: colour }),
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

export function renderPlate(model, palette) {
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
    'aria-label': `${model.side === 'on' ? 'Ön' : 'Arka'} plaka şeması: ${model.bg} zemin, ${model.fg} yazı, ${model.widthMm}×${model.heightMm} mm`,
  });
  const defs = s('defs');
  const gradId = `gökkuşağı-${model.side}-${model.cc || 'x'}`;
  if (model.bg === 'renkli') {
    defs.append(s('linearGradient', { id: gradId, x1: 0, x2: 1, y1: 0, y2: 0 },
      ...RAINBOW.map((c, i) => s('stop', { offset: (i / (RAINBOW.length - 1)).toFixed(2), 'stop-color': c })),
    ));
  }
  svg.append(defs);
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

  let left = x0 + 5;
  let right = x0 + w - 5;
  let top = y0 + 5;
  let bottom = y0 + hgt - 5;
  const bandW = Math.min(0.42 * hgt, 56);

  // Sol şerit
  if (model.band.kind !== 'yok') {
    const optional = model.band.status && !['always', 'usually'].includes(model.band.status);
    svg.append(s('rect', {
      x: x0 + 1.5,
      y: y0 + 1.5,
      width: bandW,
      height: hgt - 3,
      rx: 5,
      fill: BAND_BLUE,
      opacity: optional ? 0.55 : 1,
    }));
    const cx = x0 + 1.5 + bandW / 2;
    if (model.band.kind === 'ab') {
      const ring = 0.13 * hgt;
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        svg.append(star(cx + Math.cos(a) * ring, y0 + hgt * 0.27 + Math.sin(a) * ring, Math.max(1.1, hgt * 0.016), '#f6d743'));
      }
    } else {
      svg.append(pennant(cx - hgt * 0.13, y0 + hgt * 0.14, hgt * 0.26, hgt * 0.3));
    }
    if (model.band.code) {
      svg.append(s('text', {
        x: cx,
        y: y0 + hgt * (model.band.kind === 'ab' ? 0.74 : 0.7),
        'text-anchor': 'middle',
        'font-size': fitFont(model.band.code, bandW - 6, hgt * 0.24),
        'font-weight': 700,
        fill: '#ffffff',
      }, model.band.code));
    }
    if (model.countryText && model.countryWhere === 'sol') {
      const parts = model.countryText.split('/').map((t) => t.trim()).filter(Boolean);
      parts.forEach((t, i) => {
        svg.append(s('text', {
          x: cx,
          y: y0 + hgt * (0.86 + i * 0.1),
          'text-anchor': 'middle',
          'font-size': fitFont(t, bandW - 4, hgt * 0.085, 5),
          fill: '#ffffff',
        }, t));
      });
    }
    left = x0 + bandW + 6;
  }

  // Sağ şerit (ör. İtalya il kodu)
  if (model.bandRight) {
    svg.append(s('rect', {
      x: x0 + w - bandW - 1.5,
      y: y0 + 1.5,
      width: bandW,
      height: hgt - 3,
      rx: 5,
      fill: BAND_BLUE,
      opacity: model.bandRight.status && !['always', 'usually'].includes(model.bandRight.status) ? 0.55 : 1,
    }));
    svg.append(s('text', {
      x: x0 + w - bandW / 2 - 1.5,
      y: y0 + hgt * 0.62,
      'text-anchor': 'middle',
      'font-size': hgt * 0.13,
      fill: '#ffffff',
    }, 'İL'));
    right = x0 + w - bandW - 6;
  }

  // Mercosur üst bandı
  if (model.topBand) {
    const th = hgt * 0.27;
    svg.append(s('rect', { x: x0 + 1.5, y: y0 + 1.5, width: w - 3, height: th, rx: 5, fill: BAND_BLUE }));
    svg.append(pennant(x0 + 12, y0 + th * 0.2, th * 0.6, th * 0.62));
    svg.append(s('text', {
      x: x0 + w / 2,
      y: y0 + th * 0.72,
      'text-anchor': 'middle',
      'font-size': fitFont(model.topBand.text, w * 0.6, th * 0.58),
      'font-weight': 700,
      'letter-spacing': 1.5,
      fill: '#ffffff',
    }, model.topBand.text));
    top = y0 + th + 6;
  }

  // Ülke adı (üst / alt)
  if (model.countryText && ['ust', 'ust_alt', 'alt'].includes(model.countryWhere) && !model.topBand) {
    const atTop = model.countryWhere !== 'alt';
    svg.append(s('text', {
      x: (left + right) / 2,
      y: atTop ? top + hgt * 0.15 : bottom - hgt * 0.05,
      'text-anchor': 'middle',
      'font-size': fitFont(model.countryText, right - left - 40, hgt * 0.15, 6),
      'font-weight': 700,
      'letter-spacing': 1,
      fill: fg,
    }, model.countryText));
    if (atTop) top += hgt * 0.2;
    else bottom -= hgt * 0.2;
  }

  // Bölge adı
  if (model.regionText) {
    const small = fitFont(model.regionText, (right - left) * 0.5, hgt * 0.15, 6);
    if (model.regionWhere === 'ust' || model.regionWhere === 'ust_alt') {
      svg.append(s('text', { x: (left + right) / 2, y: top + small, 'text-anchor': 'middle', 'font-size': small, fill: fg }, model.regionText));
      top += small + 4;
    }
    if (model.regionWhere === 'alt' || model.regionWhere === 'ust_alt') {
      svg.append(s('text', { x: (left + right) / 2, y: bottom - 2, 'text-anchor': 'middle', 'font-size': small, fill: fg }, model.regionText));
      bottom -= small + 4;
    }
    if (model.regionWhere === 'sol') {
      svg.append(s('text', { x: left + 2, y: bottom - 2, 'text-anchor': 'start', 'font-size': small, fill: fg }, model.regionText));
    }
    if (model.regionWhere === 'sag') {
      svg.append(s('text', { x: right - 2, y: bottom - 2, 'text-anchor': 'end', 'font-size': small, fill: fg }, model.regionText));
    }
  }

  // Slogan
  if (model.slogan) {
    const fs = fitFont(model.slogan, (right - left) * 0.6, hgt * 0.13, 6);
    svg.append(s('text', { x: (left + right) / 2, y: bottom - 2, 'text-anchor': 'middle', 'font-size': fs, 'font-style': 'italic', fill: fg }, model.slogan));
    bottom -= fs + 3;
  }

  // Arma / bayrak (şerit dışında)
  let serialLeft = left;
  if (model.emblem && !model.emblem.inBand) {
    const size = hgt * 0.34;
    const cx = left + size * 0.75;
    const cy = (top + bottom) / 2 - size * 0.2;
    if (model.emblem.kind === 'bayrak') svg.append(pennant(cx - size * 0.4, cy - size * 0.45, size * 0.8, size * 0.9, fg));
    else svg.append(shield(cx, cy, size, fg));
    serialLeft = left + size * 1.6;
  }

  // Seri
  const lines = model.twoLine ? model.serialLines : [model.serialLines[0]];
  const areaW = right - serialLeft;
  const areaH = bottom - top;
  const lineH = areaH / lines.length;
  lines.forEach((line, i) => {
    const fs = fitFont(line, areaW * 0.92, Math.min(lineH * 0.78, hgt * 0.62));
    svg.append(s('text', {
      x: (serialLeft + right) / 2,
      y: top + lineH * i + lineH / 2 + fs * 0.36,
      'text-anchor': 'middle',
      'font-size': fs,
      'font-weight': 700,
      'letter-spacing': fs * 0.06,
      fill: fg,
    }, line));
  });

  return svg;
}
