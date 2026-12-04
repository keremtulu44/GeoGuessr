// Sahne kutusu şemaları: levha ve yazı (Faz 2), ileride direk ve yol çizgisi (Faz 3).
// Her çizim yalnızca kayıtta tanımlanan görünür özelliği şemalaştırır; fotoğraf, resmî standart
// çizimi ya da yaygınlık kanıtı değildir. Yazı örnekleri belirli bir tabela metni değildir.

import { s } from '../dom.js';

const W = 240;
const H = 132;
const INK = '#222b30';
const PAPER = '#f6f7f9';

export const SCENE_COLOURS = {
  beyaz: '#f7f8fa',
  siyah: '#1c2126',
  kırmızı: '#c62828',
  mavi: '#1f5fae',
  yeşil: '#2e7d32',
  sarı: '#f4c20d',
  turuncu: '#ef6c00',
  kahverengi: '#6d4c41',
  gri: '#9aa1a9',
  'koyu gri': '#4b5259',
  'koyu yeşil': '#1b4d2e',
  bordo: '#6a1b2d',
  turkuaz: '#17a2a2',
  açık: '#d5d9de',
};
// ASCII yazılmış renk adları için takma adlar.
const ALIAS = { kirmizi: 'kırmızı', yesil: 'yeşil', sari: 'sarı' };
const col = (name, fallback = INK) => SCENE_COLOURS[ALIAS[name] || name] || fallback;
const r1 = (n) => Math.round(n * 10) / 10;

const BOX_ARIA = { levha: 'Levha şeması', yazi: 'Yazı örneği', direk: 'Direk şeması', yol: 'Yol çizgisi şeması' };

// Harf genişliği kestirimi: CJK, Hangul, Tay, Khmer ve Hindistan yazıları tam genişlik sayılır;
// Latin, Kiril ve Yunan harfleri kalın yazıda ortalama 0,72 em tutulur (levha dışına taşmasın).
function textWidth(text, size) {
  let w = 0;
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    w += cp >= 0x2e80 || (cp >= 0x0900 && cp <= 0x109f) ? 1 : 0.72;
  }
  return w * size;
}

function fit(text, maxWidth, maxSize, minSize = 8) {
  const per = Math.max(textWidth(text, 1), 0.1);
  return Math.max(minSize, Math.min(maxSize, Math.floor(maxWidth / per)));
}

function label(text, x, y, size, fill, o = {}) {
  return s('text', {
    x: r1(x),
    y: r1(y),
    'text-anchor': o.anchor || 'middle',
    'font-size': size,
    'font-weight': o.weight || 700,
    'font-style': o.italic ? 'italic' : null,
    fill,
  }, String(text));
}

function bar(x, y, w, h, fill, opacity = 0.85) {
  return s('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: r1(h / 2), fill, opacity });
}

function octagon(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 8; i += 1) {
    const a = Math.PI / 8 + i * (Math.PI / 4);
    pts.push(`${r1(cx + r * Math.cos(a))},${r1(cy + r * Math.sin(a))}`);
  }
  return pts.join(' ');
}

const triDown = (cx, top, half, h) => `${cx - half},${top} ${cx + half},${top} ${cx},${top + h}`;

