// Duolingo tarzı 0'dan başlayan GeoGuessr müfredatı (4 bölüm, 16 mikro ders)
// ve 4 adımlı ülke çalışma dersi üreticisi.

import { generateWeakLesson } from './generate.js';

function miParticle(word) {
  const vowels = [...String(word || '').toLocaleLowerCase('tr')].filter((c) => 'aeıioöuü'.includes(c));
  const last = vowels[vowels.length - 1] || 'e';
  if (last === 'a' || last === 'ı') return 'mı';
  if (last === 'o' || last === 'u') return 'mu';
  if (last === 'ö' || last === 'ü') return 'mü';
  return 'mi';
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffle(arr, rng) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const DUO_CHAPTERS = [
  {
    id: 'ch-first10',
    num: 1,
    color: 'emerald',
    title_tr: 'İlk 10 Saniye: 0’dan Başla',
    subtitle_tr: 'Tura düştüğünde ilk bakacağın 3 şey: Güneş → Trafik → Alfabe şekli',
    lessons: [
      { id: 'duo:gunes', title_tr: 'Güneş & Yarımküre', icon: '☀️', desc_tr: 'Kuzey mi Güney mi? 2 saniyede yarı dünyayı ele.' },
      { id: 'duo:trafik', title_tr: 'Trafik Yönü', icon: '🚗', desc_tr: 'Soldan akan ülkeleri ezberle, tek hamlede ayır.' },
      { id: 'duo:alfabe-dogu', title_tr: 'Doğu Asya Yazıları', icon: '漢', desc_tr: 'Çince (düz) vs Japonca (kıvrımlı) vs Korece (yuvarlak ㅇ).' },
      { id: 'duo:alfabe-guney', title_tr: 'Güney & G.Doğu Asya', icon: 'अ', desc: 'Hintçe üst çizgi, Tayca halkalar, Kmerce, Sinhala.' },
      { id: 'duo:alfabe-avrupa', title_tr: 'Avrupa Harf Kodları', icon: 'Ø', desc: 'Kiril, Yunan, İskandinav (Ø/Ä) ve Orta Avrupa işaretleri.' },
    ],
  },
  {
    id: 'ch-plates',
    num: 2,
    color: 'sky',
    title_tr: 'Basit Plaka Kuralları',
    subtitle_tr: 'Street View bulanık plakada harf okunmaz — sadece renk, şerit ve boyut yeter!',
    lessons: [
      { id: 'duo:plaka-sari', title_tr: 'Sarı & Beyaz Farkı', icon: '🟨', desc_tr: 'Ön beyaz/arka sarı (GB), tam sarı (NL), kısa sarı (JP), sarı (CO).' },
      { id: 'duo:plaka-serit', title_tr: 'Mavi & Çift Şeritler', icon: '🟦', desc_tr: 'Çift mavi (FR/IT), sağ sarı (PT), şeritsiz (CH/RU).' },
      { id: 'duo:plaka-bicim', title_tr: 'Biçim & Özel Renkler', icon: '⬛', desc_tr: 'Siyah plaka (MY/ID), kırmızımsı (BE), kısa/uzun oran.' },
    ],
  },
  {
    id: 'ch-fingerprints',
    num: 3,
    color: 'gold',
    title_tr: 'Ülke Parmak İzleri ("Yapıştır!")',
    subtitle_tr: 'Plaka + trafik + dil + ev ve çevre dokusu birleşince anında karar ver',
    lessons: [
      { id: 'duo:kombo-bati-avrupa', title_tr: 'Batı & Kuzey Avrupa', icon: '🏠', desc_tr: 'GB, IE, NL, FR, DE, CH, SE, NO, DK, FI komboları.' },
      { id: 'duo:kombo-guney-dogu-avrupa', title_tr: 'Güney & Doğu Avrupa', icon: '🏛️', desc_tr: 'TR, GR, IT, ES, PT, PL, CZ, HU, RO, RU, UA komboları.' },
      { id: 'duo:kombo-asya', title_tr: 'Doğu & G.Doğu Asya', icon: '⛩️', desc_tr: 'JP, KR, TW, TH, KH, MY, ID, PH, IN, LK, MN komboları.' },
      { id: 'duo:kombo-dunya', title_tr: 'Amerika, Okyanusya & Afrika', icon: '🌎', desc_tr: 'US, CA, MX, BR, AR, CL, CO, AU, NZ, ZA, KE komboları.' },
    ],
  },
  {
    id: 'ch-duels',
    num: 4,
    color: 'purple',
    title_tr: 'Karışan Ülke Düelloları & Bölge',
    subtitle_tr: 'En çok karıştırılan ikilileri net farklarla ayır, ülke içinde bölge tahmin et',
    lessons: [
      { id: 'duo:duello-asya', title_tr: 'Asya Düelloları', icon: '⚔️', desc_tr: 'JP vs KR vs TW · TH vs KH · ID vs MY · IN vs LK.' },
      { id: 'duo:duello-avrupa', title_tr: 'Avrupa Düelloları', icon: '🛡️', desc_tr: 'GB vs IE · SE vs NO vs FI · TR vs GR · RU vs UA.' },
      { id: 'duo:duello-dunya', title_tr: 'Amerika & Okyanusya', icon: '🧭', desc_tr: 'AU vs NZ · US vs CA · BR vs AR vs CL · CO vs PE.' },
      { id: 'duo:bolge', title_tr: 'Ülke İçi Bölge Tahmini', icon: '📍', desc_tr: 'Japonya, Hindistan, İspanya, Fransa bölge ipuçları.' },
    ],
  },
];

export const DUO_LESSON_BY_ID = new Map(
  DUO_CHAPTERS.flatMap((ch) => ch.lessons.map((l) => [l.id, { ...l, chapter: ch }])),
);

function makeComboCard(env, cc, pool, rng, promptOverride = null) {
  const fp = env.fingerprintOf(cc);
  const wrongPool = shuffle(pool.filter((x) => x !== cc && env.activeSet.has(x)), rng).slice(0, 3);
  const options = shuffle([cc, ...wrongPool], rng).map((code) => ({
    id: code,
    cc: code,
    label_tr: env.nameOf(code),
  }));
  return {
    type: 'kombo',
    scored: true,
    cc,
    fp,
    prompt_tr: promptOverride || 'Bu 4 saha ipucunu birleştir — nereyi yapıştırırsın?',
    options,
    answer: cc,
    explain: {
      summary_tr: fp.yapistir_tr,
      look_tr: fp.yapistir_tr,
      sources: env.sourcesFor(cc).slice(0, 2),
    },
  };
}

function makeMatchPairsCard(env, pairs, prompt_tr, summary_tr, rng) {
  const cleanPairs = pairs.slice(0, 4);
  return {
    type: 'eslestir',
    scored: true,
    prompt_tr,
    pairs: cleanPairs, // [{ id, left_tr, left_sub_tr?, left_kind?, cc?, right_tr }]
    leftOrder: shuffle(cleanPairs.map((p) => p.id), rng),
    rightOrder: shuffle(cleanPairs.map((p) => p.id), rng),
    answer: 'matched',
    explain: {
      summary_tr,
      look_tr: summary_tr,
      sources: [],
    },
  };
}

function makeScriptQuizCard(env, script, choices, rng, mode = 'script-to-name') {
  if (mode === 'script-to-country') {
    const cc = script.countries[0];
    const wrongCcs = shuffle(choices.filter((x) => x !== cc), rng).slice(0, 3);
    const options = shuffle([cc, ...wrongCcs], rng).map((code) => ({
      id: code,
      cc: code,
      label_tr: env.nameOf(code),
    }));
    return {
      type: 'duo-sec',
      scored: true,
      cc,
      visual: { kind: 'script', script, hideHint: true },
      prompt_tr: 'Bu tabeladaki yazının şekline bak — hangi ülkedesin?',
      options,
      answer: cc,
      explain: {
        summary_tr: `${script.short_tr}: ${script.shape_rule_tr}`,
        look_tr: script.trick_tr,
        sources: env.sourcesFor(cc).slice(0, 2),
      },
    };
  }
  const wrongScripts = shuffle(choices.filter((s) => s.id !== script.id), rng).slice(0, 3);
  const options = shuffle([script, ...wrongScripts], rng).map((s) => ({
    id: s.id,
    cc: s.countries[0],
    label_tr: s.short_tr,
    sub_tr: s.countries.map((c) => env.nameOf(c)).join(' / '),
  }));
  return {
    type: 'duo-sec',
    scored: true,
    cc: script.countries[0],
    visual: { kind: 'script', script, hideHint: true },
    prompt_tr: 'Harflerin şekline dikkat et — bu hangi yazı sistemi?',
    options,
    answer: script.id,
    explain: {
      summary_tr: `${script.short_tr}: ${script.shape_rule_tr}`,
      look_tr: script.trick_tr,
      sources: [],
    },
  };
}

function makeSolarQuizCard(env, cc, rng) {
  const lat = env.latitudeOf(cc);
  const isNorth = lat.eq === 'north';
  return {
    type: 'duo-sec',
    scored: true,
    cc,
    visual: { kind: 'solar', eq: isNorth ? 'north' : 'south', hideAnswer: true },
    prompt_tr: isNorth
      ? 'Güneş belirgin biçimde GÜNEYDE (gölgeler kuzeye düşüyor). Hangi ülke bu yarımkürededir?'
      : 'Güneş belirgin biçimde KUZEYDE (gölgeler güneye düşüyor). Hangi ülke bu yarımkürededir?',
    options: shuffle(
      [
        cc,
        ...shuffle(
          (isNorth ? ['AU', 'NZ', 'AR', 'CL', 'ZA', 'UY'] : ['GB', 'DE', 'JP', 'CA', 'NO', 'TR']).filter((x) => x !== cc),
          rng,
        ).slice(0, 3),
      ],
      rng,
    ).map((code) => ({ id: code, cc: code, label_tr: env.nameOf(code) })),
    answer: cc,
    explain: {
      summary_tr: isNorth
        ? `Güneş güneydeyse Kuzey Yarımküre'desin → ${env.nameOf(cc)} Kuzey Yarımküre'de yer alır.`
        : `Güneş kuzeydeyse Güney Yarımküre'desin → ${env.nameOf(cc)} Güney Yarımküre'de yer alır.`,
      look_tr: isNorth
        ? 'Kuzey Yarımküre: güneş güneyde, gölgeler kuzeye uzanır.'
        : 'Güney Yarımküre: güneş kuzeyde, gölgeler güneye uzanır.',
      sources: [],
    },
  };
}

function makeBlurredPlateChoice(env, cc, pool, rng, promptOverride = null) {
  const wrong = shuffle(pool.filter((x) => x !== cc && env.activeSet.has(x)), rng).slice(0, 3);
  const options = shuffle([cc, ...wrong], rng).map((code) => ({
    id: code,
    cc: code,
    label_tr: env.nameOf(code),
    sides: env.sidesFor(code).includes('arka') ? ['arka'] : ['on'],
    blur: 'tam',
    mask: ['kod', 'ulke_adi'],
  }));
  const fp = env.fingerprintOf(cc);
  return {
    type: 'gorsel-plaka',
    scored: true,
    cc,
    blur: 'tam',
    prompt_tr: promptOverride || `Street View bulanık görünümde ${env.nameOf(cc)} plakası hangisidir?`,
    options,
    answer: cc,
    explain: {
      summary_tr: `${env.nameOf(cc)}: ${fp.plaka_ozet_tr}`,
      look_tr: fp.plaka_ozet_tr,
      sources: env.sourcesFor(cc).slice(0, 2),
    },
  };
}

function makeDuelCard(env, a, b, rng, cueTextOverride = null) {
  const target = rng() < 0.5 ? a : b;
  const other = target === a ? b : a;
  const fp = env.fingerprintOf(target);
  const fpOther = env.fingerprintOf(other);
  const cmp = env.comparisonsFor(a).find((c) => c.countries.includes(b));
  return {
    type: 'kombo',
    scored: true,
    cc: target,
    fp,
    duel: [a, b],
    prompt_tr: cueTextOverride || `Bu görünüm ${env.nameOf(a)} ${miParticle(env.nameOf(a))}, yoksa ${env.nameOf(b)} ${miParticle(env.nameOf(b))}?`,
    options: shuffle([a, b], rng).map((code) => ({
      id: code,
      cc: code,
      label_tr: env.nameOf(code),
    })),
    answer: target,
    explain: {
      summary_tr: cmp ? `${env.nameOf(target)} — Fark: ${cmp.distinction_tr}` : `${env.nameOf(target)}: ${fp.yapistir_tr}`,
      look_tr: `${env.nameOf(target)} (${fp.plaka_ozet_tr}) ↔ ${env.nameOf(other)} (${fpOther.plaka_ozet_tr})`,
      sources: env.sourcesFor(target).slice(0, 2),
    },
  };
}

/**
 * Duolingo Yol Haritası'ndaki 16 dersten herhangi birini üretir.
 */
export function generateDuoLesson(env, lessonId, seed = 1) {
  const rng = mulberry32(seed * 2654435761 + lessonId.split('').reduce((s, c) => s + c.charCodeAt(0) * 31, 0));
  const meta = DUO_LESSON_BY_ID.get(lessonId);
  const cards = [];

  if (lessonId === 'duo:gunes') {
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 1 · İLK 10 SANİYE',
      title_tr: 'Güneş Neredeyse Yarımküre Tersindedir!',
      visual: { kind: 'solar-pair' },
      bullets: [
        'Güneş GÜNEYDE (gölgeler kuzeye düşüyor) → Kuzey Yarımküre (Avrupa, ABD, Kanada, Japonya, Türkiye).',
        'Güneş KUZEYDE (gölgeler güneye düşüyor) → Güney Yarımküre (Avustralya, Yeni Zelanda, Arjantin, Şili, Brezilya, Güney Afrika).',
        'Ekvator / Tropik kuşakta (Endonezya, Kolombiya, Kenya) güneş tepeye yakındır; tek başına yarımküre karar vermez.',
      ],
      motto_tr: 'Tura başlar başlamaz pusulaya ve gölgeye 2 saniye bak: dünyanın yarısını anında elersin!',
    });
    cards.push(makeSolarQuizCard(env, 'AU', rng));
    cards.push(makeSolarQuizCard(env, 'NO', rng));
    cards.push(makeSolarQuizCard(env, 'AR', rng));
    cards.push(makeSolarQuizCard(env, 'JP', rng));
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 'n1', left_tr: 'Güneş GÜNEYDE + sol trafik', cc: 'GB', right_tr: 'Birleşik Krallık' },
        { id: 's1', left_tr: 'Güneş KUZEYDE + sol trafik', cc: 'AU', right_tr: 'Avustralya' },
        { id: 's2', left_tr: 'Güneş KUZEYDE + Portekizce', cc: 'BR', right_tr: 'Brezilya' },
        { id: 'n2', left_tr: 'Güneş GÜNEYDE + Japonca', cc: 'JP', right_tr: 'Japonya' },
      ],
      'Güneş ve yarımküre ipuçlarını doğru ülkelerle eşleştir!',
      'Kuzeyde güneş güneyde, güneyde güneş kuzeyde yer alır.',
      rng,
    ));
    cards.push(makeComboCard(env, 'ZA', ['ZA', 'GB', 'DE', 'US'], rng, 'Güneş KUZEYDE + sol trafik + sarı dış kenar çizgisi → Neresi?'));
  } else if (lessonId === 'duo:trafik') {
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 1 · TRAFİK YÖNÜ',
      title_tr: 'Soldan Akan Ülkeleri Ezberle — Dünyayı İkiye Böl!',
      visual: { kind: 'traffic-compare' },
      bullets: [
        'Avrupa’da sadece 2 ana ülke soldan akar: Birleşik Krallık ve İrlanda!',
        'Asya’da soldan akanlar: Japonya, Tayland, Malezya, Endonezya, Hindistan, Sri Lanka.',
        'Güney Yarımküre’de soldan akanlar: Avustralya, Yeni Zelanda, Güney Afrika, Kenya.',
        'Dikkat: Güney Kore, Tayvan, Kamboçya ve Filipinler SAĞDAN akar — komşularıyla en kolay ayrım budur!',
      ],
      motto_tr: 'Yol çizgisine, araçların baktığı yöne veya tabelaların ön yüzüne bakarak 1 saniyede trafik yönünü anlarsın.',
    });
    for (const cc of ['GB', 'JP', 'KR', 'KH', 'AU']) {
      const side = env.traffic.get(cc)?.side || 'sag';
      cards.push({
        type: 'ulke-trafik',
        scored: true,
        cc,
        prompt_tr: `${env.nameOf(cc)} için trafik hangi şeritten akar?`,
        options: [
          { id: 'sol', label_tr: 'Soldan trafik', side: 'sol' },
          { id: 'sag', label_tr: 'Sağdan trafik', side: 'sag' },
        ],
        answer: side,
        explain: {
          summary_tr: `${env.nameOf(cc)} ${side === 'sol' ? 'soldan' : 'sağdan'} akan ülkelerdendir.`,
          look_tr: env.fingerprintOf(cc).yapistir_tr,
          sources: env.trafficSourcesFor(cc),
        },
      });
    }
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 't1', left_tr: 'Soldan · Avrupa (arka sarı)', cc: 'GB', right_tr: 'Birleşik Krallık' },
        { id: 't2', left_tr: 'Sağdan · Doğu Asya (ㅇ halkaları)', cc: 'KR', right_tr: 'Güney Kore' },
        { id: 't3', left_tr: 'Soldan · Doğu Asya (kıvrımlı kana)', cc: 'JP', right_tr: 'Japonya' },
        { id: 't4', left_tr: 'Sağdan · G.Doğu Asya (İngilizce)', cc: 'PH', right_tr: 'Filipinler' },
      ],
      'Trafik yönü ve bölge ipuçlarını eşleştir!',
      'Trafik yönü, komşu ülkeleri (JP vs KR, TH vs KH, MY vs PH) 1 saniyede ayırır.',
      rng,
    ));
  } else if (lessonId === 'duo:alfabe-dogu') {
    const scripts = ['script-zh', 'script-jp', 'script-kr'].map((id) => env.scriptById(id)).filter(Boolean);
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 1 · ŞEKİLSEL ALFABE',
      title_tr: 'Çince, Japonca ve Koreceyi 2 Saniyede Şeklinden Ayır!',
      visual: { kind: 'script-trio', scripts },
      bullets: [
        'ÇİNCE (Tayvan): Yoğun, köşeli ve düz çizgiler — hiç yuvarlak halka veya yumuşak kıvrım yok.',
        'JAPONCA: Karmaşık harflerin yanında yumuşak, eğimli ve kıvrımlı çizgiler (の, あ, め, ゆ) görülür.',
        'KORECE: Küçük yuvarlak halkalar (ㅇ) ve birbirinden ayrı geometrik hece blokları (한글) hemen parlar!',
      ],
      motto_tr: 'Harfleri okumana gerek yok: Düz/yoğun = Çince · Kıvrımlı = Japonca · Yuvarlak halka (ㅇ) = Korece!',
    });
    for (const s of scripts) cards.push(makeScriptQuizCard(env, s, scripts, rng, 'script-to-name'));
    cards.push(makeScriptQuizCard(env, scripts[1], ['JP', 'KR', 'TW', 'TH'], rng, 'script-to-country'));
    cards.push(makeScriptQuizCard(env, scripts[2], ['JP', 'KR', 'TW', 'MN'], rng, 'script-to-country'));
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 'ea1', left_tr: '臺北市中山北路 (yoğun düz çizgi)', cc: 'TW', right_tr: 'Tayvan (Çince)' },
        { id: 'ea2', left_tr: '東京都のあゆみ (kıvrımlı の/あ)', cc: 'JP', right_tr: 'Japonya (Japonca)' },
        { id: 'ea3', left_tr: '서울특별시 (yuvarlak ㅇ + blok)', cc: 'KR', right_tr: 'Güney Kore (Korece)' },
        { id: 'ea4', left_tr: 'УЛААНБААТАР (Kiril Ө/Ү)', cc: 'MN', right_tr: 'Moğolistan' },
      ],
      'Yazı örneklerini şeklinden tanıyıp ülkelerle eşleştir!',
      'Düz/yoğun Çince, kıvrımlı Japonca, yuvarlak halkalı Korece!',
      rng,
    ));
    cards.push(makeComboCard(env, 'JP', ['JP', 'KR', 'TW', 'TH'], rng));
  } else if (lessonId === 'duo:alfabe-guney') {
    const scripts = ['script-hi', 'script-th', 'script-kh', 'script-si'].map((id) => env.scriptById(id)).filter(Boolean);
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 1 · ŞEKİLSEL ALFABE',
      title_tr: 'Hintçe, Tayca, Kmerce ve Sinhala: Tek Bakışta Fark!',
      visual: { kind: 'script-trio', scripts: scripts.slice(0, 3) },
      bullets: [
        'HİNTÇE (Devanagari): Harflerin hepsi üstten tek bir yatay "çamaşır ipi" çizgisine asılıdır!',
        'TAYCA: İnce, dikey, boşluksuz akar; harf uçlarında minik yuvarlak başlıklar vardır, üst çizgi YOKTUR.',
        'KMERCE (Kamboçya): Taycadan daha süslü, kalın kıvrımlı ve şapkalı görünür (+ SAĞDAN trafik!).',
        'SİNHALA (Sri Lanka): Neredeyse tamamen yuvarlak, balonumsu ve kıvrımlı harfler!',
      ],
      motto_tr: 'Üstte çamaşır ipi = Hindistan · İnce halkalı + sol = Tayland · Süslü + sağ = Kamboçya · Balon yuvarlak = Sri Lanka!',
    });
    for (const s of scripts) cards.push(makeScriptQuizCard(env, s, scripts, rng, 'script-to-name'));
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 'sa1', left_tr: 'नई दिल्ली (üstte çamaşır ipi)', cc: 'IN', right_tr: 'Hindistan' },
        { id: 'sa2', left_tr: 'กรุงเทพ (ince halkalı · sol)', cc: 'TH', right_tr: 'Tayland' },
        { id: 'sa3', left_tr: 'ភ្នំពេញ (süslü kıvrımlı · sağ)', cc: 'KH', right_tr: 'Kamboçya' },
        { id: 'sa4', left_tr: 'කොළඹ (balon yuvarlak)', cc: 'LK', right_tr: 'Sri Lanka' },
      ],
      'Güney & G.Doğu Asya yazılarını şeklinden eşleştir!',
      'Üst çizgi Hintçe, ince halkalar Tayca, süslü şapkalı Kmerce, tam yuvarlak Sinhala!',
      rng,
    ));
    cards.push(makeComboCard(env, 'TH', ['TH', 'KH', 'IN', 'LK'], rng));
    cards.push(makeComboCard(env, 'IN', ['IN', 'TH', 'LK', 'MY'], rng));
  } else if (lessonId === 'duo:alfabe-avrupa') {
    const scripts = ['script-cyrl', 'script-gr', 'script-nordic', 'script-ce', 'script-tr'].map((id) => env.scriptById(id)).filter(Boolean);
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 1 · AVRUPA HARF KODLARI',
      title_tr: 'Tek Bir Özel Harfle Avrupa Ülkesini Kilitle!',
      visual: { kind: 'script-trio', scripts: scripts.slice(0, 3) },
      bullets: [
        'YUNANCA: Δ, Σ, Θ, Λ, Π, Ω (matematik sembolleri hissi) → Yunanistan.',
        'KİRİL: Д, Ж, И, Я → içinde noktalı "І / Ї" varsa Ukrayna, yoksa Rusya.',
        'İSKANDİNAV: Çizgili "Ø / Æ" = Norveç veya Danimarka · Noktalı "Ä / Ö + Å" = İsveç · Çift ünlü "-tie/-katu" = Finlandiya.',
        'ORTA AVRUPA: Ł = Polonya · Ř/Ů = Çekya · Ő/Ű = Macaristan · Ă/Ș/Ț = Romanya · Ğ/Ş/İ = Türkiye.',
      ],
      motto_tr: 'Bir tabelada tek bir özel harf (Ø, Ł, Ř, Ő, Ğ, Ї, Ω) görmek bile 20 ülkeyi tek seferde eler!',
    });
    for (const s of scripts.slice(0, 4)) cards.push(makeScriptQuizCard(env, s, scripts, rng, 'script-to-name'));
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 'eu1', left_tr: 'Ø / Æ + "-vei"', cc: 'NO', right_tr: 'Norveç' },
        { id: 'eu2', left_tr: 'Çizgili Ł + sz/cz', cc: 'PL', right_tr: 'Polonya' },
        { id: 'eu3', left_tr: 'Δ · Σ · Ω (Yunan)', cc: 'GR', right_tr: 'Yunanistan' },
        { id: 'eu4', left_tr: 'Ğ · Ş · büyük İ', cc: 'TR', right_tr: 'Türkiye' },
      ],
      'Özel harfleri ait oldukları ülkelerle eşleştir!',
      'Ø/Æ→NO·DK, Ł→PL, Ω→GR, Ğ/Ş/İ→TR — tek harf anında ülkeyi verir!',
      rng,
    ));
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 'eu5', left_tr: 'Ř / Ě / Ů', cc: 'CZ', right_tr: 'Çekya' },
        { id: 'eu6', left_tr: 'Çift çizgili Ő / Ű', cc: 'HU', right_tr: 'Macaristan' },
        { id: 'eu7', left_tr: 'Ă / Ș / Ț', cc: 'RO', right_tr: 'Romanya' },
        { id: 'eu8', left_tr: 'Kiril içinde І / Ї', cc: 'UA', right_tr: 'Ukrayna' },
      ],
      'Doğu ve Orta Avrupa özel harflerini eşleştir!',
      'Ř→CZ, Ő/Ű→HU, Ă/Ș/Ț→RO, І/Ї→UA.',
      rng,
    ));
  } else if (lessonId === 'duo:plaka-sari') {
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 2 · BASİT PLAKA KURALLARI',
      title_tr: 'Sarı Plaka Gördüğünde Bilmen Gereken 4 Basit Ülke',
      visual: { kind: 'plate-showcase', countries: ['GB', 'NL', 'CO', 'JP'] },
      bullets: [
        'BİRLEŞİK KRALLIK: Ön plaka BEYAZ, arka plaka SARI + soldan trafik!',
        'HOLLANDA (ve Lüksemburg): Hem ön hem arka SARI + sol mavi AB şeridi + sağdan trafik!',
        'KOLOMBİYA: Kısa, parlak SARI plaka (mavi AB şeridi YOK!) + İspanyolca!',
        'JAPONYA: Kısa beyaz plakaların yanında küçük sarı Kei araç plakaları + sol trafik!',
      ],
      motto_tr: 'Harfleri okumaya çalışma! Sadece şu soruyu sor: İkisi de mi sarı, sadece arka mı sarı, kısa mı uzun mu?',
    });
    cards.push(makeBlurredPlateChoice(env, 'GB', ['GB', 'IE', 'DE', 'FR'], rng, 'Önü beyaz, arkası SARI uzun plaka hangisi? (Street View bulanık)'));
    cards.push(makeBlurredPlateChoice(env, 'NL', ['NL', 'DE', 'IT', 'RU'], rng, 'Hem önü hem arkası SARI + sol mavi şeritli Hollanda plakası hangisi?'));
    cards.push(makeBlurredPlateChoice(env, 'CO', ['CO', 'BR', 'CL', 'MX'], rng, 'Mavi şeritsiz kısa SARI Kolombiya plakası hangisi?'));
    cards.push(makeComboCard(env, 'GB', ['GB', 'IE', 'NL', 'AU'], rng));
    cards.push(makeComboCard(env, 'NL', ['NL', 'GB', 'BE', 'DE'], rng));
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 'p1', left_tr: 'Ön beyaz, arka SARI (sol trafik)', cc: 'GB', right_tr: 'Birleşik Krallık' },
        { id: 'p2', left_tr: 'Ön & arka SARI + AB mavi şerit', cc: 'NL', right_tr: 'Hollanda' },
        { id: 'p3', left_tr: 'Kısa parlak SARI (İspanyolca)', cc: 'CO', right_tr: 'Kolombiya' },
        { id: 'p4', left_tr: 'Kısa beyaz + sarı Kei plakalar', cc: 'JP', right_tr: 'Japonya' },
      ],
      'Sarı plaka kurallarını ülkelerle eşleştir!',
      'Ön beyaz/arka sarı GB, çift sarı AB NL, kısa sarı CO, sarı Kei JP.',
      rng,
    ));
  } else if (lessonId === 'duo:plaka-serit') {
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 2 · ŞERİT & BANTLAR',
      title_tr: 'Bulanık Plakada Şeritler Renk Lekesi Olarak Parlar!',
      visual: { kind: 'plate-showcase', countries: ['FR', 'PT', 'CH', 'UA'] },
      bullets: [
        'FRANSA & İTALYA: Hem solda hem sağda ÇİFT MAVİ şerit (İtalya’nın ön plakası belirgin biçimde daha kısadır!).',
        'PORTEKİZ: Solda mavi şerit + sağda belirgin SARI şerit!',
        'İSVİÇRE & RUSYA: Mavi AB şeridi YOK — bembeyaz plaka (İsviçre’de çok kısa ön plaka!).',
        'UKRAYNA: Solda üstü mavi, altı sarı iki renkli bayrak şeridi!',
      ],
      motto_tr: 'Bulanık plakanın iki ucuna bak: çift mavi = FR/IT, sağ sarı = PT, şeritsiz kısa beyaz = CH!',
    });
    cards.push(makeBlurredPlateChoice(env, 'FR', ['FR', 'DE', 'CH', 'NL'], rng, 'Hem solda hem sağda ÇİFT MAVİ şeritli Fransa plakası hangisi?'));
    cards.push(makeBlurredPlateChoice(env, 'PT', ['PT', 'ES', 'DE', 'IT'], rng, 'Solda mavi, sağda SARI şeritli Portekiz plakası hangisi?'));
    cards.push(makeBlurredPlateChoice(env, 'CH', ['CH', 'FR', 'NL', 'PT'], rng, 'Mavi şeritsiz bembeyaz İsviçre plakası hangisi?'));
    cards.push(makeBlurredPlateChoice(env, 'UA', ['UA', 'RU', 'DE', 'PL'], rng, 'Solda mavi-sarı şeritli Ukrayna plakası hangisi?'));
    cards.push(makeComboCard(env, 'PT', ['PT', 'ES', 'IT', 'FR'], rng));
    cards.push(makeComboCard(env, 'CH', ['CH', 'AT', 'DE', 'IT'], rng));
  } else if (lessonId === 'duo:plaka-bicim') {
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 2 · BİÇİM & ÖZEL RENKLER',
      title_tr: 'Siyah Plaka, Kırmızımsı Plaka ve Kısa-Uzun Oranı',
      visual: { kind: 'plate-showcase', countries: ['MY', 'BE', 'US', 'NO'] },
      bullets: [
        'MALEZYA & ENDONEZYA: SİYAH zemin üzerine beyaz yazı — Güneydoğu Asya’da anında dikkat çeker!',
        'BELÇİKA: Kırmızı/bordo harfler yüzünden bulanıkken pembe-kırmızımsı bir AB plakası gibi görünür!',
        'ABD & KANADA: Kısa karemsi plaka; birçok ABD eyaletinde ÖN PLAKA HİÇ YOKTUR!',
        'NORVEÇ: Normal plakalar beyaz, ancak yeşil zeminli ticari araç plakaları sokaklarda çok sıktır!',
      ],
      motto_tr: 'Uzun ince plaka = Avrupa · Kısa karemsi plaka = Amerika / Asya · Siyah plaka = MY / ID!',
    });
    cards.push(makeBlurredPlateChoice(env, 'MY', ['MY', 'TH', 'PH', 'JP'], rng, 'Siyah zeminli Malezya plakası hangisi?'));
    cards.push(makeBlurredPlateChoice(env, 'BE', ['BE', 'DE', 'NL', 'FR'], rng, 'Bulanıkken kırmızımsı-pembe görünen Belçika plakası hangisi?'));
    cards.push(makeComboCard(env, 'MY', ['MY', 'TH', 'KH', 'PH'], rng));
    cards.push(makeComboCard(env, 'BE', ['BE', 'NL', 'FR', 'DE'], rng));
    cards.push(makeComboCard(env, 'US', ['US', 'CA', 'GB', 'AU'], rng));
    cards.push(makeMatchPairsCard(
      env,
      [
        { id: 'b1', left_tr: 'Siyah zeminli plaka + sol trafik', cc: 'MY', right_tr: 'Malezya' },
        { id: 'b2', left_tr: 'Kırmızımsı bulanık AB plakası', cc: 'BE', right_tr: 'Belçika' },
        { id: 'b3', left_tr: 'Birçok eyalette ön plaka YOK', cc: 'US', right_tr: 'ABD' },
        { id: 'b4', left_tr: 'Yeşil ticari plaka + sarı orta çizgi', cc: 'NO', right_tr: 'Norveç' },
      ],
      'Özel plaka ipuçlarını ülkelerle eşleştir!',
      'Siyah plaka MY/ID, kırmızımsı BE, ön plakasız US, yeşil ticari NO!',
      rng,
    ));
  } else if (lessonId.startsWith('duo:kombo-')) {
    const pools = {
      'duo:kombo-bati-avrupa': { title: 'Batı & Kuzey Avrupa Parmak İzleri', list: ['GB', 'IE', 'NL', 'FR', 'DE', 'CH', 'SE', 'NO', 'DK', 'FI'] },
      'duo:kombo-guney-dogu-avrupa': { title: 'Güney & Doğu Avrupa Parmak İzleri', list: ['TR', 'GR', 'IT', 'ES', 'PT', 'PL', 'CZ', 'HU', 'RO', 'RU', 'UA'] },
      'duo:kombo-asya': { title: 'Doğu & G.Doğu Asya Parmak İzleri', list: ['JP', 'KR', 'TW', 'TH', 'KH', 'MY', 'ID', 'PH', 'IN', 'LK', 'MN'] },
      'duo:kombo-dunya': { title: 'Amerika, Okyanusya & Afrika Parmak İzleri', list: ['US', 'CA', 'MX', 'BR', 'AR', 'CL', 'CO', 'AU', 'NZ', 'ZA', 'KE'] },
    };
    const cfg = pools[lessonId];
    const picked = shuffle(cfg.list, rng).slice(0, 6);
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 3 · KOMBO YAPIŞTIR',
      title_tr: cfg.title,
      visual: { kind: 'fingerprint-preview', countries: picked.slice(0, 4) },
      bullets: picked.slice(0, 4).map((c) => `${env.nameOf(c)}: ${env.fingerprintOf(c).yapistir_tr}`),
      motto_tr: 'Tek ipucuna saplanma: Plaka + Trafik + Dil/Yazı + Ev/Çevre hissiyatını birleştirip ülkeyi yapıştır!',
    });
    for (const c of picked.slice(0, 4)) cards.push(makeComboCard(env, c, cfg.list, rng));
    cards.push(makeBlurredPlateChoice(env, picked[4], cfg.list, rng));
    cards.push(makeMatchPairsCard(
      env,
      picked.slice(0, 4).map((c, idx) => ({
        id: `k${idx}`,
        left_tr: env.fingerprintOf(c).mimari_tr.split(',')[0],
        cc: c,
        right_tr: env.nameOf(c),
      })),
      'Mimari & ev dokusunu doğru ülkelerle eşleştir!',
      'Ev, çatı ve sokak dokusu plaka olmadığında bile ülkeyi ele verir!',
      rng,
    ));
  } else if (lessonId.startsWith('duo:duello-')) {
    const duelSets = {
      'duo:duello-asya': [['JP', 'KR'], ['TH', 'KH'], ['JP', 'TW'], ['IN', 'LK'], ['MY', 'ID'], ['KR', 'TW']],
      'duo:duello-avrupa': [['GB', 'IE'], ['SE', 'NO'], ['TR', 'GR'], ['ES', 'PT'], ['RU', 'UA'], ['DE', 'AT']],
      'duo:duello-dunya': [['AU', 'NZ'], ['US', 'CA'], ['BR', 'AR'], ['CO', 'PE'], ['CL', 'AR'], ['ZA', 'AU']],
    };
    const pairs = duelSets[lessonId];
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 4 · KARIŞAN İKİLİLER',
      title_tr: meta.title_tr,
      visual: { kind: 'duel-preview', pairs: pairs.slice(0, 3) },
      bullets: pairs.slice(0, 4).map(([a, b]) => {
        const cmp = env.comparisonsFor(a).find((c) => c.countries.includes(b));
        const hint = cmp ? cmp.distinction_tr : `${env.fingerprintOf(a).plaka_ozet_tr} ↔ ${env.fingerprintOf(b).plaka_ozet_tr}`;
        return `${env.nameOf(a)} vs ${env.nameOf(b)}: ${hint}`;
      }),
      motto_tr: 'Birbirine benzeyen iki ülke arasında kalınca tek bir net ayırt ediciye odaklan!',
    });
    for (const [a, b] of shuffle(pairs, rng).slice(0, 6)) {
      cards.push(makeDuelCard(env, a, b, rng));
    }
  } else if (lessonId === 'duo:bolge') {
    const regionFeatures = shuffle(
      env.scene.features.filter((f) => f.kind === 'bolge' && f.usable && f.supports.length === 1),
      rng,
    );
    cards.push({
      type: 'duo-teach',
      scored: false,
      badge_tr: 'BÖLÜM 4 · ÜLKE İÇİ BÖLGE TAHMİNİ',
      title_tr: 'Ülkeyi Buldun — Şimdi Doğru Bölgeye Yakın Bas!',
      visual: { kind: 'solar-pair' },
      bullets: [
        'Bölge tahmininde küçük yerel detaylar (direk tipi, tabela rengi, yol kenarı okları) şehir/eyalet düzeyinde puan kazandırır.',
        'Her bölge ipucu "destekleyici" bir işarettir — iklim ve yol dokusuyla birlikte kullan!',
      ],
      motto_tr: 'Önce ülkeyi kesinleştir, ardından bölge işaretleriyle haritada nokta atışı yap!',
    });
    for (const f of regionFeatures.slice(0, 6)) {
      const cc = f.supports[0];
      const others = env.scene.regionCandidates(f, cc).slice(0, 3);
      if (!others.length) continue;
      const options = shuffle([f.region_tr, ...others], rng).map((r) => ({ id: r, label_tr: r }));
      cards.push({
        type: 'sahne-bolge',
        variant: 'sahne-bolge',
        scored: true,
        cc,
        plate: false,
        vehicle: false,
        scenes: [{
          id: f.id,
          box: f.box,
          family: f.family,
          kind: f.kind,
          value_tr: f.value_tr,
          region_tr: f.region_tr,
          draw: f.draw,
          clues: f.clues,
          sources: f.sources,
        }],
        cues: [],
        prompt_tr: `${env.nameOf(cc)} içinde bu işaret hangi bölgeyi destekler?`,
        options,
        answer: f.region_tr,
        explain: {
          summary_tr: `${f.region_tr}: ${f.value_tr}`,
          look_tr: `${f.region_tr} — ${f.clues[0].observation_tr}`,
          sources: f.sources,
        },
      });
    }
  }

  return {
    meta: {
      id: lessonId,
      kind: 'duo',
      unitId: meta ? meta.chapter.id : 'duo',
      title_tr: meta ? meta.title_tr : 'Ders',
      chapterColor: meta ? meta.chapter.color : 'emerald',
    },
    cards,
  };
}

