// Sahne kutusu şemaları: levha ve yazı (Faz 2), direk ve yol çizgisi (Faz 3).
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
  pembe: '#e374a6',
  'koyu mavi': '#1b3a6b',
  'turuncu-sarı': '#f0a010',
  // Direk malzemeleri ve yol çizgisi tonları.
  beton: '#b9bec4',
  metal: '#8d959d',
  ahsap: '#8a5a34',
  'koyu ahsap': '#5b3b24',
  pasli: '#9a5b3d',
  'zeytin-kahverengi': '#6f6a3c',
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

// ---------- direk ve yol çizgisi yardımcıları ----------
const GROUND = 126;
const DARK = '#3a4148';
const ROAD = '#50575e';
const ROAD_FAINT = '#8d949b';

const stick = (x1, y1, x2, y2, colour = INK, w = 3) => s('line', {
  x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), stroke: colour, 'stroke-width': w, 'stroke-linecap': 'round',
});
const insulator = (x, y, r = 3) => s('circle', { cx: r1(x), cy: r1(y), r, fill: PAPER, stroke: INK, 'stroke-width': 1.2 });
// İzolatör pimi: traversin üzerinde kısa çubuk ve ucunda izolatör.
const pin = (x, y) => [stick(x, y, x, y - 9, INK, 2.5), insulator(x, y - 12)];
const lampArm = (cx, t, len = 52, head = PAPER) => [
  s('path', { d: `M${cx} ${t} Q${cx + len * 0.5} ${t - 12} ${cx + len} ${t - 10}`, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }),
  s('ellipse', { cx: cx + len + 8, cy: t - 9, rx: 10, ry: 4.5, fill: head, stroke: INK, 'stroke-width': 1.5 }),
];

function poleShaft(d, cx) {
  const fill = col(d.material, col('beton'));
  const base = { cx, fill, top: 30, rect: true };
  switch (d.shaft) {
    case 'square': return { ...base, x: cx - 12, w: 24, rx: 2 };
    case 'thin': return { ...base, x: cx - 5, w: 10, rx: 4 };
    case 'oval': return { ...base, x: cx - 14, w: 28, rx: 14 };
    case 'octagon': return { ...base, x: cx - 10, w: 20, octagon: true };
    case 'wood': return { ...base, x: cx - 6, w: 12, rx: 5 };
    case 'metal': return { ...base, x: cx - 4.5, w: 9, rx: 2, top: 24 };
    case 'twin': return { ...base, x: cx - 14, w: 28, twin: true, top: 34 };
    case 'lattice': return { ...base, x: cx - 10, w: 20, lattice: true, top: 20 };
    case 'aframe': return { ...base, x: cx - 28, w: 56, aframe: true, top: 26 };
    case 'curved': return { ...base, x: cx - 14, w: 28, curved: true, top: 24 };
    case 'pylon': return { ...base, x: cx - 34, w: 68, pylon: true, top: 14 };
    default: return { ...base, x: cx - 8, w: 16, rx: 8 };
  }
}

const octPts = (g) => {
  const c = 6;
  const { x, w, top } = g;
  const b = GROUND;
  return `${x + c},${top} ${x + w - c},${top} ${x + w},${top + c} ${x + w},${b - c} ${x + w - c},${b} ${x + c},${b} ${x},${b - c} ${x},${top + c}`;
};

// Delik, oyuk, basamak ve çubuk gibi gövde ayrıntıları.
function poleDetail(g, detail) {
  const { x, w, top } = g;
  const out = [];
  const dark = (dx, y, dw, dh, rx = 1) => s('rect', { x: r1(dx), y: r1(y), width: r1(dw), height: r1(dh), rx, fill: DARK, opacity: 0.85 });
  switch (detail) {
    case 'steps':
      // Basamak benzeri girinti: iki yandan dönüşümlü kısa oyuklar.
      for (let i = 0; i < 6; i += 1) out.push(dark(i % 2 === 0 ? x + 0.6 : x + w * 0.45, 44 + i * 13, w * 0.55 - 0.6, 5));
      break;
    case 'holes-small':
      for (let y = top + 10; y < GROUND - 4; y += 9) {
        out.push(s('circle', { cx: r1(x + 5), cy: y, r: 1.7, fill: DARK }), s('circle', { cx: r1(x + w - 5), cy: y, r: 1.7, fill: DARK }));
      }
      break;
    case 'holes-large':
      if (w < 14) {
        for (const y of [76, 98]) out.push(dark(x + w / 2 - 2.5, y, 5, 14, 2));
      } else if (w > 26) {
        for (const y of [80, 102]) {
          out.push(s('ellipse', { cx: r1(x + 7.5), cy: y, rx: 3.6, ry: 7.5, fill: DARK, opacity: 0.85 }));
          out.push(s('ellipse', { cx: r1(x + w - 7.5), cy: y, rx: 3.6, ry: 7.5, fill: DARK, opacity: 0.85 }));
        }
      } else {
        for (const y of [76, 98]) out.push(dark(x + 4, y, 6.5, 15, 2), dark(x + w - 10.5, y, 6.5, 15, 2));
      }
      break;
    case 'recess-long':
      out.push(dark(x + 4.5, 72, 5, 46), dark(x + w - 9.5, 72, 5, 46));
      break;
    case 'grooves':
      out.push(dark(x + 1.5, 38, 3, 82), dark(x + w - 4.5, 38, 3, 82));
      break;
    case 'holes-narrow':
      out.push(dark(x + 5.5, 68, 3, GROUND - 68), dark(x + w - 8.5, 68, 3, GROUND - 68));
      break;
    case 'rungs':
      for (let y = 46; y < 112; y += 13) out.push(stick(x - 8, y, x + w + 8, y, INK, 2));
      break;
    case 'perforated':
      for (let y = 38; y < GROUND - 4; y += 9) out.push(s('circle', { cx: r1(x + w / 2), cy: y, r: 1.6, fill: DARK }));
      break;
    default: break;
  }
  return out;
}

