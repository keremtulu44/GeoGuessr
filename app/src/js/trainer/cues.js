// Görünen ipuçları ve çözücü (DOM'dan bağımsız).
// Bir plaka belirli bir bulanıklık düzeyinde hangi ipuçlarını gösterir, hangi ülkeleri eler?
//
// İki tür ipucu vardır:
//  - Doğrudan okunanlar: şeritteki ülke kodu, plakada yazan ülke adı ve plakadaki harfler.
//    Bunlar çizilen plaka modeline göre değerlendirilir; kod "D" ise plaka Fransa olamaz.
//  - Veri ipuçları: renk, şerit, bant, etiket, arma ve biçim. Hedefin değeri çizimden okunur;
//    adayların sonucu Eleme masası ile aynı matristen ve aynı tutucu politikadan gelir:
//    yalnızca "asla + yüksek güven" eler.

import { getCell } from '../traits.js';
import { OUTCOME, verdictFor } from '../engine.js';

export const BLUR_LABEL = { net: 'net', yari: 'yarı bulanık', tam: 'tam bulanık', karma: 'karma bulanık' };

const HANGUL = /[\uac00-\ud7a3]/;
const THAI = /[\u0e00-\u0e7f]/;
const KHMER = /[\u1780-\u17ff]/;
const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;
const CYRILLIC = /[\u0400-\u04ff]/;
const LATIN = /[A-Za-z]/;
const CONTEXT_KINDS = new Set(['special', 'legacy', 'variant']);

// En bulanıktan nete: üretici, hedef bu düzeyde ayırt edilemiyorsa bir alt düzeye iner.
export function blurFallbacks(blur) {
  if (blur === 'tam') return ['tam', 'yari', 'net'];
  if (blur === 'yari') return ['yari', 'net'];
  return ['net'];
}

export function modelText(model) {
  const br = model.bandRight;
  return [
    model.serial,
    model.regionText,
    model.countryText,
    model.band && model.band.code,
    br && br.text,
    br && br.code,
    model.sideCode && model.sideCode.text,
  ].filter(Boolean).join('');
}

// Çizimde gerçekten görünen yazı: 'latin' | 'kanji' | 'hangul' | 'tay' | 'khmer' | null.
export function visualScript(model) {
  const text = modelText(model);
  if (HANGUL.test(text)) return 'hangul';
  if (THAI.test(text)) return 'tay';
  if (KHMER.test(text)) return 'khmer';
  if (CJK.test(text)) return 'kanji';
  if (LATIN.test(text) || CYRILLIC.test(text)) return 'latin';
  return null;
}

function scriptLabel(model, script) {
  if (script === 'kanji') {
    return (model.scripts || []).includes('hiragana') ? 'Kanji + Hiragana' : 'Kanji';
  }
  if (script === 'latin') return CYRILLIC.test(modelText(model)) ? 'Latin harfine benzeyen Kiril' : 'Latin';
  return { hangul: 'Hangul', tay: 'Tay', khmer: 'Khmer' }[script] || script;
}

function matrixCue(env, trait, value, side, values = [value], valueTr = null) {
  return {
    kind: 'plaka',
    id: trait,
    trait,
    side,
    value,
    values,
    label_tr: trait === 'ulke_adi' ? 'Ülke adı etiketi' : env.traitLabel(trait),
    value_tr: valueTr || env.valueLabel(trait, value),
  };
}

