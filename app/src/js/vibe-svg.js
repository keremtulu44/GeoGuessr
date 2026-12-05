// Şekilsel alfabe analizi, güneş/yarımküre pusulası ve mimari/çevre hissiyatı SVG çizimleri.
// Tümü dış kaynaksız, net ve öğretici vektör çizimlerdir.

const NS = 'http://www.w3.org/2000/svg';

function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined && v !== false) el.setAttribute(k, String(v));
  }
  for (const k of kids.flat()) {
    if (k === null || k === undefined || k === false) continue;
    el.append(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k);
  }
  return el;
}

/**
 * Şekilsel alfabe analiz kartı (260x104):
 * Harfleri büyük gösterir ve hangi görsel özelliğe bakılacağını renkli vurgular.
 */
export function renderScriptCardSvg(script, { hideHint = false } = {}) {
  const kind = script.svg_kind || 'zh';
  const svg = s('svg', {
    class: 'vibe-svg script-svg',
    viewBox: '0 0 260 104',
    role: 'img',
    'aria-label': hideHint ? 'Yazı örneği' : `${script.name_tr} şekil analizi`,
  });

  // Kart zemini (sokak tabelası hissi)
  const bgMap = {
    zh: '#14532d', jp: '#1e3a8a', kr: '#0f3d7a',
    hi: '#1e293b', th: '#1e3a5f', kh: '#14532d', si: '#312e81',
    cyrl: '#1d4ed8', gr: '#1e40af', nordic: '#0f4c81', ce: '#1e293b', tr: '#0c4a6e',
  };
  const bg = bgMap[kind] || '#1e293b';
  svg.append(
    s('rect', { x: 2, y: 2, width: 256, height: 100, rx: 14, fill: bg, stroke: '#ffffff', 'stroke-width': 2.5 }),
    s('rect', { x: 7, y: 7, width: 246, height: 90, rx: 10, fill: 'none', stroke: 'rgba(255,255,255,0.35)', 'stroke-width': 1.2 }),
  );

  // Örnek yazı
  const sample = script.sample_text || '';
  const fontSize = sample.length > 18 ? 16 : sample.length > 12 ? 21 : 28;
  svg.append(
    s('text', {
      x: 130,
      y: hideHint ? 62 : 52,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': fontSize,
      'font-weight': 800,
      'font-family': 'system-ui, -apple-system, "Noto Sans", sans-serif',
      'letter-spacing': kind === 'kr' ? 2 : 0.8,
    }, sample),
  );

  // Şekil vurgusu — ipucu gizliyken (soru anında) cevap veren etiketi çizme!
  if (!hideHint) {
    if (kind === 'hi') {
      // Devanagari üst "çamaşır ipi" çizgisi vurgusu
      svg.append(
        s('line', { x1: 52, y1: 27, x2: 208, y2: 27, stroke: '#FFC800', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#FFC800', 'font-size': 11, 'font-weight': 800 }, '▲ Üstte düz "çamaşır ipi" çizgisi'),
      );
    } else if (kind === 'kr') {
      // Korece yuvarlak halkalar + ayrı bloklar
      svg.append(
        s('circle', { cx: 68, cy: 43, r: 13, fill: 'none', stroke: '#58CC02', 'stroke-width': 2.5, 'stroke-dasharray': '4 3' }),
        s('circle', { cx: 162, cy: 43, r: 13, fill: 'none', stroke: '#58CC02', 'stroke-width': 2.5, 'stroke-dasharray': '4 3' }),
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#86efac', 'font-size': 11, 'font-weight': 800 }, '○ Yuvarlak halkalar (ㅇ) + ayrı bloklar'),
      );
    } else if (kind === 'jp') {
      svg.append(
        s('rect', { x: 124, y: 24, width: 92, height: 34, rx: 10, fill: 'none', stroke: '#FFC800', 'stroke-width': 2.2, 'stroke-dasharray': '5 3' }),
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#fde047', 'font-size': 11, 'font-weight': 800 }, '〰 Kıvrımlı / eğimli hiragana (の・あ・ゆ)'),
      );
    } else if (kind === 'zh') {
      svg.append(
        s('rect', { x: 40, y: 23, width: 180, height: 36, rx: 4, fill: 'none', stroke: '#38bdf8', 'stroke-width': 2, 'stroke-dasharray': '6 3' }),
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#7dd3fc', 'font-size': 11, 'font-weight': 800 }, '▢ Yoğun, köşeli, düz çizgiler — yuvarlak yok'),
      );
    } else if (kind === 'th') {
      svg.append(
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#fde047', 'font-size': 11, 'font-weight': 800 }, '• Küçük yuvarlak kafalar, boşluksuz dikey akış'),
      );
    } else if (kind === 'kh') {
      svg.append(
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#fca5a5', 'font-size': 11, 'font-weight': 800 }, '♛ Süslü kıvrımlar + şapkalı üst & alt uzantı'),
      );
    } else if (kind === 'si') {
      svg.append(
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#67e8f9', 'font-size': 11, 'font-weight': 800 }, '◌ Tamamen yuvarlak, balonumsu kıvrımlar'),
      );
    } else {
      const badgeText = {
        cyrl: 'Д · Ж · И · Я  |  UA: І/Ї  |  MN: Ө/Ү',
        gr: 'Δ · Σ · Θ · Λ · Ω  (Matematik sembolü hissi)',
        nordic: 'Ø / Æ = NO · DK   |   Ä / Ö = SE · FI',
        ce: 'Ł=PL · Ř/Ů=CZ · Ő/Ű=HU · Ă/Ș/Ț=RO',
        tr: 'Ğ · Ş · İ · ı  (Büyük noktalı İ + Ğ)',
      }[kind] || '';
      svg.append(
        s('text', { x: 130, y: 84, 'text-anchor': 'middle', fill: '#fde047', 'font-size': 10.5, 'font-weight': 800 }, badgeText),
      );
    }
  }
  return svg;
}

/**
 * Güneş & Yarımküre pusula şeması (220x136)
 * eq: 'north' | 'south' | 'crosses' | 'both'
 */
export function renderSolarCompassSvg(eq = 'north', { hideAnswer = false } = {}) {
  const svg = s('svg', {
    class: 'vibe-svg solar-svg',
    viewBox: '0 0 220 136',
    role: 'img',
    'aria-label': 'Güneş ve yarımküre pusulası',
  });

  // Gökyüzü + pusula zemini
  svg.append(
    s('rect', { x: 2, y: 2, width: 216, height: 132, rx: 16, fill: '#f0f9ff', stroke: '#bae6fd', 'stroke-width': 2 }),
    s('circle', { cx: 74, cy: 68, r: 44, fill: '#ffffff', stroke: '#94a3b8', 'stroke-width': 2 }),
    s('line', { x1: 74, y1: 28, x2: 74, y2: 108, stroke: '#e2e8f0', 'stroke-width': 1.5 }),
    s('line', { x1: 34, y1: 68, x2: 114, y2: 68, stroke: '#e2e8f0', 'stroke-width': 1.5 }),
    s('text', { x: 74, y: 20, 'text-anchor': 'middle', fill: '#ef4444', 'font-size': 12, 'font-weight': 900 }, 'K (N)'),
    s('text', { x: 74, y: 126, 'text-anchor': 'middle', fill: '#334155', 'font-size': 12, 'font-weight': 900 }, 'G (S)'),
    s('text', { x: 22, y: 72, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 10, 'font-weight': 700 }, 'B'),
    s('text', { x: 126, y: 72, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 10, 'font-weight': 700 }, 'D'),
  );

  // Güneş konumu ve gölge oku
  const sunY = eq === 'north' ? 96 : eq === 'south' ? 40 : 68;
  const shadowEndY = eq === 'north' ? 40 : eq === 'south' ? 96 : 68;

  // Güneş ışınları + disk
  const rays = [0, 45, 90, 135, 180, 225, 270, 315];
  for (const deg of rays) {
    const rad = (deg * Math.PI) / 180;
    svg.append(s('line', {
      x1: (74 + Math.cos(rad) * 11).toFixed(1),
      y1: (sunY + Math.sin(rad) * 11).toFixed(1),
      x2: (74 + Math.cos(rad) * 15).toFixed(1),
      y2: (sunY + Math.sin(rad) * 15).toFixed(1),
      stroke: '#f59e0b',
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    }));
  }
  svg.append(s('circle', { cx: 74, cy: sunY, r: 9, fill: '#FFC800', stroke: '#d97706', 'stroke-width': 1.8 }));

  if (eq === 'north' || eq === 'south') {
    svg.append(
      s('line', { x1: 74, y1: 68, x2: 74, y2: shadowEndY, stroke: '#334155', 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: 0.7 }),
      s('circle', { cx: 74, cy: 68, r: 4, fill: '#0f172a' }),
    );
  }

  // Sağ açıklama bloğu
  const headline = hideAnswer
    ? (eq === 'north' ? 'Güneş GÜNEYDE' : eq === 'south' ? 'Güneş KUZEYDE' : 'Güneş TEPEDE')
    : (eq === 'north' ? 'Kuzey Yarımküre' : eq === 'south' ? 'Güney Yarımküre' : 'Ekvator / Tropik');
  const sub1 = eq === 'north' ? 'Güneş güneyde' : eq === 'south' ? 'Güneş kuzeyde' : 'Güneş tepeye yakın';
  const sub2 = eq === 'north' ? 'Gölge kuzeye düşer' : eq === 'south' ? 'Gölge güneye düşer' : 'Yarımküre tek başına ayırmaz';
  const badgeColor = eq === 'north' ? '#1CB0F6' : eq === 'south' ? '#58CC02' : '#f59e0b';

  svg.append(
    s('rect', { x: 136, y: 26, width: 74, height: 22, rx: 8, fill: badgeColor }),
    s('text', { x: 173, y: 41, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': 10, 'font-weight': 900 }, eq === 'north' ? 'KUZEY' : eq === 'south' ? 'GÜNEY' : 'TROPİK'),
    s('text', { x: 136, y: 68, fill: '#0f172a', 'font-size': 11, 'font-weight': 800 }, headline),
    s('text', { x: 136, y: 86, fill: '#475569', 'font-size': 9.5, 'font-weight': 600 }, sub1),
    s('text', { x: 136, y: 101, fill: '#475569', 'font-size': 9.5, 'font-weight': 600 }, sub2),
  );
  return svg;
}

/**
 * Mimari, Ev ve Çevre Hissiyatı Vektör Sahnesi (280x110)
 */
export function renderHouseVibeSvg(theme = 'uk_brick', { eq = 'north' } = {}) {
  const palettes = {
    uk_brick: { sky: '#dbeafe', ground: '#4d7c0f', road: '#334155', line: '#ffffff', wall: '#9a3412', roof: '#451a03', accent: '#e2e8f0', tree: '#15803d', kind: 'row' },
    ie_stone: { sky: '#e0f2fe', ground: '#22c55e', road: '#334155', line: '#facc15', wall: '#f8fafc', roof: '#334155', accent: '#94a3b8', tree: '#16a34a', kind: 'cottage' },
    nl_canal: { sky: '#dbeafe', ground: '#0284c7', road: '#b91c1c', line: '#ffffff', wall: '#991b1b', roof: '#1e293b', accent: '#ffffff', tree: '#15803d', kind: 'canal' },
    nordic_red: { sky: '#e0f2fe', ground: '#15803d', road: '#334155', line: '#facc15', wall: '#b91c1c', roof: '#1e293b', accent: '#ffffff', tree: '#065f46', kind: 'nordic' },
    alpine_chalet: { sky: '#bae6fd', ground: '#22c55e', road: '#334155', line: '#ffffff', wall: '#92400e', roof: '#451a03', accent: '#fef3c7', tree: '#065f46', kind: 'chalet' },
    med_white: { sky: '#bae6fd', ground: '#a3a36a', road: '#475569', line: '#ffffff', wall: '#ffffff', roof: '#0284c7', accent: '#2563eb', tree: '#4d7c0f', kind: 'med' },
    med_terracotta: { sky: '#fef3c7', ground: '#ca8a04', road: '#475569', line: '#ffffff', wall: '#fde68a', roof: '#c2410c', accent: '#166534', tree: '#3f6212', kind: 'med' },
    fr_stone: { sky: '#e0f2fe', ground: '#65a30d', road: '#334155', line: '#ffffff', wall: '#fef9c3', roof: '#7c2d12', accent: '#3b82f6', tree: '#15803d', kind: 'cottage' },
    de_roof: { sky: '#dbeafe', ground: '#65a30d', road: '#334155', line: '#ffffff', wall: '#f8fafc', roof: '#b91c1c', accent: '#facc15', tree: '#166534', kind: 'cottage' },
    panel_east_eu: { sky: '#e2e8f0', ground: '#65a30d', road: '#475569', line: '#ffffff', wall: '#fde68a', roof: '#9a3412', accent: '#38bdf8', tree: '#15803d', kind: 'panel' },
    east_asia_compact: { sky: '#e0f2fe', ground: '#64748b', road: '#334155', line: '#ffffff', wall: '#e2e8f0', roof: '#1e293b', accent: '#facc15', tree: '#166534', kind: 'compact' },
    se_asia_tropical: { sky: '#fef3c7', ground: '#b45309', road: '#475569', line: '#facc15', wall: '#fef08a', roof: '#9a3412', accent: '#16a34a', tree: '#15803d', kind: 'tropical' },
    steppe_yurt: { sky: '#bae6fd', ground: '#a3a33e', road: '#a16207', line: '#d97706', wall: '#ffffff', roof: '#e2e8f0', accent: '#dc2626', tree: '#65a30d', kind: 'yurt' },
    na_suburb: { sky: '#dbeafe', ground: '#22c55e', road: '#334155', line: '#facc15', wall: '#e2e8f0', roof: '#475569', accent: '#3b82f6', tree: '#15803d', kind: 'suburb' },
    latam_brick: { sky: '#fef3c7', ground: '#a16207', road: '#475569', line: '#facc15', wall: '#c2410c', roof: '#7c2d12', accent: '#f59e0b', tree: '#3f6212', kind: 'latam' },
    outback_aus: { sky: '#fed7aa', ground: '#c2410c', road: '#334155', line: '#ffffff', wall: '#fef3c7', roof: '#64748b', accent: '#dc2626', tree: '#3f6212', kind: 'suburb' },
  };
  const p = palettes[theme] || palettes.uk_brick;

  const svg = s('svg', {
    class: 'vibe-svg house-svg',
    viewBox: '0 0 280 110',
    role: 'img',
    'aria-label': 'Ev ve çevre hissiyatı şeması',
  });

  // Gökyüzü, ufuk tepeleri, zemin ve yol
  svg.append(
    s('rect', { x: 0, y: 0, width: 280, height: 110, rx: 14, fill: p.sky }),
    // Güneş göstergesi
    s('circle', { cx: eq === 'south' ? 42 : 244, cy: 22, r: 10, fill: '#FFC800', opacity: 0.9 }),
    // Uzak tepeler / dağlar
    p.kind === 'chalet'
      ? s('polygon', { points: '0,76 55,22 110,76 160,18 220,76 280,34 280,76', fill: '#94a3b8' })
      : s('path', { d: 'M0,74 Q70,54 140,68 T280,64 L280,82 L0,82 Z', fill: p.ground, opacity: 0.45 }),
    s('rect', { x: 0, y: 74, width: 280, height: 36, fill: p.ground }),
    // Yol şeridi
    s('rect', { x: 0, y: 84, width: 280, height: 26, fill: p.road }),
    s('line', { x1: 12, y1: 97, x2: 268, y2: 97, stroke: p.line, 'stroke-width': 2.5, 'stroke-dasharray': '14 10' }),
  );

  // Ev / Mimari tipine göre ikonik yapılar
  if (p.kind === 'row') {
    // İngiltere koyu tuğla sıra evler + çoklu baca başlıkları
    for (const bx of [48, 108, 168]) {
      svg.append(
        s('rect', { x: bx, y: 40, width: 58, height: 44, fill: p.wall, stroke: '#451a03', 'stroke-width': 1.2 }),
        s('polygon', { points: `${bx - 2},40 ${bx + 29},22 ${bx + 60},40`, fill: p.roof }),
        // Çoklu tuğla baca + 3 yuvarlak başlık
        s('rect', { x: bx + 42, y: 16, width: 12, height: 14, fill: '#7c2d12' }),
        s('rect', { x: bx + 43, y: 12, width: 3, height: 5, fill: '#ea580c' }),
        s('rect', { x: bx + 47, y: 12, width: 3, height: 5, fill: '#ea580c' }),
        s('rect', { x: bx + 51, y: 12, width: 3, height: 5, fill: '#ea580c' }),
        // Pencereler + kapı
        s('rect', { x: bx + 10, y: 48, width: 14, height: 14, rx: 1, fill: p.accent }),
        s('rect', { x: bx + 34, y: 48, width: 14, height: 14, rx: 1, fill: p.accent }),
        s('rect', { x: bx + 23, y: 67, width: 12, height: 17, fill: '#1e293b' }),
      );
    }
  } else if (p.kind === 'canal') {
    for (const [bx, h] of [[52, 54], [92, 60], [134, 52], [174, 58]]) {
      svg.append(
        s('rect', { x: bx, y: 84 - h, width: 38, height: h, fill: p.wall, stroke: '#ffffff', 'stroke-width': 1 }),
        s('polygon', { points: `${bx},${84 - h} ${bx + 19},${68 - h} ${bx + 38},${84 - h}`, fill: p.roof }),
        s('rect', { x: bx + 7, y: 84 - h + 10, width: 10, height: 14, fill: '#ffffff' }),
        s('rect', { x: bx + 21, y: 84 - h + 10, width: 10, height: 14, fill: '#ffffff' }),
        s('rect', { x: bx + 7, y: 84 - h + 30, width: 10, height: 14, fill: '#ffffff' }),
      );
    }
  } else if (p.kind === 'nordic') {
    // Koyu kırmızı ahşap ev + beyaz pencere çerçevesi + çam ağaçları
    for (const tx of [26, 224, 248]) {
      svg.append(
        s('polygon', { points: `${tx},78 ${tx + 12},34 ${tx + 24},78`, fill: p.tree }),
        s('rect', { x: tx + 10, y: 78, width: 4, height: 6, fill: '#78350f' }),
      );
    }
    svg.append(
      s('rect', { x: 84, y: 44, width: 106, height: 40, fill: p.wall }),
      s('polygon', { points: '76,44 137,20 198,44', fill: p.roof }),
      s('rect', { x: 96, y: 52, width: 18, height: 16, fill: '#bfdbfe', stroke: '#ffffff', 'stroke-width': 2.5 }),
      s('rect', { x: 156, y: 52, width: 18, height: 16, fill: '#bfdbfe', stroke: '#ffffff', 'stroke-width': 2.5 }),
      s('rect', { x: 129, y: 60, width: 16, height: 24, fill: '#ffffff' }),
    );
  } else if (p.kind === 'yurt') {
    // Moğolistan beyaz yuvarlak yurt çadırı
    for (const cx of [100, 185]) {
      svg.append(
        s('rect', { x: cx - 28, y: 56, width: 56, height: 24, rx: 4, fill: '#ffffff', stroke: '#94a3b8', 'stroke-width': 1.5 }),
        s('polygon', { points: `${cx - 30},56 ${cx},40 ${cx + 30},56`, fill: '#f1f5f9', stroke: '#94a3b8', 'stroke-width': 1.5 }),
        s('rect', { x: cx - 6, y: 62, width: 12, height: 18, rx: 2, fill: p.accent }),
      );
    }
  } else if (p.kind === 'tropical') {
    // Palmiyeler + tropik ev/dükkân
    for (const tx of [38, 232]) {
      svg.append(
        s('line', { x1: tx, y1: 82, x2: tx + 4, y2: 36, stroke: '#78350f', 'stroke-width': 5 }),
        s('path', { d: `M${tx + 4},36 Q${tx - 16},26 ${tx - 20},42`, fill: 'none', stroke: p.tree, 'stroke-width': 4 }),
        s('path', { d: `M${tx + 4},36 Q${tx + 24},26 ${tx + 28},42`, fill: 'none', stroke: p.tree, 'stroke-width': 4 }),
        s('path', { d: `M${tx + 4},36 Q${tx + 4},16 ${tx + 20},24`, fill: 'none', stroke: p.tree, 'stroke-width': 4 }),
      );
    }
    svg.append(
      s('rect', { x: 88, y: 44, width: 100, height: 40, fill: p.wall, stroke: '#b45309', 'stroke-width': 1.2 }),
      s('polygon', { points: '80,44 138,26 196,44', fill: p.roof }),
      s('rect', { x: 100, y: 56, width: 22, height: 28, fill: '#1e293b' }),
      s('rect', { x: 134, y: 54, width: 42, height: 16, fill: '#0284c7' }),
    );
  } else if (p.kind === 'compact' || p.kind === 'panel') {
    // Doğu Asya / Doğu Avrupa apartman & kutu binalar
    svg.append(
      s('rect', { x: 54, y: 26, width: 70, height: 58, fill: p.wall, stroke: '#475569', 'stroke-width': 1.5 }),
      s('rect', { x: 134, y: 36, width: 88, height: 48, fill: '#cbd5e1', stroke: '#475569', 'stroke-width': 1.5 }),
      s('rect', { x: 64, y: 36, width: 14, height: 12, fill: '#334155' }),
      s('rect', { x: 96, y: 36, width: 14, height: 12, fill: '#334155' }),
      s('rect', { x: 64, y: 56, width: 14, height: 12, fill: '#334155' }),
      s('rect', { x: 96, y: 56, width: 14, height: 12, fill: '#334155' }),
      s('rect', { x: 146, y: 46, width: 18, height: 14, fill: '#1e293b' }),
      s('rect', { x: 188, y: 46, width: 18, height: 14, fill: '#1e293b' }),
      // Dikey tabela aksanı
      s('rect', { x: 122, y: 30, width: 10, height: 34, rx: 2, fill: p.accent }),
    );
  } else {
    // Akdeniz / Şale / Banliyö / Latin Amerika genel mimari
    svg.append(
      s('rect', { x: 66, y: 42, width: 132, height: 42, fill: p.wall, stroke: '#475569', 'stroke-width': 1.2 }),
      p.kind === 'latam'
        ? s('rect', { x: 64, y: 38, width: 136, height: 6, fill: p.roof })
        : s('polygon', { points: '58,42 132,20 206,42', fill: p.roof }),
      s('rect', { x: 82, y: 52, width: 22, height: 18, fill: '#e0f2fe', stroke: p.accent, 'stroke-width': 2.5 }),
      s('rect', { x: 160, y: 52, width: 22, height: 18, fill: '#e0f2fe', stroke: p.accent, 'stroke-width': 2.5 }),
      s('rect', { x: 124, y: 58, width: 18, height: 26, fill: p.roof }),
      // Ağaç
      s('circle', { cx: 34, cy: 56, r: 16, fill: p.tree }),
      s('rect', { x: 32, y: 68, width: 4, height: 16, fill: '#78350f' }),
    );
  }

  return svg;
}