function figure(cx, top, colour) {
  return s('g', { stroke: colour, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' },
    s('circle', { cx, cy: top + 6, r: 5.5, fill: colour, stroke: 'none' }),
    s('path', { d: `M${cx} ${top + 14} V${top + 32} M${cx} ${top + 18} L${cx - 9} ${top + 27} M${cx} ${top + 18} L${cx + 9} ${top + 26} M${cx} ${top + 32} L${cx - 8} ${top + 46} M${cx} ${top + 32} L${cx + 8} ${top + 46}` }),
  );
}

const DRAW = {
  // Sekizgen dur levhası; yazı ülkeye göre değişir.
  stop(d) {
    const text = d.text || 'DUR';
    const size = fit(text, 76, 26, 11);
    return [
      s('polygon', { points: octagon(120, 66, 55), fill: col('kırmızı'), stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }),
      s('polygon', { points: octagon(120, 66, 52), fill: 'none', stroke: PAPER, 'stroke-width': 4, 'stroke-linejoin': 'round' }),
      label(text, 120, 66 + size * 0.36, size, PAPER),
    ];
  },

  // Ters üçgen yol ver levhası.
  give_way(d) {
    const out = [];
    // Dış hat: beyaz olduğunda kutu zemininde kaybolmasın diye ince koyu çizgiyle sınırlanır.
    if (d.outer) out.push(s('polygon', { points: triDown(120, 14, 102, 110), fill: col(d.outer), stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
    out.push(s('polygon', { points: triDown(120, 22, 86, 94), fill: PAPER, stroke: col('kırmızı'), 'stroke-width': d.borderWidth === 'thick' ? 20 : 12, 'stroke-linejoin': 'round' }));
    if (d.text) {
      const size = fit(d.text, 88, 19, 10);
      out.push(label(d.text, 120, 50 + size * 0.3, size, col(d.fg || 'siyah')));
    }
    return out;
  },

  // Yazılı levha: tek yön, park, sokak adı, çıkmaz yol ve bölgesel levhalar.
  sign_text(d) {
    const bg = col(d.bg, PAPER);
    const fg = col(d.fg, INK);
    const border = d.border ? col(d.border) : null;
    const bw = d.borderWidth === 'thick' ? 7 : 3;
    const out = [];
    if (d.shape === 'diamond') {
      out.push(s('polygon', { points: '120,8 214,66 120,124 26,66', fill: bg, stroke: border || INK, 'stroke-width': bw, 'stroke-linejoin': 'round' }));
    } else {
      out.push(s('rect', { x: 26, y: 30, width: 188, height: 72, rx: 5, fill: bg, stroke: border || 'none', 'stroke-width': border ? bw : 0 }));
    }
    if (d.symbol === 'ters-t') {
      out.push(s('path', { d: 'M72 48 H168 M120 48 V92', stroke: fg, 'stroke-width': 12, fill: 'none' }));
      return out;
    }
    if (d.bars) {
      for (let i = 0; i < d.bars; i += 1) out.push(bar(120 - (i === 0 ? 60 : 44), 66 - (d.bars - 1) * 9 + i * 18 - 5, i === 0 ? 120 : 88, 10, fg));
      return out;
    }
    const lines = d.text || [];
    const cx = d.arrow ? 88 : 120;
    const maxW = d.arrow ? 104 : (d.shape === 'diamond' ? 104 : 160);
    const size = Math.min(24, ...lines.map((t) => fit(t, maxW, 24, 9)));
    lines.forEach((t, i) => {
      const y = lines.length === 1 ? 66 + size * 0.36 : 66 - 7 + i * (size + 5) + size * 0.3;
      out.push(label(t, cx, y, size, fg));
    });
    if (d.arrow) {
      out.push(s('path', { d: 'M152 66 H188 M176 53 L190 66 L176 79', stroke: fg, 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }));
    }
    return out;
  },

  // Hız levhası: yazılı dikdörtgen, kırmızı daire ya da altında ek kutulu levha.
  speed(d) {
    const out = [];
    if (d.ring) {
      out.push(s('rect', { x: 50, y: 8, width: 140, height: 116, rx: 6, fill: PAPER, stroke: INK, 'stroke-width': 2 }));
      out.push(s('circle', { cx: 120, cy: 66, r: 40, fill: PAPER, stroke: col(d.ring), 'stroke-width': 9 }));
      out.push(label(d.number, 120, 66 + 11, fit(d.number, 52, 30, 14), INK));
      return out;
    }
    const hgt = d.tab ? 92 : 114;
    out.push(s('rect', { x: 60, y: 8, width: 120, height: hgt, rx: 6, fill: PAPER, stroke: INK, 'stroke-width': 3 }));
    out.push(label(d.text, 120, 36, fit(d.text, 100, 17, 9), INK));
    out.push(label(d.number, 120, d.tab ? 84 : 96, fit(d.number, 90, 50, 24), INK));
    if (d.tab) {
      out.push(s('rect', { x: 78, y: 102, width: 84, height: 22, rx: 3, fill: INK }));
      out.push(label(d.tab.text, 120, 118, 13, PAPER));
    }
    return out;
  },

  // Sarı, yana bakan üçgen (sollama yasağı).
  pennant(d) {
    const out = [s('polygon', { points: '30,66 206,16 206,116', fill: col('sarı'), stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' })];
    const lines = d.lines || [];
    lines.forEach((t, i) => out.push(label(t, 152, lines.length === 1 ? 71 : 60 + i * 19, fit(t, 84, 14, 8), INK)));
    return out;
  },

  // Yol numarası kalkanı.
  shield(d) {
    const bg = col(d.bg, PAPER);
    const fg = col(d.fg, INK);
    const out = [];
    if (d.inner) {
      out.push(s('rect', { x: 26, y: 26, width: 188, height: 80, rx: 5, fill: bg }));
      out.push(bar(42, 46, 60, 10, fg), bar(42, 72, 44, 10, fg));
      out.push(s('path', { d: 'M128 42 H178 V74 Q178 94 153 102 Q128 94 128 74 Z', fill: col(d.inner.bg), stroke: PAPER, 'stroke-width': 2.5 }));
      out.push(label(d.inner.number, 153, 78, 24, col(d.inner.fg, PAPER)));
      return out;
    }
    if (d.shape === 'hexagon') {
      out.push(s('polygon', { points: '84,20 156,20 190,66 156,112 84,112 50,66', fill: bg, stroke: fg, 'stroke-width': 4, 'stroke-linejoin': 'round' }));
      out.push(label(d.number, 120, 66 + 11, fit(d.number, 70, 32, 14), fg));
    } else if (d.shape === 'shield') {
      out.push(s('path', { d: 'M60 18 H180 V70 Q180 106 120 118 Q60 106 60 70 Z', fill: bg, stroke: fg, 'stroke-width': 4, 'stroke-linejoin': 'round' }));
      if (d.top) {
        out.push(label(d.top, 120, 43, fit(d.top, 100, 15, 9), fg));
        out.push(s('line', { x1: 68, y1: 51, x2: 172, y2: 51, stroke: fg, 'stroke-width': 2 }));
      }
      out.push(label(d.number, 120, 90, fit(d.number, 80, 34, 14), fg));
    } else {
      out.push(s('rect', { x: 48, y: 22, width: 144, height: 88, rx: 6, fill: bg, stroke: fg, 'stroke-width': 4 }));
      out.push(label(d.number, 120, d.sub ? 62 : 66 + 11, fit(d.number, 116, 30, 14), fg));
      if (d.sub) out.push(label(d.sub, 120, 94, fit(d.sub, 116, 17, 9), fg));
    }
    return out;
  },

  // Otobüs durağı levhası.
  bus_stop(d) {
    const bg = col(d.bg);
    const fg = col(d.fg);
    const out = [];
    if (d.symbol && d.size === 'large') {
      out.push(s('rect', { x: 70, y: 16, width: 100, height: 100, rx: 8, fill: bg, stroke: INK, 'stroke-width': 1.5 }));
      out.push(label(d.symbol, 120, 66 + 22, 62, fg));
    } else if (d.symbol) {
      out.push(s('circle', { cx: 120, cy: 66, r: 46, fill: bg, stroke: fg, 'stroke-width': 6 }));
      out.push(label(d.symbol, 120, 66 + 20, 56, fg));
    } else {
      out.push(s('rect', { x: 76, y: 36, width: 88, height: 60, rx: 6, fill: bg, stroke: fg, 'stroke-width': 4 }));
      out.push(s('rect', { x: 92, y: 48, width: 56, height: 26, rx: 5, fill: 'none', stroke: fg, 'stroke-width': 3 }));
      out.push(s('circle', { cx: 103, cy: 84, r: 4, fill: fg }), s('circle', { cx: 137, cy: 84, r: 4, fill: fg }));
    }
    return out;
  },

  // Viraj okları: zemin ve ok rengi ülkeye göre değişir.
  chevron(d) {
    const n = d.n || 3;
    const out = [s('rect', { x: 16, y: 34, width: 208, height: 64, rx: 5, fill: col(d.bg), stroke: d.outer ? col(d.outer) : INK, 'stroke-width': d.outer ? 7 : 2 })];
    const gap = 46;
    const start = 120 - ((n - 1) * gap) / 2 - 16;
    for (let i = 0; i < n; i += 1) {
      const x = start + i * gap;
      out.push(s('path', { d: `M${x} 44 L${x + 14} 44 L${x + 32} 66 L${x + 14} 88 L${x} 88 L${x + 18} 66 Z`, fill: col(d.fg) }));
    }
    return out;
  },

  // Uyarı levhası: eşkenar dörtgen ya da üçgen.
  warning(d) {
    const fill = col(d.fill, PAPER);
    const border = col(d.border, INK);
    const thin = d.borderWidth === 'thin';
    const out = [];
    if (d.shape === 'diamond') {
      if (d.outer) out.push(s('polygon', { points: '120,4 226,66 120,128 14,66', fill: col(d.outer) }));
      out.push(s('polygon', { points: '120,12 214,66 120,120 26,66', fill, stroke: border, 'stroke-width': thin ? 3 : 7, 'stroke-linejoin': 'round' }));
      if (d.symbol === 't') {
        out.push(s('path', { d: 'M120 100 V58 M96 46 H144 M111 68 L120 56 L129 68', stroke: INK, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }));
      } else {
        out.push(label('!', 120, 66 + 14, 40, INK));
      }
    } else {
      if (d.outer) out.push(s('polygon', { points: '120,8 228,118 12,118', fill: col(d.outer), stroke: col(d.outer), 'stroke-width': 4, 'stroke-linejoin': 'round' }));
      out.push(s('polygon', { points: '120,18 214,110 26,110', fill, stroke: border, 'stroke-width': thin ? 4 : 11, 'stroke-linejoin': 'round' }));
      out.push(label('!', 120, 98, 34, INK));
    }
    return out;
  },

  // Yön levhası: yazı çubukları, ok, isteğe bağlı boru çerçeve ya da yol numarası kutusu.
  direction(d) {
    const bg = col(d.bg, PAPER);
    const fg = col(d.fg, INK);
    const out = [];
    const x = 30;
    const w = 180;
    const hgt = 56;
    const y = d.low ? 60 : 36;
    if (d.low) {
      const foot = 126 - (y + hgt);
      out.push(s('rect', { x: 62, y: y + hgt, width: 8, height: foot, fill: col('gri') }), s('rect', { x: 170, y: y + hgt, width: 8, height: foot, fill: col('gri') }));
    }
    if (d.arrowShape) {
      out.push(s('polygon', { points: `${x},${y} ${x + w - 40},${y} ${x + w},${y + hgt / 2} ${x + w - 40},${y + hgt} ${x},${y + hgt}`, fill: bg, stroke: INK, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    } else {
      out.push(s('rect', { x, y, width: w, height: hgt, rx: d.frame ? 14 : 4, fill: bg, stroke: d.frame ? col(d.frame) : INK, 'stroke-width': d.frame ? 7 : 1.5 }));
    }
    if (d.tube) {
      out.push(s('rect', { x: x - 7, y: y - 7, width: w + 14, height: hgt + 14, rx: 16, fill: 'none', stroke: col(d.tube), 'stroke-width': 7 }));
      out.push(s('rect', { x: x - 7, y: y - 7, width: w + 14, height: hgt + 14, rx: 16, fill: 'none', stroke: PAPER, 'stroke-width': 2, 'stroke-dasharray': '10 10' }));
    }
    const barColours = d.lines ? d.lines.map((c) => col(c)) : [fg, fg];
    barColours.forEach((c, i) => out.push(bar(x + 16, y + 14 + i * 18, i === 0 ? 96 : 72, 10, c)));
    if (d.box) {
      out.push(s('rect', { x: x + 120, y: y + 15, width: 26, height: 26, rx: 3, fill: col(d.box), stroke: PAPER, 'stroke-width': 1.5 }));
    } else if (!d.arrowShape) {
      const cy = y + hgt / 2;
      out.push(s('path', { d: `M${x + 132} ${cy} H${x + 160} M${x + 150} ${cy - 10} L${x + 162} ${cy} L${x + 150} ${cy + 10}`, stroke: fg, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }));
    }
    return out;
  },

  // Yaya geçidi levhası: şerit sayısı ya da yatay çizgiler.
  pedestrian(d) {
    const bg = col(d.bg, col('mavi'));
    const top = 12;
    const hgt = 108;
    let x = 62;
    let w = 116;
    if (d.shape === 'rect') {
      x = 38;
      w = 164;
    }
    const out = [];
    if (d.shape === 'pentagon') {
      out.push(s('polygon', { points: '120,6 198,44 198,122 42,122 42,44', fill: bg, stroke: PAPER, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    } else {
      out.push(s('rect', { x, y: top, width: w, height: hgt, rx: 6, fill: bg, stroke: PAPER, 'stroke-width': 3 }));
    }
    out.push(figure(120, top + 12, PAPER));
    const baseY = top + hgt - 12;
    if (d.stripes) {
      const span = w - 28;
      const gap = span / d.stripes;
      for (let i = 0; i < d.stripes; i += 1) {
        out.push(s('rect', { x: r1(x + 14 + i * gap + gap * 0.18), y: baseY - 20, width: r1(gap * 0.64), height: 22, fill: PAPER }));
      }
    } else if (d.lines) {
      for (let i = 0; i < d.lines; i += 1) {
        const ly = baseY - 16 + i * 14;
        out.push(s('line', { x1: x + 16, y1: ly, x2: x + w - 16, y2: ly, stroke: PAPER, 'stroke-width': 5, 'stroke-dasharray': d.dotted ? '1 10' : null, 'stroke-linecap': 'round' }));
      }
    }
    return out;
  },

  // Yerleşim (yer adı) levhası.
  town(d) {
    const bg = col(d.bg, PAPER);
    const fg = col(d.fg, INK);
    const plate = (x, y, w, h, fill, ink, withBar = true) => [
      s('rect', { x, y, width: w, height: h, rx: 4, fill, stroke: INK, 'stroke-width': 2 }),
      withBar ? bar(x + w * 0.2, y + h / 2 - 5, w * 0.6, 10, ink) : null,
    ].filter(Boolean);
    const out = [];
    if (d.merged) {
      out.push(...plate(32, 28, 176, 76, bg, fg, false));
      out.push(bar(52, 42, 136, 10, fg), bar(52, 80, 136, 10, fg));
      out.push(s('line', { x1: 38, y1: 66, x2: 202, y2: 66, stroke: INK, 'stroke-width': 2 }));
      return out;
    }
    if (d.above) {
      const up = col(d.above.bg);
      const upInk = col(d.above.fg);
      out.push(...plate(62, 8, 116, 44, up, upInk, false));
      out.push(s('path', { d: 'M92 46 V32 L106 22 L120 32 V46 M126 46 V26 H148 V46', fill: 'none', stroke: upInk, 'stroke-width': 3, 'stroke-linejoin': 'round' }));
      out.push(...plate(42, 60, 156, 52, bg, fg));
      return out;
    }
    if (d.silhouette) {
      out.push(...plate(26, 50, 124, 50, bg, fg));
      out.push(s('rect', { x: 160, y: 28, width: 54, height: 72, rx: 4, fill: PAPER, stroke: INK, 'stroke-width': 2 }));
      out.push(s('path', { d: 'M168 92 V62 L181 50 L194 62 V92 M194 92 V70 H205 V92 Z', fill: INK }));
      return out;
    }
    out.push(...plate(38, 32, 164, 56, bg, fg));
    if (d.bands) {
      out.push(s('rect', { x: 39, y: 33, width: 162, height: 10, fill: col(d.bands) }), s('rect', { x: 39, y: 77, width: 162, height: 10, fill: col(d.bands) }));
    }
    if (d.canton) {
      out.push(s('rect', { x: 98, y: 94, width: 44, height: 26, rx: 3, fill: PAPER, stroke: INK, 'stroke-width': 1.5 }));
      out.push(label(d.canton, 120, 112, 15, INK));
    }
    return out;
  },

  // Levhanın arka yüzü ve ayağı.
  sign_back(d) {
    const back = col(d.back, col('gri'));
    const post = col(d.post, col('gri'));
    const out = [s('rect', { x: 113, y: 10, width: 14, height: 116, rx: 2, fill: post, stroke: INK, 'stroke-width': 1 })];
    out.push(s('rect', { x: 50, y: 20, width: 140, height: 76, rx: 6, fill: back, stroke: d.frame ? col(d.frame) : INK, 'stroke-width': d.frame ? 6 : 1.5 }));
    if (d.frame) out.push(s('rect', { x: 58, y: 28, width: 124, height: 60, rx: 4, fill: 'none', stroke: INK, 'stroke-width': 1, opacity: 0.3 }));
    out.push(s('rect', { x: 106, y: 38, width: 28, height: 7, rx: 2, fill: INK, opacity: 0.45 }), s('rect', { x: 106, y: 70, width: 28, height: 7, rx: 2, fill: INK, opacity: 0.45 }));
    return out;
  },

  // Levha ayağı: kesit, boya, şerit, yarık, oyuk ve bağlantı biçimi.
  sign_post(d) {
    const post = col(d.post, col('gri'));
    const wide = d.section === 'square';
    const pw = wide ? 22 : 12;
    const px = 120 - pw / 2;
    const top = d.cross ? 6 : 30;
    const out = [s('rect', { x: 54, y: 8, width: 132, height: 54, rx: 5, fill: PAPER, stroke: INK, 'stroke-width': 2 })];
    if (d.cross) {
      out.push(s('path', { d: 'M74 12 L166 58 M166 12 L74 58', stroke: INK, 'stroke-width': 10, 'stroke-linecap': 'round' }));
      out.push(s('path', { d: 'M74 12 L166 58 M166 12 L74 58', stroke: post, 'stroke-width': 6, 'stroke-linecap': 'round' }));
    }
    if (d.bolts) {
      for (const [bx, by] of [[70, 20], [170, 20], [70, 50], [170, 50]]) out.push(s('circle', { cx: bx, cy: by, r: 3.4, fill: INK }));
    }
    out.push(s('rect', { x: px, y: top, width: pw, height: 126 - top, rx: wide ? 2 : 5, fill: post, stroke: INK, 'stroke-width': 1.2 }));
    if (d.pattern === 'stripes-bw' || d.pattern === 'stripes-rw') {
      const c2 = d.pattern === 'stripes-bw' ? col('siyah') : col('kırmızı');
      for (let i = 0; i < 6; i += 1) out.push(s('rect', { x: px + 0.6, y: 64 + i * 10, width: pw - 1.2, height: 5, fill: c2 }));
    } else if (d.pattern === 'bands-blue-white') {
      out.push(s('rect', { x: px + 0.6, y: 68, width: pw - 1.2, height: 8, fill: col('mavi') }), s('rect', { x: px + 0.6, y: 76, width: pw - 1.2, height: 8, fill: PAPER }));
    }
    if (d.base) out.push(s('rect', { x: px + 0.6, y: 104, width: pw - 1.2, height: 21.4, fill: col(d.base) }));
    if (d.slots) out.push(s('path', { d: `M${120 - 3} 66 V98 M${120 + 3} 66 V98`, stroke: INK, 'stroke-width': 1.6, 'stroke-linecap': 'round' }));
    if (d.holes) {
      for (let i = 0; i < d.holes; i += 1) out.push(s('rect', { x: 120 - 4, y: 66 + i * 13, width: 8, height: 8, rx: 1, fill: INK, opacity: 0.75 }));
    }
    return out;
  },

  // Yazı örneği: harfler, sokak adı sözcükleri, yazı sistemi.
  glyph(d) {
    const lines = d.lines || [];
    const out = [s('rect', { x: 18, y: 20, width: 204, height: 92, rx: 6, fill: PAPER, stroke: INK, 'stroke-width': 1.5 })];
    const n = Math.max(lines.length, 1);
    const rowH = 78 / n;
    const size = Math.min(rowH * 0.74, ...lines.map((t) => fit(t, 180, 30, 9)));
    lines.forEach((t, i) => {
      const y = 66 + (i - (n - 1) / 2) * rowH + size * 0.34;
      out.push(label(t, 120, y, size, INK, { italic: (d.italic || []).includes(i), weight: 600 }));
    });
    if (d.style === 'bilingual' && n === 2) out.push(s('line', { x1: 40, y1: 66, x2: 200, y2: 66, stroke: INK, 'stroke-width': 1, opacity: 0.3 }));
    return out;
  },
};

export const SCENE_DRAW_KINDS = Object.keys(DRAW);

// Sahne ipucu için SVG şeması üretir (kutu başlığı cevaptan önce gizli olduğundan etiket yalnızca kutuyu söyler).
export function renderSceneFeature(cue) {
  const d = cue.draw || {};
  const draw = DRAW[d.kind] || DRAW.glyph;
  const svg = s('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'scene-svg',
    role: 'img',
    'aria-label': BOX_ARIA[cue.box] || 'Sahne şeması',
  });
  svg.append(...draw(d).filter(Boolean));
  return svg;
}