// Hedef ülkenin o taraflarda, o bulanıklıkta ve o maskede görünen ipuçları (veri önceliğine göre sıralı).
// sides: ['arka'] ya da ['arka', 'on'] (ön plaka yalnızca arkadan farklıysa çizilir).
// mask: gizlenen doğrudan okumalar ('kod', 'ulke_adi').
// variant: plaka varyantı (özel sınıf ya da eski plaka). Varyantın renkleri "yumuşak" ipuçtur: ülkeyi elemez.
export function targetCues(env, cc, options = {}) {
  const { sides = ['arka'], blur = 'net', mask = [], variant = null } = options;
  const masked = new Set(mask);
  const profile = env.dataset.profiles[cc];
  const rear = env.plateModel(cc, 'arka', variant);
  const front = sides.includes('on') ? env.plateModel(cc, 'on', variant) : null;
  const cues = [];

  if (blur !== 'tam') {
    for (const read of rear.reads) {
      if (masked.has(read.kind)) continue;
      cues.push({
        kind: 'plaka',
        direct: true,
        id: read.kind === 'kod' ? 'kod' : 'ulke_adi_yazi',
        trait: read.kind,
        side: 'arka',
        value: read.text,
        values: [read.text],
        label_tr: read.kind === 'kod' ? 'Şeritteki ülke kodu' : 'Plakadaki ülke adı',
        value_tr: read.text,
      });
    }
  }
  if (blur === 'net') {
    const script = visualScript(rear);
    if (script) {
      cues.push({
        kind: 'plaka', direct: true, id: 'yazi', trait: 'yazi', side: 'arka', value: script, values: [script],
        label_tr: 'Plakadaki harfler', value_tr: scriptLabel(rear, script),
      });
    }
  }

  for (const [side, model] of [['arka', rear], ['on', front]]) {
    if (!model) continue;
    const pre = side === 'arka' ? 'arka' : 'on';
    // Varyant plakanın renkleri yumuşak ipuçtur: adayı elemez, yalnızca "olası" destek verir.
    const soft = model.variant ? { soft: true, context: model.variant } : {};
    cues.push({ ...matrixCue(env, `${pre}_zemin`, model.bg, side), ...soft });
    cues.push({ ...matrixCue(env, `${pre}_yazi`, model.fg, side), ...soft });
    const shape = profile.shape[side === 'arka' ? 'rear' : 'front'];
    if (shape !== 'bilinmiyor') cues.push(matrixCue(env, `${pre}_sekil`, shape, side));
  }
  // Ön ve arka plakanın farklı olması da varyanttan kaynaklanıyorsa yumuşaktır.
  if (front) cues.push({ ...matrixCue(env, 'on_arka_farkli', 'evet', null), ...(rear.variant || front.variant ? { soft: true } : {}) });

  // Tam bulanıkta yıldız çemberi ile bayrak ayırt edilemez; ikisi de "mavi şerit"tir.
  if (blur === 'tam' && rear.band.kind !== 'yok') {
    cues.push(matrixCue(env, 'serit', rear.band.kind, 'arka', ['ab', 'ulke_kodu'], 'mavi şerit'));
  } else {
    cues.push(matrixCue(env, 'serit', rear.band.kind, 'arka'));
  }
  cues.push(matrixCue(env, 'ust_bant', rear.topBand ? 'mercosur' : 'yok', 'arka'));
  // Ülke ve bölge etiketleri yalnızca yazı okunabildiğinde (net, yarı) ipucudur. Tam bulanıkta
  // etiket metni seçilemez; maskeli kartta ülke adı hiç çizilmez, bu yüzden "var" ipucu da kullanılmaz.
  if (blur !== 'tam') {
    if (!masked.has('ulke_adi')) cues.push(matrixCue(env, 'ulke_adi', rear.labels.countryDrawn ? 'var' : 'yok', 'arka'));
    cues.push(matrixCue(env, 'bolge_adi', rear.labels.region !== 'none' ? 'var' : 'yok', 'arka'));
  }
  cues.push(matrixCue(env, 'arma', rear.emblem ? 'var' : 'yok', 'arka'));

  // Hedefin kendi verisi çizimle çelişiyorsa (ör. bölge etiketi çizilmiyor ama veri "her zaman var" diyor)
  // o ipucu kullanılmaz; kart yalnızca çizimle ve veriyle uyumlu ipuçlarına dayanır.
  const usable = cues.filter((c) => c.direct || isCompat(cueOutcome(env, cc, c)));
  usable.sort((a, b) => env.traitPriority(a.trait) - env.traitPriority(b.trait));
  return usable;
}

export function trafficCue(env, cc) {
  const t = env.traffic.get(cc);
  if (!t) return null;
  return {
    kind: 'trafik',
    id: 'trafik_yonu',
    trait: 'trafik_yonu',
    side: null,
    value: t.side,
    values: [t.side],
    label_tr: 'Trafik yönü',
    value_tr: env.valueLabel('trafik_yonu', t.side),
  };
}

function directOutcome(env, cc, cue) {
  const model = env.plateModel(cc, cue.side || 'arka');
  if (cue.trait === 'yazi') return visualScript(model) === cue.value ? 'destek' : 'elenir';
  const read = model.reads.find((r) => r.kind === cue.trait);
  return read && read.text === cue.value ? 'destek' : 'elenir';
}

// Varyant plakanın renk ipucu (yumuşak): hiçbir adayı elemez ve çelişki doğurmaz.
// Adayın olağan plakası ya da başka bir varyant bağlamı bu rengi taşıyorsa "olası", veride yoksa "bilinmiyor".
function softOutcome(env, cc, cue) {
  let best = 'bilinmiyor';
  for (const v of cue.values) {
    const cell = getCell(env.matrix, cc, cue.trait, v);
    const o = verdictFor(cell).outcome;
    if (o === 'destek' || o === 'olası') return 'olası';
    if ((cell.contexts || []).some((c) => CONTEXT_KINDS.has(c.kind))) best = 'olası';
  }
  return best;
}

// Bir adayın bu ipucu karşısındaki sonucu: destek | olası | bilinmiyor | şüpheli | çelişki | zayıf_çelişki | elenir.
export function cueOutcome(env, cc, cue) {
  if (cue.kind === 'trafik') {
    const t = env.traffic.get(cc);
    if (!t) return 'bilinmiyor';
    return t.side === cue.value ? 'destek' : 'elenir';
  }
  if (cue.direct) return directOutcome(env, cc, cue);
  if (cue.soft) return softOutcome(env, cc, cue);
  let best = null;
  for (const v of cue.values) {
    const o = verdictFor(getCell(env.matrix, cc, cue.trait, v)).outcome;
    if (best === null || OUTCOME[o].rank > OUTCOME[best].rank) best = o;
  }
  return best;
}