// Boya, şerit ve bant düzenleri.
function polePaint(g, p) {
  const { x, w, top } = g;
  const c = (name) => col(name);
  const band = (y, h, fill) => s('rect', { x: r1(x + 0.6), y: r1(y), width: r1(w - 1.2), height: r1(h), fill });
  const out = [];
  switch (p.kind) {
    case 'full':
      out.push(band(top, GROUND - top, c(p.color)));
      break;
    case 'base':
      if (p.colors.length === 1) out.push(band(GROUND - 34, 34, c(p.colors[0])));
      else {
        out.push(s('rect', { x: r1(x + 0.6), y: GROUND - 34, width: r1(w / 2 - 0.6), height: 34, fill: c(p.colors[0]) }));
        out.push(s('rect', { x: r1(x + w / 2), y: GROUND - 34, width: r1(w / 2 - 0.6), height: 34, fill: c(p.colors[1]) }));
      }
      break;
    case 'bands':
      for (let i = 0, y = p.from; y < p.to - 1; y += 8, i += 1) out.push(band(y, Math.min(8, p.to - y), c(p.colors[i % p.colors.length])));
      break;
    case 'stripes': {
      // Çapraz şeritler; "ground" zemine kadar, "short" zemine ulaşmadan biter.
      const y0 = p.reach === 'ground' ? 78 : 82;
      const y1 = p.reach === 'ground' ? GROUND : 104;
      const sl = 5;
      out.push(band(y0 - sl, y1 - y0 + sl, c(p.colors[1])));
      for (let i = 0, y = y0; y < y1; y += 6, i += 1) {
        const yy = Math.min(y + 6, y1);
        out.push(s('polygon', { points: `${r1(x + 0.6)},${y} ${r1(x + w - 0.6)},${y - sl} ${r1(x + w - 0.6)},${yy - sl} ${r1(x + 0.6)},${yy}`, fill: c(p.colors[i % 2]) }));
      }
      break;
    }
    case 'writing':
      for (let i = 0; i < 3; i += 1) out.push(s('rect', { x: r1(x + w * 0.16), y: 50 + i * 8, width: r1(w * 0.68), height: 3.4, rx: 1, fill: c(p.color) }));
      break;
    case 'long-band':
      out.push(band(54, 58, c(p.color)), band(54, 5, c(p.edge)), band(107, 5, c(p.edge)));
      break;
    default: break;
  }
  return out;
}

function poleBase(g, base) {
  const { x, w, top } = g;
  const conc = col('beton');
  switch (base) {
    case 'block':
      return [s('rect', { x: r1(x - 8), y: 106, width: r1(w + 16), height: 20, rx: 2, fill: conc, stroke: INK, 'stroke-width': 1.2 })];
    case 'blocks-wood':
      return [
        s('rect', { x: r1(x - 10), y: 104, width: 9, height: 22, rx: 1, fill: conc, stroke: INK, 'stroke-width': 1.2 }),
        s('rect', { x: r1(x + w + 1), y: 104, width: 9, height: 22, rx: 1, fill: conc, stroke: INK, 'stroke-width': 1.2 }),
      ];
    case 'stobie':
      // Çelik yan parçalar ve beton dolgu.
      return [
        s('rect', { x: r1(x - 2.5), y: top, width: 4, height: GROUND - top, fill: col('koyu gri') }),
        s('rect', { x: r1(x + w - 1.5), y: top, width: 4, height: GROUND - top, fill: col('koyu gri') }),
      ];
    case 'sleeve':
      // Uzun kare kesitli koruyucu kılıf.
      return [s('rect', { x: r1(x - 4), y: 64, width: r1(w + 8), height: 62, rx: 1, fill: col('zeytin-kahverengi'), stroke: INK, 'stroke-width': 1.2 })];
    default: return [];
  }
}