/**
 * 4 Adımlı Ülke Çalışma Dersi:
 * 1. Parmak İzi Öğretim Kartı (plaka + trafik + dil şekli + ev/çevre + "Yapıştır!")
 * 2. Görsel Street View Bulanık Plaka & Sahne Tanıma
 * 3. Duolingo Eşleştirme Oyunu + "Nereyi Yapıştırırsın?" Kombo Kartı
 * 4. Komşu Tuzak Düelloları (asla sadece hedef ülkeye basarak geçilemez!)
 */
export function generateCountryDuoLesson(env, cc, seed = 1) {
  const rng = mulberry32(seed * 918273 + cc.charCodeAt(0) * 97 + cc.charCodeAt(1) * 13);
  const fp = env.fingerprintOf(cc);
  const base = generateWeakLesson(env, cc, seed);
  const neighbours = env.neighboursOf(cc).filter((x) => env.activeSet.has(x));
  const closePool = [cc, ...neighbours.slice(0, 6)];
  while (closePool.length < 4) {
    const extra = env.active.find((x) => !closePool.includes(x));
    if (!extra) break;
    closePool.push(extra);
  }

  const cards = [];

  // Adım 1: Parmak İzi Isınma Kartı (puanlanmaz, 5 saniyelik net özet)
  cards.push({
    type: 'duo-teach-country',
    scored: false,
    cc,
    fp,
    badge_tr: 'ADIM 1 · PARMAK İZİ ÖZETİ',
    title_tr: `${env.nameOf(cc)} — 4 Maddede Tanı`,
    motto_tr: fp.yapistir_tr,
  });

  // Adım 2: Görsel Street View Bulanık Plaka (4 görsel kart)
  const plateCard = base.cards.find((c) => c.type === 'gorsel-plaka');
  if (plateCard) cards.push(plateCard);

  // Adım 2b: Görsel Sahne veya Şekilsel Alfabe Tanıma
  const scriptObj = fp.script_id ? env.scriptById(fp.script_id) : null;
  const sceneCard = base.cards.find((c) => c.type === 'gorsel-sahne');
  if (scriptObj) {
    cards.push(makeScriptQuizCard(env, scriptObj, closePool, rng, 'script-to-country'));
  }
  if (sceneCard) cards.push(sceneCard);

  // Adım 3: Duolingo Eşleştirme Oyunu (hedef + 3 yakın komşu!)
  const matchCountries = closePool.slice(0, 4);
  cards.push(makeMatchPairsCard(
    env,
    matchCountries.map((code, i) => {
      const f = env.fingerprintOf(code);
      const snippet = i % 2 === 0
        ? f.plaka_ozet_tr.replace(/\.$/, '')
        : f.mimari_tr.split(/[.,]/)[0];
      return {
        id: `m-${code}`,
        left_tr: snippet.length > 52 ? `${snippet.slice(0, 49)}…` : snippet,
        cc: code,
        right_tr: env.nameOf(code),
      };
    }),
    `${env.nameOf(cc)} ve yakın komşularını ipuçlarıyla eşleştir!`,
    `${env.nameOf(cc)}: ${fp.yapistir_tr}`,
    rng,
  ));

  // Adım 3b: "Nereyi Yapıştırırsın?" Kombo Kartı (50/50 hedef veya komşu — ezber bozan!)
  const comboTarget = rng() < 0.55 ? cc : (neighbours[0] || cc);
  cards.push(makeComboCard(env, comboTarget, closePool, rng));

  // Adım 4: Tuzak Komşu Düelloları (base.cards'taki gerçek tuzak kartlarını + trafik/bölgeyi ekle)
  const traps = base.cards.filter((c) => c.type === 'tuzak');
  for (const t of traps.slice(0, 2)) cards.push(t);

  const trafficCard = base.cards.find((c) => c.type === 'ulke-trafik');
  if (trafficCard) cards.push(trafficCard);

  const regionCard = base.cards.find((c) => c.type === 'sahne-bolge');
  if (regionCard) cards.push(regionCard);

  return {
    meta: {
      id: `country:${cc}`,
      kind: 'duo-country',
      cc,
      unitId: null,
      title_tr: `${env.nameOf(cc)} · 4 Adımlı Çalışma`,
      chapterColor: 'emerald',
    },
    cards,
  };
}