// Doğrudan okunan metin ipucu mu (matris hücresi yok)?
export function isDirect(cue) {
  return Boolean(cue.direct);
}

export function isCompat(outcome) {
  return outcome === 'destek' || outcome === 'olası' || outcome === 'bilinmiyor';
}

// Hiçbir ipucu ülkeyi kesin olarak elemiyor.
export function compatibleWith(env, cc, cues) {
  return !cues.some((c) => cueOutcome(env, cc, c) === 'elenir');
}

// En az bir ipucu ülkeyi kesin olarak eliyor.
export function eliminatedBy(env, cc, cues) {
  return cues.some((c) => cueOutcome(env, cc, c) === 'elenir');
}

// İpuçlarını adaylar arasındaki eleme gücüne göre sıralar; eşitlikte veri önceliği belirler.
export function rankCues(env, cues, candidates) {
  return cues.map((cue) => {
    let power = 0;
    let support = 0;
    for (const cc of candidates) {
      const o = cueOutcome(env, cc, cue);
      if (o === 'elenir') power += 1;
      else if (o === 'destek') support += 1;
    }
    return { cue, power, support, priority: env.traitPriority(cue.trait) };
  }).sort((a, b) => b.power - a.power || a.priority - b.priority);
}

// Gerekçeyi kısaltır: seçeneklerden hiçbirini elemeyen ipuçları tabloda gösterilmez.
export function pruneCues(env, cues, candidates) {
  const useful = cues.filter((c) => candidates.some((cc) => cueOutcome(env, cc, c) === 'elenir'));
  return useful.length ? useful : cues;
}

function contextNote(env, cc, cue) {
  for (const v of cue.values) {
    const cell = getCell(env.matrix, cc, cue.trait, v);
    const ctx = (cell.contexts || []).filter((c) => CONTEXT_KINDS.has(c.kind)).slice(-1)[0];
    if (ctx) return `Bağlam: ${ctx.label_tr}${ctx.note_tr ? ` — ${ctx.note_tr}` : ''}`;
  }
  return null;
}

function cellNote(env, cc, cue, outcome) {
  if (outcome === 'şüpheli') return 'Orta güven: doğrulanmalı, elenmez.';
  // Yumuşak ipucu: aday bu rengi başka bir varyant bağlamında taşıyorsa bağlamı gösterilir.
  if (cue.soft) return outcome === 'olası' ? contextNote(env, cc, cue) : null;
  if (outcome !== 'çelişki' && outcome !== 'zayıf_çelişki') return null;
  return contextNote(env, cc, cue) || 'Çelişki: yeniden kontrol et.';
}

export const FINAL_LABEL = { kalir: 'kalır', elenir: 'elenir', celiski: 'doğrulanmalı' };

// Gerekçe tablosu: adaylar × görünen ipuçları.
export function explainTable(env, cues, candidates) {
  return {
    columns: cues.map((c) => ({ id: c.trait, label_tr: c.label_tr, value_tr: c.value_tr })),
    rows: candidates.map((cc) => {
      const cells = cues.map((c) => cueOutcome(env, cc, c));
      const notes = cues.map((c, i) => cellNote(env, cc, c, cells[i])).filter(Boolean);
      let final = 'kalir';
      if (cells.includes('elenir')) final = 'elenir';
      else if (cells.includes('çelişki') || cells.includes('zayıf_çelişki') || cells.includes('şüpheli')) final = 'celiski';
      return {
        cc,
        name_tr: env.nameOf(cc),
        cells,
        final,
        note_tr: notes[0] || null,
      };
    }),
  };
}

export function cueText(cue) {
  return `${cue.label_tr}: ${cue.value_tr}`;
}

export function cueLines(env, cues, candidates) {
  return cues.map((cue) => {
    const elim = candidates.filter((cc) => cueOutcome(env, cc, cue) === 'elenir').map((cc) => env.nameOf(cc));
    return `${cueText(cue)} → ${elim.length ? `${elim.join(', ')} elenir` : 'adayların hepsi kalır'}`;
  });
}

function lower(text) {
  return String(text).toLocaleLowerCase('tr');
}

export function lookText(env, cues, candidates) {
  const ranked = rankCues(env, cues, candidates).filter((r) => r.power > 0);
  if (!ranked.length) return 'Bu kartta hiçbir ipucu adayları elemiyor; daha fazla ipucu gerekir.';
  const first = ranked[0];
  const second = ranked[1];
  return `İlk bakılacak yer: ${lower(first.cue.label_tr)} (${first.power} adayı eler).`
    + (second ? ` Sonra ${lower(second.cue.label_tr)} (${second.power} adayı eler).` : '');
}