// Gövde üzerindeki etiketler. Harf ve rakamlar örnektir; yalnızca kayıtta adı geçen yazılar olduğu gibi yazılır.
function poleLabel(g, l) {
  const cx = g.x + g.w / 2;
  const cy = 50;
  const out = [];
  if (l.kind === 'pair') {
    out.push(s('rect', { x: r1(cx - 9), y: cy - 6, width: 8, height: 12, rx: 1, fill: col(l.colors[0]), stroke: INK, 'stroke-width': 1 }));
    out.push(s('rect', { x: r1(cx + 1), y: cy - 6, width: 8, height: 12, rx: 1, fill: col(l.colors[1]), stroke: INK, 'stroke-width': 1 }));
  } else if (l.kind === 'rect') {
    out.push(s('rect', { x: r1(cx - l.w / 2), y: cy - l.h / 2, width: l.w, height: l.h, rx: 1, fill: col(l.color), stroke: INK, 'stroke-width': 1 }));
    if (l.text === 'name') out.push(bar(cx - l.w * 0.32, cy - 2.5, l.w * 0.64, 5, INK, 0.85));
    else if (l.text) out.push(label(l.text, cx, cy + l.h * 0.26, fit(l.text, l.w - 3, l.h * 0.62, 6), l.color === 'siyah' ? PAPER : INK));
  } else if (l.kind === 'round') {
    out.push(s('circle', { cx, cy, r: l.r, fill: col(l.color), stroke: INK, 'stroke-width': 1 }));
  } else if (l.kind === 'q') {
    // Siyah-sarı dikey etiket ve küçük Q harfi.
    out.push(s('rect', { x: cx - 6, y: cy - 14, width: 12, height: 28, rx: 1, fill: col('siyah'), stroke: INK, 'stroke-width': 1 }));
    out.push(s('rect', { x: cx - 6, y: cy, width: 12, height: 14, fill: col('sarı') }));
    out.push(label('Q', cx, cy - 3, 10, col('sarı')));
    out.push(bar(cx - 3.5, cy + 4, 7, 2, INK, 0.85), bar(cx - 3.5, cy + 8, 7, 2, INK, 0.85));
  } else if (l.kind === 'warning') {
    const w = 26;
    const h = 30;
    out.push(s('rect', { x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: 1.5, fill: col(l.color), stroke: INK, 'stroke-width': 1.2 }));
    const bolt = (bx, by, k) => s('polygon', { points: `${r1(bx + 2 * k)},${r1(by - 8 * k)} ${r1(bx - 4 * k)},${r1(by + k)} ${r1(bx)},${r1(by + k)} ${r1(bx - 2 * k)},${r1(by + 8 * k)} ${r1(bx + 4 * k)},${r1(by - k)} ${r1(bx + k)},${r1(by - k)}`, fill: INK });
    if (l.symbol === 'lightning') {
      out.push(bolt(cx, cy, 1.2));
    } else if (l.symbol === 'lightning-person') {
      out.push(bolt(cx - 6, cy - 5, 0.8));
      out.push(s('circle', { cx: cx + 5, cy: cy - 5, r: 2.6, fill: INK }));
      out.push(s('path', { d: `M${cx + 5} ${cy - 2} V${cy + 6} M${cx + 5} ${cy} L${cx} ${cy + 4} M${cx + 5} ${cy} L${cx + 10} ${cy + 3} M${cx + 5} ${cy + 6} L${cx + 1} ${cy + 12} M${cx + 5} ${cy + 6} L${cx + 9} ${cy + 12}`, stroke: INK, 'stroke-width': 1.8, 'stroke-linecap': 'round', fill: 'none' }));
    } else if (l.symbol === 'skull') {
      out.push(s('circle', { cx, cy: cy - 4, r: 7, fill: PAPER, stroke: INK, 'stroke-width': 1.4 }));
      out.push(s('rect', { x: cx - 3.5, y: cy + 1, width: 7, height: 5, fill: PAPER, stroke: INK, 'stroke-width': 1.2 }));
      out.push(s('circle', { cx: cx - 2.6, cy: cy - 4, r: 1.6, fill: INK }), s('circle', { cx: cx + 2.6, cy: cy - 4, r: 1.6, fill: INK }));
      out.push(bar(cx - 7, cy + 9.5, 14, 2.6, INK, 0.85));
    }
  }
  return out;
}

// Lamba üzerindeki etiket (dikey ya da yatay).
function lampLabel(g, l) {
  const cx = g.x + g.w / 2;
  const cy = g.top + (l.vertical ? 22 : 16);
  const size = fit(l.text, (l.vertical ? l.h : l.w) - 3, l.vertical ? l.w * 0.8 : l.h * 0.66, 6);
  const out = [s('rect', { x: r1(cx - l.w / 2), y: cy - l.h / 2, width: l.w, height: l.h, rx: 1, fill: col(l.color), stroke: INK, 'stroke-width': 1 })];
  out.push(s('text', {
    x: r1(cx),
    y: r1(cy + size * 0.34),
    'text-anchor': 'middle',
    'font-size': size,
    'font-weight': 700,
    fill: INK,
    transform: l.vertical ? `rotate(-90 ${r1(cx)} ${cy})` : null,
  }, String(l.text)));
  return out;
}

// Direk başlığı, travers, izolatör ve lamba kolu düzenleri.
function poleTop(g, top) {
  const cx = g.x + g.w / 2;
  const t = g.top;
  const out = [];
  const arm = (x1, x2, y, colour = INK, w = 4) => stick(x1, y, x2, y, colour, w);
  switch (top) {
    case 'prong3':
      for (const dx of [-22, 0, 22]) out.push(stick(cx, t + 4, cx + dx, t - 14, INK, 3.5), insulator(cx + dx, t - 17));
      break;
    case 'l-arm':
      out.push(arm(cx - 4, cx + 44, t + 8), stick(cx + 44, t + 8, cx + 44, t + 36));
      out.push(insulator(cx + 44, t + 5), insulator(cx + 44, t + 39));
      break;
    case 'brace-arms':
      out.push(arm(cx - 46, cx + 46, t + 6), stick(cx, t + 30, cx - 30, t + 6, INK, 2.5), stick(cx, t + 30, cx + 30, t + 6, INK, 2.5));
      out.push(...pin(cx - 44, t + 6), pin(cx + 44, t + 6), pin(cx, t + 6));
      break;
    case 'lamp-2':
      // Tepeye yakın çift bağlantılı lamba kolu.
      out.push(stick(cx + 4, t + 4, cx + 50, t - 6, INK, 3), stick(cx + 4, t + 14, cx + 50, t + 2, INK, 3));
      out.push(s('ellipse', { cx: cx + 58, cy: t - 3, rx: 10, ry: 4.5, fill: PAPER, stroke: INK, 'stroke-width': 1.5 }));
      break;
    case 'cap':
      out.push(s('rect', { x: r1(g.x - 1.5), y: t - 5, width: r1(g.w + 3), height: 8, rx: 1.5, fill: col('siyah'), stroke: INK, 'stroke-width': 1 }));
      break;
    case 'harp': {
      // Arpı andıran metal taşıyıcı: kavisli çerçeve, üst çubuk ve dikey teller.
      out.push(s('path', { d: `M${cx} ${t + 16} C${cx + 34} ${t + 16} ${cx + 40} ${t - 8} ${cx + 30} ${t - 22}`, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }));
      out.push(stick(cx, t - 12, cx + 30, t - 22, INK, 3));
      const bottoms = [t + 14, t + 11, t + 4];
      [8, 16, 24].forEach((dx, i) => out.push(stick(cx + dx, t - 12 - dx / 3, cx + dx, bottoms[i], col('gri'), 1.8)));
      out.push(insulator(cx + 31, t - 25));
      break;
    }
    case 'five-vertical':
      out.push(arm(cx - 34, cx + 34, t + 4));
      for (const dx of [-28, -14, 0, 14, 28]) out.push(...pin(cx + dx, t + 4));
      break;
    case 'birds':
      // Kuş sırası gibi ince beyaz izolatörlar: iki travers üzerinde küçük beyaz çubuklar.
      for (const y of [t + 2, t + 18]) {
        out.push(arm(cx - 44, cx + 44, y, col('koyu gri'), 3));
        for (const dx of [-38, -23, -8, 8, 23, 38]) {
          out.push(s('rect', { x: cx + dx - 1.6, y: y - 9, width: 3.2, height: 9, rx: 1.6, fill: PAPER, stroke: INK, 'stroke-width': 1 }));
        }
      }
      break;
    case 'inverted-triangle':
      out.push(arm(cx - 42, cx + 42, t - 2), stick(cx, t + 26, cx - 28, t - 2, INK, 2.5), stick(cx, t + 26, cx + 28, t - 2, INK, 2.5));
      out.push(...pin(cx - 40, t - 2), pin(cx + 40, t - 2), pin(cx, t - 2));
      break;
    case 'arrow-plate':
      // En üst plaka ve üzerinde turuncu ok.
      out.push(s('rect', { x: cx - 13, y: t - 8, width: 26, height: 8, rx: 1, fill: col('açık'), stroke: INK, 'stroke-width': 1.2 }));
      out.push(s('path', { d: `M${cx - 18} ${t - 15} H${cx + 12} M${cx + 4} ${t - 22} L${cx + 14} ${t - 15} L${cx + 4} ${t - 8}`, fill: 'none', stroke: col('turuncu'), 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      break;
    case 'angle-120':
      // Yaklaşık 120 derecelik açılı bağlantı kolu.
      out.push(stick(cx, t + 12, cx + 40, t - 10, INK, 4), stick(cx, t + 2, cx + 20, t - 1, INK, 2));
      out.push(insulator(cx + 42, t - 12));
      break;
    case 'right-angle':
      // Küçük, dik açılı bağlantılar.
      out.push(arm(cx - 30, cx + 30, t + 6, INK, 3), stick(cx - 30, t + 6, cx - 30, t - 8, INK, 3), stick(cx + 30, t + 6, cx + 30, t - 8, INK, 3));
      out.push(insulator(cx - 30, t - 11), insulator(cx + 30, t - 11));
      break;
    case 'plus': {
      // Direğin yanındaki artı biçimli taşıyıcı.
      const px = cx + 36;
      const py = t + 14;
      out.push(stick(cx, py, px, py, INK, 3), arm(px - 16, px + 16, py, INK, 3), stick(px, py - 16, px, py + 16, INK, 3));
      for (const [dx, dy] of [[-16, 0], [16, 0], [0, -16], [0, 16]]) out.push(insulator(px + dx, py + dy));
      break;
    }
    case 'plate':
      // Trafoyu taşıyan ahşap plaka.
      out.push(s('rect', { x: cx + 8, y: t + 2, width: 40, height: 30, rx: 2, fill: col('ahsap'), stroke: INK, 'stroke-width': 1.2 }));
      out.push(s('rect', { x: cx + 16, y: t - 8, width: 24, height: 22, rx: 3, fill: col('gri'), stroke: INK, 'stroke-width': 1.2 }));
      break;
    case 'lamp-insulators':
      // Küçük lamba biçimli izolatörler.
      out.push(arm(cx - 34, cx + 34, t + 4));
      for (const dx of [-24, 0, 24]) {
        out.push(stick(cx + dx, t + 4, cx + dx, t - 4, INK, 2.5));
        out.push(s('circle', { cx: cx + dx, cy: t - 9, r: 5, fill: PAPER, stroke: INK, 'stroke-width': 1.4 }));
      }
      break;
    case 'transformer-numbers':
      // Trafo, üzerinde sarı numaralar ve siyah bağlantılar.
      out.push(s('rect', { x: cx + 8, y: t + 2, width: 40, height: 32, rx: 3, fill: col('gri'), stroke: INK, 'stroke-width': 1.2 }));
      out.push(label('123', cx + 28, t + 23, 13, col('sarı')));
      out.push(stick(cx + 8, t + 22, cx - 14, t + 30, col('siyah'), 2.5), stick(cx + 8, t + 28, cx - 14, t + 40, col('siyah'), 2.5));
      break;
    case 'long-arms':
      // Direk başlığının altında çok uzun destek kolları.
      out.push(arm(cx - 40, cx + 40, t + 2), stick(cx, t + 62, cx - 38, t + 2, INK, 3), stick(cx, t + 62, cx + 38, t + 2, INK, 3));
      out.push(...pin(cx - 38, t + 2), pin(cx + 38, t + 2), pin(cx, t + 2));
      break;
    case 'insulators-1-2':
      // Simetrik yatay kolda bir yanda bir, diğer yanda iki izolatör.
      out.push(arm(cx - 40, cx + 40, t + 4), pin(cx - 36, t + 4), pin(cx + 26, t + 4), pin(cx + 36, t + 4));
      break;
    case 'insulators-2-1':
      out.push(arm(cx - 40, cx + 40, t + 4), pin(cx - 36, t + 4), pin(cx - 26, t + 4), pin(cx + 36, t + 4));
      break;
    case 'rect-attachment':
      // Yatay kolun altında dikdörtgen ek parça.
      out.push(arm(cx - 36, cx + 36, t + 4));
      out.push(s('rect', { x: cx - 11, y: t + 6, width: 22, height: 14, rx: 1, fill: col('açık'), stroke: INK, 'stroke-width': 1.2 }));
      break;
    case 'lamp':
      out.push(...lampArm(cx, t));
      break;
    case 'lamp-rings':
      // Aydınlatma kolundaki iki küçük halka.
      out.push(...lampArm(cx, t));
      out.push(s('circle', { cx: cx + 21, cy: t - 7.4, r: 3.4, fill: PAPER, stroke: INK, 'stroke-width': 1.6 }));
      out.push(s('circle', { cx: cx + 34, cy: t - 9.7, r: 3.4, fill: PAPER, stroke: INK, 'stroke-width': 1.6 }));
      break;
    case 'lamp-triangle':
      // Aydınlatma kolundaki üçgen metal destek.
      out.push(...lampArm(cx, t));
      out.push(s('polygon', { points: `${cx + 3},${t + 24} ${cx + 3},${t - 2} ${cx + 30},${t - 8}`, fill: col('gri'), stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
      break;
    case 'insulators-2-1-brace':
      // 2+1 izolatör düzeni ve uzun çapraz ahşap destek.
      out.push(arm(cx - 40, cx + 40, t + 4, col('ahsap'), 4), pin(cx - 36, t + 4), pin(cx - 26, t + 4), pin(cx + 36, t + 4));
      out.push(stick(cx - 46, GROUND, cx + 28, t + 6, col('ahsap'), 5));
      break;
    case 'parallel-crossarms':
      // İki paralel üst traversli ince metal direk.
      out.push(arm(cx - 40, cx + 40, t + 2, col('koyu gri'), 3), arm(cx - 40, cx + 40, t + 16, col('koyu gri'), 3));
      for (const dx of [-38, 38]) out.push(insulator(cx + dx, t - 1), insulator(cx + dx, t + 13));
      break;
    case 'lamp-boomerang':
      // Bumerangı andıran sac taşıyıcılı sokak lambası.
      out.push(s('polygon', { points: `${cx - 4},${t + 18} ${cx - 10},${t + 4} ${cx + 50},${t - 10} ${cx + 44},${t + 2}`, fill: col('gri'), stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
      out.push(s('ellipse', { cx: cx + 56, cy: t - 7, rx: 10, ry: 4.5, fill: PAPER, stroke: INK, 'stroke-width': 1.5 }));
      break;
    case 'lamp-sail':
      // Yelkenli biçimli sokak lambası.
      out.push(...lampArm(cx, t));
      out.push(s('polygon', { points: `${cx + 3},${t - 1} ${cx + 44},${t - 10} ${cx + 3},${t + 34}`, fill: col('açık'), stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
      break;
    case 'lamp-wave':
      // Dalga biçimli sokak lambası.
      out.push(s('path', { d: `M${cx} ${t + 14} C${cx + 14} ${t - 8} ${cx + 26} ${t + 10} ${cx + 40} ${t - 6} S${cx + 52} ${t - 12} ${cx + 54} ${t - 10}`, fill: 'none', stroke: INK, 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
      out.push(s('ellipse', { cx: cx + 62, cy: t - 9, rx: 10, ry: 4.5, fill: PAPER, stroke: INK, 'stroke-width': 1.5 }));
      break;
    case 'lamp-trapezoid':
      // Yeşil lambadaki trapez sac destek.
      out.push(...lampArm(cx, t, 52, col('yeşil')));
      out.push(s('polygon', { points: `${cx + 3},${t - 1} ${cx + 32},${t - 8} ${cx + 26},${t + 16} ${cx + 3},${t + 22}`, fill: col('gri'), stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
      break;
    case 'a-frame-bar':
      // A biçimli üst taşıyıcı ve alt izolatörler için ayrı yatay çubuk.
      out.push(arm(cx - 16, cx + 16, t - 14, INK, 3), stick(cx - 16, t - 14, cx, t + 12, INK, 3), stick(cx + 16, t - 14, cx, t + 12, INK, 3));
      out.push(arm(cx - 46, cx + 46, t + 4), pin(cx - 44, t + 4), pin(cx + 44, t + 4), pin(cx, t - 14));
      break;
    case 'alt-three':
      // Tepedeki üç yatay izolatörün sağ-sol dönüşümlü dizilmesi.
      out.push(stick(cx, t - 4, cx - 26, t - 4, INK, 3), stick(cx, t - 13, cx + 26, t - 13, INK, 3), stick(cx, t - 22, cx - 26, t - 22, INK, 3));
      out.push(stick(cx, t, cx, t - 22, INK, 3));
      out.push(insulator(cx - 28, t - 4), insulator(cx + 28, t - 13), insulator(cx - 28, t - 22));
      break;
    case 'up-angled-arms':
      // Üst traversin yanlarındaki yukarı açılı bobin/izolatör kolları.
      out.push(arm(cx - 32, cx + 32, t + 6), stick(cx - 32, t + 6, cx - 52, t - 12, INK, 3), stick(cx + 32, t + 6, cx + 52, t - 12, INK, 3));
      out.push(insulator(cx - 54, t - 14, 3.4), insulator(cx + 54, t - 14, 3.4), pin(cx, t + 6));
      break;
    case 'hanging-2':
      // İki sarkık izolatör.
      out.push(arm(cx - 30, cx + 30, t - 2));
      for (const dx of [-22, 22]) out.push(stick(cx + dx, t - 2, cx + dx, t + 12, INK, 2), insulator(cx + dx, t + 15, 3.2));
      break;
    default: break;
  }
  return out;
}

function poleOne(d, cx) {
  const g = poleShaft(d, cx);
  const out = [];
  const wood = col('ahsap');
  if (g.twin) {
    // Yan yana çift beton direk ve üstlerinde ortak travers.
    for (const x of [g.x, g.x + 17]) {
      out.push(s('rect', { x, y: g.top, width: 11, height: GROUND - g.top, rx: 1.5, fill: g.fill, stroke: INK, 'stroke-width': 1.2 }));
    }
    out.push(stick(cx - 26, g.top + 4, cx + 26, g.top + 4, INK, 4), pin(cx - 24, g.top + 4), pin(cx + 24, g.top + 4));
    return out;
  }
  if (g.lattice) {
    // Merdiven ya da kafes biçimli metal direk.
    out.push(stick(g.x, g.top, g.x, GROUND, INK, 3), stick(g.x + g.w, g.top, g.x + g.w, GROUND, INK, 3));
    for (let i = 0, y = g.top; y < GROUND - 6; y += 12, i += 1) {
      out.push(stick(i % 2 === 0 ? g.x : g.x + g.w, y, i % 2 === 0 ? g.x + g.w : g.x, y + 12, INK, 2));
    }
    out.push(stick(cx - 24, g.top + 4, cx + 24, g.top + 4, INK, 3.5), pin(cx - 22, g.top + 4), pin(cx + 22, g.top + 4));
    return out;
  }
  if (g.aframe) {
    // Ahşap A biçimli direk.
    out.push(stick(cx, g.top, cx - 26, GROUND, wood, 7), stick(cx, g.top, cx + 26, GROUND, wood, 7), stick(cx - 17, 88, cx + 17, 88, wood, 5));
    out.push(stick(cx - 30, g.top + 2, cx + 30, g.top + 2, INK, 3.5), pin(cx - 28, g.top + 2), pin(cx + 28, g.top + 2));
    return out;
  }
  if (g.curved) {
    // Doğal ağaç gövdesi gibi belirgin eğri ahşap direk.
    out.push(s('path', { d: `M${cx - 8} ${GROUND} C${cx - 24} 96 ${cx + 22} 72 ${cx + 4} ${g.top}`, fill: 'none', stroke: wood, 'stroke-width': 11, 'stroke-linecap': 'round' }));
    out.push(stick(cx - 20, g.top + 6, cx + 26, g.top + 6, INK, 3.5), pin(cx - 18, g.top + 6), pin(cx + 24, g.top + 6));
    return out;
  }
  if (g.pylon) {
    // Kırsalda iri yüksek gerilim hattı taşıyıcısı.
    out.push(stick(cx - 8, g.top, cx - 32, GROUND, INK, 3), stick(cx + 8, g.top, cx + 32, GROUND, INK, 3));
    for (let i = 0, y = g.top; y < GROUND - 10; y += 16, i += 1) {
      const a = 8 + ((y - g.top) / (GROUND - g.top)) * 24;
      const b = 8 + ((y + 16 - g.top) / (GROUND - g.top)) * 24;
      out.push(stick(cx - a, y, cx + b, y + 16, INK, 1.8), stick(cx + a, y, cx - b, y + 16, INK, 1.8));
    }
    out.push(stick(cx - 54, 34, cx + 54, 34, INK, 3.5), stick(cx - 42, 58, cx + 42, 58, INK, 3.5));
    for (const dx of [-52, 52]) out.push(insulator(cx + dx, 40, 3));
    for (const dx of [-40, 40]) out.push(insulator(cx + dx, 64, 3));
    return out;
  }
  const body = g.octagon
    ? s('polygon', { points: octPts(g), fill: g.fill })
    : s('rect', { x: r1(g.x), y: g.top, width: r1(g.w), height: GROUND - g.top, rx: g.rx, fill: g.fill });
  out.push(body);
  if (d.detail) out.push(...poleDetail(g, d.detail));
  if (d.paint) out.push(...polePaint(g, d.paint));
  if (d.base) out.push(...poleBase(g, d.base));
  out.push(g.octagon
    ? s('polygon', { points: octPts(g), fill: 'none', stroke: INK, 'stroke-width': 1.2, 'stroke-linejoin': 'round' })
    : s('rect', { x: r1(g.x), y: g.top, width: r1(g.w), height: GROUND - g.top, rx: g.rx, fill: 'none', stroke: INK, 'stroke-width': 1.2 }));
  if (d.label && d.label.kind !== 'lamp') out.push(...poleLabel(g, d.label));
  if (d.top) out.push(...poleTop(g, d.top));
  if (d.label && d.label.kind === 'lamp') out.push(...lampLabel(g, d.label));
  return out;
}

// Yol çizgisi desenleri (dikey şerit üzerinde): [çizgi boyu, boşluk].
const ROAD_PATTERN = { dashed: [12, 8], long: [26, 14], short: [6, 5], pieces: [9, 4], dots: [2, 5] };
const ROAD_Y0 = 12;
const ROAD_Y1 = 120;

function roadLine(x, spec, width = 4) {
  const colour = spec.faint ? ROAD_FAINT : col(spec.color, PAPER);
  const opacity = spec.faint ? 0.6 : 1;
  const out = [];
  if (spec.pattern === 'double') {
    for (const dx of [-width - 1.5, 1.5]) out.push(s('rect', { x: r1(x + dx), y: ROAD_Y0, width, height: ROAD_Y1 - ROAD_Y0, fill: colour, opacity }));
    return out;
  }
  if (spec.pattern === 'squares') {
    for (let y = ROAD_Y0; y + 5 <= ROAD_Y1; y += 9) out.push(s('rect', { x: r1(x - 2.5), y, width: 5, height: 5, fill: colour, opacity }));
    return out;
  }
  const pat = ROAD_PATTERN[spec.pattern];
  if (!pat) {
    out.push(s('rect', { x: r1(x - width / 2), y: ROAD_Y0, width, height: ROAD_Y1 - ROAD_Y0, fill: colour, opacity }));
    return out;
  }
  const [on, off] = pat;
  for (let y = ROAD_Y0; y < ROAD_Y1; y += on + off) {
    out.push(s('rect', { x: r1(x - width / 2), y, width, height: Math.min(on, ROAD_Y1 - y), fill: colour, opacity }));
    if (spec.reflectors && y + on + off / 2 < ROAD_Y1) {
      out.push(s('circle', { cx: r1(x), cy: r1(y + on + off / 2), r: 2.4, fill: '#fff3b0', stroke: INK, 'stroke-width': 0.8 }));
    }
  }
  return out;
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

  // Direk: gövde kesiti, ayrıntı, boya, etiket, başlık ve taban.
  pole(d) {
    const out = [s('line', { x1: 24, y1: GROUND, x2: 216, y2: GROUND, stroke: INK, 'stroke-width': 1.5, opacity: 0.45 })];
    if (d.second) {
      // Ardışık iki direk: ikincisi kendi başlığıyla çizilir.
      out.push(...poleOne(d, 70), ...poleOne({ ...d, ...d.second, paint: null, label: null, detail: null, base: null }, 170));
    } else {
      out.push(...poleOne(d, 120));
    }
    return out;
  },

  // Yol çizgisi: kenar, orta, bisiklet şeridi ve özel yol işaretleri (üstten görünüm).
  road(d) {
    const out = [s('rect', { x: 22, y: 8, width: 196, height: 116, rx: 4, fill: ROAD })];
    if (d.outer) out.push(...roadLine(30, d.outer, 2), ...roadLine(210, d.outer, 2));
    if (d.edge) out.push(...roadLine(40, d.edge), ...roadLine(200, d.edge));
    if (d.bike) {
      const c = col(d.bike.color, PAPER);
      for (const x of [58, 182]) out.push(s('rect', { x: x - 1, y: ROAD_Y0, width: 2, height: ROAD_Y1 - ROAD_Y0, fill: c }));
      for (const x of [49, 191]) {
        out.push(s('circle', { cx: x - 4.5, cy: 64, r: 3.2, fill: 'none', stroke: c, 'stroke-width': 1.4 }));
        out.push(s('circle', { cx: x + 4.5, cy: 64, r: 3.2, fill: 'none', stroke: c, 'stroke-width': 1.4 }));
        out.push(s('path', { d: `M${x - 4.5} 64 L${x} 58.5 L${x + 4.5} 64 M${x} 58.5 V64`, fill: 'none', stroke: c, 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      }
    }
    const c = d.centre;
    if (c && c.kind === 'triple') {
      out.push(...roadLine(113, { color: c.outer, pattern: 'solid' }, 3), ...roadLine(127, { color: c.outer, pattern: 'solid' }, 3));
      out.push(...roadLine(120, { color: c.inner, pattern: c.innerPattern }, 3));
    } else if (c && c.kind === 'pair') {
      out.push(...roadLine(116, { color: c.colors[0], pattern: 'solid' }, 3), ...roadLine(124, { color: c.colors[1], pattern: 'solid' }, 3));
    } else if (c) {
      out.push(...roadLine(120, c, c.thick ? 8 : 4));
    }
    if (d.square) out.push(s('rect', { x: 102, y: 42, width: 36, height: 36, fill: 'none', stroke: col(d.square.color, PAPER), 'stroke-width': 4 }));
    if (d.blocks) {
      for (let i = 0; i < 3; i += 1) {
        for (const x of [94, 122]) out.push(s('rect', { x, y: 34 + i * 24, width: 24, height: 18, rx: 1, fill: col(d.blocks.color) }));
      }
    }
    if (d.bump) {
      for (let i = 0, x = 44; x < 196; x += 12, i += 1) out.push(s('rect', { x, y: 84, width: 12, height: 10, fill: col(d.bump.colors[i % 2]) }));
    }
    if (d.crossing) {
      for (let i = 0, x = 46; x < 194; x += 16, i += 1) {
        out.push(s('rect', { x, y: 76, width: 8, height: 28, fill: col(d.crossing.alt && i % 2 === 1 ? d.crossing.alt : d.crossing.color) }));
      }
    }
    if (d.km) {
      // Yol kenarındaki kilometre işareti.
      out.push(stick(11, 124, 11, 58, INK, 2.5));
      out.push(s('rect', { x: 4, y: 44, width: 14, height: 16, rx: 1.5, fill: PAPER, stroke: INK, 'stroke-width': 1.2 }));
      out.push(bar(6.5, 50, 9, 3, INK, 0.85));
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
  svg.append(...draw(d).flat(Infinity).filter(Boolean));
  return svg;
}
