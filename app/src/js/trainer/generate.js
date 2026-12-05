// Ders ve kart üretimi (DOM'dan bağımsız).
//
// Her puanlanan kartın tek doğru yanıtı vardır: üretici, hedef ülkenin o bulanıklık
// düzeyinde görünen ipuçlarıyla seçenekler arasında yalnızca hedefin uyumlu kaldığını
// doğrular (checkCard aynı kuralı kartın kamusal alanlarından yeniden hesaplar).
// Seçenekler, hedefle en çok ipucuyu paylaşan ama en az bir ipucuda ayrılan ülkelerdir.

import { mulberry32, hashString, shuffle, sample, pick, uniq } from './core.js';
import { VARIANT_STATUS_TR } from '../plate-model.js';
import {
  blurFallbacks, targetCues, trafficCue, cueOutcome, eliminatedBy, compatibleWith,
  rankCues, pruneCues, explainTable, cueLines, lookText, visualScript,
} from './cues.js';
import {
  sceneCue, sceneRecords, BOX_LABEL, BOX_NOUN, SCENE_TRAIT_PREFIX,
} from './scene.js';

export const TYPE_LABEL = {
  ipucu: 'Öğretim',
  tani: 'Tanı',
  ayirt: 'Ayırt et',
  'ayirt-test': 'Ayırt etme testi',
  ele: 'Ele',
  bolgesel: 'Bölgesel ipucu',
  nereye: 'Nereye bakmalı?',
  yeterli: 'Yeterli mi?',
  hiz: 'Hız ve karma',
  'gorsel-plaka': 'Plakayı bul',
  'gorsel-sahne': 'Görsel ipucu',
  tuzak: 'Tuzak karşılaştırma',
  'ulke-trafik': 'Trafik yönü',
};

const REGIONAL = new Set(['serit', 'ust_bant']);
const SCRIPT_OPTION = {
  latin: 'Latin harfleri',
  kanji: 'Kanji + Hiragana',
  hangul: 'Hangul',
  tay: 'Tay yazısı',
  khmer: 'Khmer',
};
const SIDE_OPTION = { sol: 'Soldan akar', sag: 'Sağdan akar' };

// ---------- bağlam ve benzerlik ----------

// Kart bağlamı. set: 'core' (çekirdek yol) ya da 'active' (genişletme yolu, zayıf ülke ve tekrar dersleri).
// variant: plaka varyantı; renk ipuçları yumuşak olur (bkz. cues.js).
export function makeContext(env, cc, { blur, mask = [], vehicle = true, variant = null, set = 'core' }) {
  const sides = env.sidesFor(cc, variant);
  const cues = targetCues(env, cc, { sides, blur, mask, variant });
  const traffic = vehicle ? trafficCue(env, cc) : null;
  if (traffic) cues.push(traffic);
  return { cc, sides, blur, mask, cues, vehicle, variant, set };
}

export function similarity(env, ctx, other) {
  let shared = 0;
  let elim = 0;
  let doubt = 0;
  for (const cue of ctx.cues) {
    const o = cueOutcome(env, other, cue);
    if (o === 'elenir') elim += 1;
    else if (o === 'destek' || o === 'olası') shared += 1;
    else if (o !== 'bilinmiyor') doubt += 1;
  }
  return { shared, elim, doubt };
}

// Havuzdaki, hedefin ipuçlarıyla elenen ülkeler; en çok ortak ipucu paylaşan önce gelir.
export function rankedDistractors(env, ctx, pool, rng, filter = null) {
  const rows = [];
  for (const other of pool) {
    if (other === ctx.cc) continue;
    if (!eliminatedBy(env, other, ctx.cues)) continue;
    if (filter && !filter(other)) continue;
    rows.push({ cc: other, ...similarity(env, ctx, other) });
  }
  shuffle(rows, rng);
  rows.sort((a, b) => b.shared - a.shared || a.elim - b.elim);
  return rows.map((r) => r.cc);
}

const countryOption = (env, cc) => ({ id: cc, cc, label_tr: env.nameOf(cc) });
const cueOption = (cue) => ({ id: cue.id, label_tr: cue.label_tr, value_tr: cue.value_tr });
const names = (env, list) => list.map((cc) => env.nameOf(cc)).join(', ');

// ---------- kart ve gerekçe ----------

function baseCard(type, ctx, extra) {
  return {
    type,
    variant: null,
    cc: ctx.cc,
    sides: ctx.sides,
    blur: ctx.blur,
    mask: ctx.mask,
    plate: true,
    vehicle: ctx.vehicle,
    grid: 'faz1',
    cues: ctx.cues,
    scenes: [],
    scored: true,
    timeLimitSec: null,
    level: null,
    traits: uniq(ctx.cues.map((c) => c.trait)),
    ...extra,
  };
}

// Hız dersinin kartları 'hiz' türündedir; gerçek tür variant alanında durur.
export function kindOf(card) {
  if (card.type !== 'hiz') return card.type;
  return (card.variant || 'tani').split(':')[0];
}

// Bölgesel kartın alt varyantı: 'ulke' ya da 'bolge' (hız dersinde 'bolgesel:ulke' biçiminde).
function subOf(card) {
  const v = card.variant || '';
  if (v === 'ulke' || v === 'bolge') return v;
  return v.split(':')[1] || null;
}

function maskNote(env, c) {
  if (!c.mask.length || !c.sides.length) return null;
  const hidden = env.plateModel(c.cc, 'arka').reads.filter((r) => c.mask.includes(r.kind));
  if (!hidden.length) return null;
  return `Bu kartta ${hidden.map((r) => (r.kind === 'kod' ? 'şeritteki ülke kodu' : 'plakadaki ülke adı')).join(' ve ')} gizliydi.`;
}

function choiceExplain(env, c, options) {
  const cols = pruneCues(env, c.cues, options);
  const top = rankCues(env, c.cues, options)[0];
  let note = maskNote(env, c);
  if (!c.mask.length && top && top.cue.id === 'kod' && top.power === options.length - 1) {
    note = 'Bu plakada adayları ayıran ipucu ülke kodudur; kod okunmazsa renk, şerit ve biçim aynı kalır.';
  }
  return {
    kind: 'table',
    table: explainTable(env, cols, options),
    lines: cueLines(env, cols, options),
    look: lookText(env, c.cues, options),
    note,
  };
}

// ---------- sahne ipuçları (levha ve yazı, direk, yol çizgisi) ----------

// Plaka kartına sahne kutusu ekler. Kutu yalnızca seçeneklerin hiçbirini ilgilendirmeyen bir
// özellikse eklenir: özelliğin desteklediği, gösterebildiği ya da uyarıda farklı dediği ülkeler
// seçenek olamaz. Sahne ipucu eleme tablosuna girmez; yalnızca hedefi destekler.
export function attachScene(env, card, others, rng, enabled = true) {
  const scene = env.scene;
  if (!enabled || !scene || !card.cc || !card.plate) return card;
  const involved = new Set(others);
  const list = scene.featuresFor(card.cc).filter((f) => scene.related(f).every((cc) => !involved.has(cc)));
  const cues = uniq(list.map((f) => f.box)).map((box) => sceneCue(pick(list.filter((f) => f.box === box), rng))).filter(Boolean);
  if (cues.length) card.scenes = cues;
  return card;
}

function sceneExplain(env, cue) {
  const feature = env.scene.featureById.get(cue.featureId);
  return {
    box: cue.box,
    box_tr: BOX_LABEL[cue.box],
    label_tr: cue.label_tr,
    value_tr: cue.value_tr,
    common: Boolean(feature.common),
    records: sceneRecords(feature),
    note_tr: 'Bu ipucu ülkeyi destekler; elemez.',
  };
}

function shortSummary(env, c, ex) {
  const kind = kindOf(c);
  if (kind === 'ulke-trafik') {
    return `${env.nameOf(c.cc)} içinde trafik ${c.answer === 'sol' ? 'soldan' : 'sağdan'} akar (direksiyon ${c.answer === 'sol' ? 'sağda' : 'solda'}).`;
  }
  if (c.variant === 'trafik-yon') {
    return `Bu yolda trafik ${c.answer === 'sol' ? 'soldan' : 'sağdan'} akar.`;
  }
  if (kind === 'gorsel-sahne') {
    const sc = c.scenes && c.scenes[0];
    return sc ? `${sc.value_tr} → ${env.nameOf(c.cc)}.` : `${env.nameOf(c.cc)} için tipik ipucu.`;
  }
  if (c.variant === 'sahne') {
    const sc = c.scenes && c.scenes[0];
    return sc ? `${sc.value_tr} → ${env.nameOf(c.answer)}.` : ex.look;
  }
  if (c.variant === 'sahne-bolge') {
    const sc = c.scenes && c.scenes[0];
    const opt = c.options.find((o) => o.id === c.answer);
    return sc && opt ? `${sc.value_tr} → ${opt.label_tr}.` : ex.look;
  }
  if (kind === 'ayirt-test') {
    const opt = c.options.find((o) => o.id === c.answer);
    return opt ? `En net fark: ${opt.label_tr}${opt.value_tr ? ` (${opt.value_tr})` : ''}.` : ex.look;
  }
  if (kind === 'nereye') {
    const top = ex.ranking && ex.ranking[0];
    return top ? `İlk bakılacak yer: ${top.label_tr} (${top.value_tr}).` : ex.look;
  }
  if (kind === 'yeterli') {
    return ex.note || ex.look;
  }
  const hard = (c.cues || []).filter((x) => !x.soft);
  const ccs = (c.options || []).map((o) => o.cc).filter(Boolean);
  if (hard.length && ccs.length) {
    const top = rankCues(env, hard, ccs).filter((r) => r.power > 0).slice(0, 2);
    if (top.length) {
      const parts = top.map((r) => `${r.cue.label_tr}: ${r.cue.value_tr}`).join(' · ');
      return `${parts} → ${env.nameOf(c.cc)}.`;
    }
  }
  return ex.look || ex.note || '';
}

function buildExplain(env, c) {
  const ex = buildExplainBase(env, c);
  if (c.scenes && c.scenes.length) ex.scenes = c.scenes.map((cue) => sceneExplain(env, cue));
  ex.summary_tr = shortSummary(env, c, ex);
  return ex;
}

// Varyant kartının notu: renk düzeninin hangi bağlama ait olduğu ve rengin eleme yapmadığı.
function variantNote(v) {
  const status = VARIANT_STATUS_TR[v.status] || v.status;
  const head = `${v.kind === 'legacy' ? 'Eski plaka' : 'Özel araç sınıfı'}: ${v.label_tr} (${status}).`;
  // Eski plakalarda açıklama zaten etikettir; özel sınıflarda kaynak notu ayrıca gösterilir.
  const detail = v.kind === 'legacy' || !v.note_tr ? '' : ` ${v.note_tr}`;
  return `${head}${detail} Bu kartta renk ülkeyi elemez; şerit, biçim, arma, etiket ve trafik yönüne bak.`;
}

function buildExplainBase(env, c) {
  const kind = kindOf(c);
  const sub = subOf(c);
  // Varyant plaka: renk sütunları yumuşaktır; eleyen ipuçlar ve renk birlikte gösterilir.
  if (c.plateVariant && kind !== 'nereye') {
    const options = c.options.map((o) => o.cc);
    const hard = c.cues.filter((x) => !x.soft);
    const soft = c.cues.filter((x) => x.soft);
    const cols = [...pruneCues(env, hard, options), ...soft];
    return {
      kind: 'table',
      table: explainTable(env, cols, options),
      lines: cueLines(env, cols, options),
      look: lookText(env, hard, options),
      note: variantNote(c.plateVariant),
    };
  }
  if (kind === 'ulke-trafik') {
    const side = env.traffic.get(c.cc).side;
    return {
      kind: 'trafik',
      lines: [`${env.nameOf(c.cc)} trafik yönü: ${side === 'sol' ? 'soldan akar' : 'sağdan akar'}`],
      look: `${env.nameOf(c.cc)} yollarında araçlar ${side === 'sol' ? 'sol şeritten' : 'sağ şeritten'} ilerler.`,
      note: null,
    };
  }
  if (kind === 'gorsel-sahne') {
    const cue = c.scenes[0];
    const feature = env.scene.featureById.get(cue.featureId);
    const lines = feature.clues.map((x) => (x.region_tr ? `${x.observation_tr} (${x.region_tr})` : x.observation_tr));
    return {
      kind: 'sahne',
      lines,
      look: `${env.nameOf(c.cc)} için tipik özellik: ${cue.value_tr}.`,
      note: 'Diğer şıklar farklı ülkelerin bu ailedeki kayıtlı görünümleridir.',
    };
  }
  if (c.variant === 'sahne' || c.variant === 'sahne-bolge') {
    const cue = c.scenes[0];
    const feature = env.scene.featureById.get(cue.featureId);
    const lines = feature.clues.map((x) => (x.region_tr ? `${x.observation_tr} (${x.region_tr})` : x.observation_tr));
    if (c.variant === 'sahne') {
      const extra = cue.supports.filter((cc) => cc !== c.answer);
      const others = c.options.filter((o) => o.cc !== c.answer).map((o) => {
        const values = env.scene.byFamily.get(cue.familyId)
          .filter((f) => f.id !== feature.id && f.supports.includes(o.cc)).map((f) => f.value_tr);
        return `${o.label_tr}: ${values.join(' / ')}`;
      });
      return {
        kind: 'sahne',
        lines,
        look: 'Sahne ipucu yalnızca destekler: aynı özellik başka ülkelerde de görülebilir ve ülkeyi tek başına belirlemez.',
        note: `${extra.length ? `Bu değer ayrıca ${names(env, extra)} için de kayıtlıdır. ` : ''}Diğer seçeneklerin bu ailedeki kayıtlı değeri — ${others.join('; ')}.`,
      };
    }
    return {
      kind: 'sahne',
      lines,
      look: 'Bölgesel ipucu ülkeyi değil, ülke içindeki bölgeyi destekler.',
      note: 'Ülke doğrulanmadan bölge ipucu ülke eleme kuralı yapılmaz.',
    };
  }
  if (kind === 'nereye') {
    const ranking = rankCues(env, c.cues, c.candidates).map((r) => ({
      id: r.cue.id, label_tr: r.cue.label_tr, value_tr: r.cue.value_tr, power: r.power,
    }));
    let note = null;
    if (c.mask.length) {
      // Kod gizli olmasaydı ilk bakılacak yer ne olurdu?
      const open = [...targetCues(env, c.cc, { sides: c.sides, blur: c.blur, mask: [] }), ...(c.vehicle ? [trafficCue(env, c.cc)] : [])];
      const top = rankCues(env, open, c.candidates)[0];
      if (top && top.power > 0 && (top.cue.id === 'kod' || top.cue.id === 'ulke_adi_yazi')) {
        note = `Bu kartta ${top.cue.label_tr.toLocaleLowerCase('tr')} gizliydi. Gizli olmasaydı ilk bakılacak yer o olurdu (${top.power} adayı eler).`;
      }
    }
    if (c.plateVariant) note = `${variantNote(c.plateVariant)}${note ? ` ${note}` : ''}`;
    return { kind: 'ranking', ranking, lines: [], look: lookText(env, c.cues, c.candidates), note };
  }
  if (kind === 'ayirt-test') {
    const optionCues = c.options.map((o) => c.cues.find((cue) => cue.id === o.id));
    const pair = [c.cc, c.other];
    return {
      kind: 'table',
      table: explainTable(env, optionCues, pair),
      lines: cueLines(env, optionCues.filter((cue) => cueOutcome(env, c.other, cue) === 'elenir'), pair),
      look: `Bu çifti ayıran ipucu: ${optionCues.find((cue) => cueOutcome(env, c.other, cue) === 'elenir').label_tr.toLocaleLowerCase('tr')}.`,
      note: null,
    };
  }
  if (kind === 'yeterli') {
    const survivors = c.candidates.filter((x) => compatibleWith(env, x, c.cues));
    return {
      kind: 'yeterli',
      survivors,
      lines: cueLines(env, c.cues, c.candidates),
      look: lookText(env, c.cues, c.candidates),
      note: survivors.length === 1
        ? `Tek aday kalıyor: ${env.nameOf(survivors[0])}.`
        : `Kalan adaylar: ${names(env, survivors)}.`,
    };
  }
  if (kind === 'bolgesel' && sub === 'bolge') {
    const members = (o) => env.unitById.get(o.id).countries;
    const all = c.options.flatMap(members);
    const cols = pruneCues(env, c.cues, all);
    return {
      kind: 'regions',
      columns: cols.map((cue) => ({ id: cue.id, label_tr: cue.label_tr, value_tr: cue.value_tr })),
      rows: c.options.map((o) => {
        const list = members(o);
        const survivors = list.filter((x) => !eliminatedBy(env, x, c.cues));
        return {
          id: o.id,
          name_tr: o.label_tr,
          cells: cols.map((cue) => `${list.filter((x) => cueOutcome(env, x, cue) === 'elenir').length}/${list.length}`),
          final: survivors.length ? 'kalir' : 'elenir',
          note_tr: survivors.length ? `Kalan ülke: ${names(env, survivors)}` : `${list.length} ülkenin hepsi elenir`,
        };
      }),
      lines: cueLines(env, cols, all),
      look: lookText(env, c.cues, all),
      note: 'Hücreler "elenen ülke / ülke sayısı" biçimindedir.',
    };
  }
  if (c.variant === 'trafik-yon') {
    const same = env.active.filter((x) => env.traffic.get(x).side === c.answer);
    return {
      kind: 'trafik',
      lines: [`Trafik yönü: ${c.cues[0].value_tr}`],
      look: 'Araç kutusunda yolun hangi tarafından gidildiğine bak; direksiyonun yeri aynı yönü gösterir.',
      note: same.length <= 12
        ? `Bu yönde ${same.length} ülke var: ${names(env, same)}.`
        : `Bu yönde ${same.length} ülke var (ör. ${names(env, same.slice(0, 8))}).`,
    };
  }
  if (c.variant === 'yazi') {
    const model = env.plateModel(c.cc, 'arka');
    const script = visualScript(model);
    let note = 'Latin harfleri birçok ülkede görülür; bu ipucu çoğu adayı elemez.';
    if (script === 'kanji') note = 'Kanji ile birlikte hiragana işaretleri Japonya plakalarına özgüdür.';
    else if (script === 'hangul') note = 'Hangul harfleri Kore plakalarına özgüdür.';
    else if (script === 'tay') note = 'Tay yazısı Tayland plakalarına özgüdür.';
    else if (script === 'khmer') note = 'Khmer yazısı Kamboçya plakalarına özgüdür.';
    if (script === 'latin' && /[\u0400-\u04ff]/.test(model.serial)) {
      note = 'Bu plakadaki Kiril harfleri Latin harflerine benzer; bu yüzden yazı ipucu bu ülkeyi elemez.';
    }
    return { kind: 'note', lines: [`Plakadaki harfler: ${c.cues[0].value_tr}`], look: 'Harflerin biçimine bak: Latin, kanji + hiragana, Hangul ya da Tay.', note };
  }
  return choiceExplain(env, c, c.options.map((o) => o.cc));
}

function finalize(env, c) {
  c.sources = c.sources || env.sourcesFor(c.cc);
  c.explain = buildExplain(env, c);
  const sceneKey = c.scenes && c.scenes.length ? `:${c.scenes.map((x) => x.featureId).join(',')}` : '';
  const variantKey = c.plateVariant ? `:${c.plateVariant.id}` : '';
  c.key = `${c.type}:${c.variant || ''}:${c.cc}:${c.options.map((o) => o.id).sort().join(',')}${sceneKey}${variantKey}`;
  return c;
}

// ---------- kart türleri ----------

export function makeTani(env, cc, pool, blur, rng, o = {}) {
  for (const b of blurFallbacks(blur)) {
    const ctx = makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: o.vehicle !== false, set: o.set });
    const ds = rankedDistractors(env, ctx, pool, rng, o.filter).slice(0, 3);
    if (ds.length < 3) continue;
    const options = shuffle([cc, ...ds], rng).map((x) => countryOption(env, x));
    return finalize(env, attachScene(env, baseCard(o.type || 'tani', ctx, {
      variant: o.variant || null,
      question_tr: o.question || 'Bu plaka hangi ülkeye ait?',
      options,
      answer: cc,
      level: o.level ?? null,
      grid: o.grid || 'faz1',
      timeLimitSec: o.timeLimitSec ?? null,
    }), ds, rng));
  }
  return null;
}

// Eş seçimi: önce plaka ipucusuyla ayrılanlar, sonra belgelenmiş karışabilir çiftler, sonra öğrenme komşuları.
function partnerOrder(env, ctx, cands) {
  const nb = new Set(env.neighboursOf(ctx.cc, ctx.set));
  const pr = new Set(env.pairsFor(ctx.cc, ctx.set).map((p) => env.otherOf(p, ctx.cc)));
  const plateSep = (x) => ctx.cues.some((cue) => cue.kind === 'plaka' && cueOutcome(env, x, cue) === 'elenir');
  const score = (x) => (plateSep(x) ? 4 : 0) + (pr.has(x) ? 2 : 0) + (nb.has(x) ? 1 : 0);
  return [...cands].sort((a, b) => score(b) - score(a));
}

export function makeAyirt(env, cc, pool, blur, rng, o = {}) {
  const masks = o.mask ? [o.mask, []] : [[]];
  for (const b of blurFallbacks(blur)) {
    for (const mask of masks) {
      const ctx = makeContext(env, cc, { blur: b, mask, vehicle: o.vehicle !== false, set: o.set });
      const cands = partnerOrder(env, ctx, rankedDistractors(env, ctx, pool, rng, o.filter));
      if (!cands.length) continue;
      const other = cands[0];
      const options = shuffle([cc, other], rng).map((x) => countryOption(env, x));
      return finalize(env, attachScene(env, baseCard(o.type || 'ayirt', ctx, {
        variant: o.variant || null,
        other,
        pairKey: env.pairKey(cc, other),
        question_tr: o.question || 'Bu plaka hangi ülkeye ait?',
        options,
        answer: cc,
        level: o.level ?? null,
        grid: o.grid || 'faz1',
        timeLimitSec: o.timeLimitSec ?? null,
      }), [other], rng));
    }
  }
  return null;
}

export function makeAyirtTest(env, cc, pool, blur, rng, o = {}) {
  const masks = o.mask ? [o.mask, []] : [[]];
  for (const b of blurFallbacks(blur)) {
    for (const mask of masks) {
    const ctx = makeContext(env, cc, { blur: b, mask, vehicle: o.vehicle !== false, set: o.set });
    const cands = partnerOrder(env, ctx, rankedDistractors(env, ctx, pool, rng, o.filter));
    for (const other of cands.slice(0, 4)) {
      const sep = ctx.cues.filter((c) => cueOutcome(env, other, c) === 'elenir');
      const non = ctx.cues.filter((c) => cueOutcome(env, other, c) !== 'elenir');
      if (!sep.length || non.length < 3) continue;
      // En ayırt edici ipucu: çekirdek ülkelerin en azında uyumlu olan.
      const reach = (cue) => (o.wide || env.core).filter((x) => compatibleWith(env, x, [cue])).length;
      sep.sort((a, b) => reach(a) - reach(b));
      const right = sep[0];
      const options = shuffle([right, ...sample(non, 3, rng)], rng).map(cueOption);
      return finalize(env, attachScene(env, baseCard('ayirt-test', ctx, {
        other,
        pairKey: env.pairKey(cc, other),
        question_tr: `Bu plakayı ${env.nameOf(other)}'dan ayıran ipucu hangisi?`,
        options,
        answer: right.id,
        level: o.level ?? null,
        grid: o.grid || 'faz1',
      }), [other], rng));
    }
    }
  }
  return null;
}

export function makeEle(env, cc, pool, blur, rng, o = {}) {
  for (const b of blurFallbacks(blur)) {
    const ctx = makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: o.vehicle !== false, set: o.set });
    // Seçeneklerin hepsi elenir; kalan tek ülke hedeftir. "Doğrulanmalı" hücreleri yalnızca gerekçe tablosunda görünür.
    let cands = rankedDistractors(env, ctx, pool, rng);
    if (cands.length < 5) {
      const extra = rankedDistractors(env, ctx, o.wide || env.core, rng, (x) => !pool.includes(x) && !cands.includes(x));
      cands = [...cands, ...extra];
    }
    if (cands.length < 5) continue;
    const size = Math.min(cands.length, 6 + Math.floor(rng() * 3));
    const options = shuffle([cc, ...cands.slice(0, size - 1)], rng);
    const marks = {};
    for (const x of options) marks[x] = x === cc ? 'kalir' : 'elenir';
    return finalize(env, attachScene(env, baseCard('ele', ctx, {
      question_tr: 'Görünen ipuçlarına göre her ülkeyi işaretle: kalır ya da elenir.',
      options: options.map((x) => countryOption(env, x)),
      answer: cc,
      marks,
      level: o.level ?? null,
      grid: o.grid || 'faz1',
    }), cands.slice(0, size - 1), rng));
  }
  return null;
}

function regionSurvivors(env, ctx, unit) {
  return unit.countries.filter((x) => !eliminatedBy(env, x, ctx.cues));
}

export function makeBolgesel(env, cc, pool, blur, rng, o = {}) {
  for (const b of blurFallbacks(blur)) {
    const ctx = makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: o.vehicle !== false, set: o.set });
    // Ülke varyantı: seçenekleri ayıran en güçlü ipucu şerit ya da üst bant olmalı.
    const all = rankedDistractors(env, ctx, pool, rng);
    const near = all.slice(0, Math.min(all.length, 8));
    let picked = null;
    for (let attempt = 0; attempt < 40 && !picked && near.length >= 3; attempt += 1) {
      const ds = sample(near, 3, rng);
      const top = rankCues(env, ctx.cues, [cc, ...ds])[0];
      if (top && top.power > 0 && REGIONAL.has(top.cue.trait)) picked = ds;
    }
    if (picked) {
      const options = shuffle([cc, ...picked], rng).map((x) => countryOption(env, x));
      return finalize(env, attachScene(env, baseCard(o.type || 'bolgesel', ctx, {
        variant: o.type === 'hiz' ? 'bolgesel:ulke' : 'ulke',
        question_tr: 'Bu plakadaki bölgesel ipucu (şerit ya da üst bant) hangi ülkeye ait?',
        options,
        answer: cc,
        level: o.level ?? null,
        grid: o.grid || 'faz1',
        timeLimitSec: o.timeLimitSec ?? null,
      }), picked, rng));
    }
    // Bölge varyantı: yalnızca hedefin kümesi uyumlu kalmalı.
    const own = new Set(env.units.filter((u) => u.kind === 'cluster' && u.countries.includes(cc)).map((u) => u.id));
    const others = env.units
      .filter((u) => u.kind === 'cluster' && !own.has(u.id))
      .map((u) => ({ u, left: regionSurvivors(env, ctx, u).length, elim: u.countries.filter((x) => eliminatedBy(env, x, ctx.cues)).length }))
      .filter((r) => r.left === 0);
    shuffle(others, rng);
    others.sort((a, b) => a.elim - b.elim);
    if (!own.size || others.length < 3) continue;
    const chosen = others.slice(0, 3).map((r) => r.u);
    const options = shuffle([
      { id: [...own][0], label_tr: env.unitById.get([...own][0]).title_tr },
      ...chosen.map((u) => ({ id: u.id, label_tr: u.title_tr })),
    ], rng);
    return finalize(env, attachScene(env, baseCard(o.type || 'bolgesel', ctx, {
      variant: o.type === 'hiz' ? 'bolgesel:bolge' : 'bolge',
      question_tr: 'Bu plaka hangi bölge kümesine ait?',
      options,
      answer: [...own][0],
      level: o.level ?? null,
      grid: o.grid || 'faz1',
      timeLimitSec: o.timeLimitSec ?? null,
    }), chosen.flatMap((u) => u.countries), rng));
  }
  return null;
}

export function makeNereye(env, cc, pool, blur, rng, o = {}) {
  const masks = o.mask ? [o.mask, []] : [[]];
  for (const b of blurFallbacks(blur)) {
    for (const mask of masks) {
      const ctx = makeContext(env, cc, { blur: b, mask, vehicle: o.vehicle !== false, variant: o.variant, set: o.set });
      const others = rankedDistractors(env, ctx, pool, rng, o.filter);
      if (others.length < 3) continue;
      const near = others.slice(0, Math.min(others.length, 10));
      for (let attempt = 0; attempt < 80; attempt += 1) {
        const subset = sample(near, Math.min(near.length, 3 + Math.floor(rng() * 3)), rng);
        const cand = [cc, ...subset];
        const ranked = rankCues(env, ctx.cues, cand);
        // İlk ipucu tek olmalı: eşit güçte ikinci bir ipucu soruyu belirsiz kılar.
        if (!ranked.length || ranked[0].power === 0) continue;
        if (ranked.length > 1 && ranked[1].power >= ranked[0].power) continue;
        if (o.prefer && ranked[0].cue.id !== o.prefer) continue;
        if (o.preferAny && !o.preferAny.includes(ranked[0].cue.id)) continue;
        const rest = ctx.cues.filter((c) => c.id !== ranked[0].cue.id);
        if (rest.length < 3) continue;
        const forced = o.include ? rest.filter((c) => o.include.includes(c.id)) : [];
        const wrong = uniq([ranked[1] ? ranked[1].cue : null, ...forced, ...sample(rest, 4, rng)].filter(Boolean)).slice(0, 3);
        if (wrong.length < 3) continue;
        const options = shuffle([ranked[0].cue, ...wrong], rng).map(cueOption);
        return finalize(env, attachScene(env, baseCard('nereye', ctx, {
          variant: o.variant ? 'varyant' : null,
          plateVariant: o.variant || null,
          question_tr: 'Adaylar arasında ilk nereye bakarsın?',
          candidates: shuffle(cand, rng),
          options,
          answer: ranked[0].cue.id,
          level: o.level ?? null,
          grid: o.grid || 'tam',
        }), cand, rng, o.scene !== false));
      }
    }
  }
  return null;
}

// "Bu ipucu yeterli mi?" — tek ipucu (variant 'ipucu') ya da bulanık plaka (variant 'plaka').
// Evet: seçilen adayların hepsi elenir. Hayır: hedefle birlikte iki ya da üç aday kalır.
// Havuz küçükse (ör. yazı dersi) yalnızca o havuz kullanılır: o.extend === false.
export function makeYeterli(env, cc, pool, blur, rng, o = {}) {
  const wantYes = o.answer ? o.answer === 'evet' : rng() < 0.5;
  for (const b of blurFallbacks(blur)) {
    // Trafik yönü tek başına bir ipucudur: araç kutusu gösterilir, plaka kutusu boştur.
    const ctx = o.cueId === 'trafik_yonu'
      ? { cc, sides: [], blur: 'net', mask: [], cues: [trafficCue(env, cc)], vehicle: true }
      : makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: false, set: o.set });
    // Plaka varyantı bütün ipuçlarını kullanır; ipucu varyantı tek ipucuyu. Tek ipucu önce aynı
    // bulanıklıkta (karıştırılmış sırayla) denenir; hiçbiri uymazsa bir alt düzeye inilir.
    const tries = [];
    if (o.variant === 'plaka') {
      tries.push(['plaka', ctx.cues]);
    } else if (o.cueId) {
      const single = ctx.cues.find((c) => c.id === o.cueId);
      if (single) tries.push(['ipucu', [single]]);
    } else {
      for (const cue of shuffle(ctx.cues, rng)) tries.push(['ipucu', [cue]]);
    }
    for (const [variant, cues] of tries) {
      const wide = o.extend === false ? pool : uniq([...pool, ...(o.wide || env.core)]);
      const others = wide.filter((x) => x !== cc);
      const n = Math.min(5, others.length);
      if (n < 3) continue;
      const elim = others.filter((x) => eliminatedBy(env, x, cues));
      const left = others.filter((x) => !eliminatedBy(env, x, cues));
      const take = (list, k) => sample(list, Math.min(k, list.length), rng);
      let cand;
      if (wantYes) {
        if (elim.length < n) continue;
        cand = [cc, ...take(elim, n)];
      } else {
        const k = Math.min(left.length, 1 + Math.floor(rng() * 2));
        if (k === 0 || elim.length < n - k) continue;
        cand = [cc, ...take(left, k), ...take(elim, n - k)];
      }
      const survivors = cand.filter((x) => compatibleWith(env, x, cues));
      const yes = survivors.length === 1;
      if (yes !== wantYes) continue;
      const card = baseCard('yeterli', ctx, {
        variant,
        cues,
        traits: uniq(cues.map((c) => c.trait)),
        question_tr: 'Bu ipucu adayları tek ülkeye indirmeye yeterli mi?',
        candidates: shuffle(cand, rng),
        options: [
          { id: 'evet', label_tr: 'Evet, yeterli' },
          { id: 'hayir', label_tr: 'Hayır, yetmez' },
        ],
        answer: yes ? 'evet' : 'hayir',
        level: o.level ?? null,
        grid: 'faz1',
        plate: variant === 'plaka' && ctx.sides.length > 0,
        sources: o.cueId === 'trafik_yonu' ? env.trafficSourcesFor(cc) : undefined,
      });
      return finalize(env, variant === 'plaka' ? attachScene(env, card, cand, rng) : card);
    }
  }
  return null;
}

// Trafik yönü: araç kutusu gösterilir, plaka kutusu boştur.
export function makeTrafikYon(env, cc, rng, side = null) {
  const cue = trafficCue(env, cc);
  if (side && cue.value !== side) return null;
  return finalize(env, baseCard('tani', { cc, sides: [], blur: 'net', mask: [], cues: [cue], vehicle: true }, {
    variant: 'trafik-yon',
    plate: false,
    question_tr: 'Trafik hangi yönden akıyor?',
    options: [{ id: 'sol', label_tr: SIDE_OPTION.sol }, { id: 'sag', label_tr: SIDE_OPTION.sag }],
    answer: cue.value,
    sources: env.trafficSourcesFor(cc),
  }));
}

export function makeTrafikUlke(env, cc, pool, rng, side = null) {
  const cue = trafficCue(env, cc);
  if (side && cue.value !== side) return null;
  const others = shuffle(pool.filter((x) => x !== cc && env.traffic.get(x).side !== cue.value), rng).slice(0, 3);
  if (others.length < 3) return null;
  const options = shuffle([cc, ...others], rng).map((x) => countryOption(env, x));
  return finalize(env, baseCard('tani', { cc, sides: [], blur: 'net', mask: [], cues: [cue], vehicle: true }, {
    variant: 'trafik-ulke',
    plate: false,
    question_tr: 'Trafik bu yönden akıyor. Bu ülkelerden hangisi bu yöne uyar?',
    options,
    answer: cc,
    sources: env.trafficSourcesFor(cc),
  }));
}

// Plakadaki yazı: kod ve ülke adı gizlenir, harfler sorulur.
export function makeYazi(env, cc, rng) {
  const model = env.plateModel(cc, 'arka');
  const script = visualScript(model);
  if (!script) return null;
  const wrong = sample(Object.keys(SCRIPT_OPTION).filter((s) => s !== script), 3, rng);
  const options = shuffle([script, ...wrong], rng).map((s) => ({ id: s, label_tr: SCRIPT_OPTION[s] }));
  const ctx = makeContext(env, cc, { blur: 'net', mask: ['kod', 'ulke_adi'], vehicle: false });
  const cue = ctx.cues.find((c) => c.id === 'yazi');
  return finalize(env, baseCard('tani', { ...ctx, cues: [cue] }, {
    variant: 'yazi',
    question_tr: 'Bu plakadaki harfler hangi yazı?',
    options,
    answer: script,
    traits: ['yazi'],
  }));
}

// ---------- plaka varyantları (özel araç sınıfları ve eski plakalar) ----------

const VARYANT_MASK = ['kod', 'ulke_adi'];

// Varyant kartı: plaka, ülkenin özel bir sınıf ya da eski plaka düzeniyle çizilir. Renk ipuçları
// yumuşaktır (ülkeyi elemez); doğru yanıtı şerit, biçim, arma, etiket ve trafik yönü belirler.
// Yanlış seçenekler önce aynı renk düzenini başka bir bağlamda taşıyan (tuzak) ülkelerden seçilir.
export function makeVaryant(env, variant, pool, rng, o = {}) {
  if (!variant || !variant.scored || !env.variantVisible(variant)) return null;
  for (const b of blurFallbacks(o.blur || 'yari')) {
    const ctx = makeContext(env, variant.cc, { blur: b, mask: o.mask || VARYANT_MASK, vehicle: true, variant, set: 'active' });
    const all = rankedDistractors(env, ctx, pool, rng);
    const traps = all.filter((x) => env.sharesColour(x, variant));
    const ds = uniq([...traps, ...all]).slice(0, 3);
    if (ds.length < 3) continue;
    const options = shuffle([variant.cc, ...ds], rng).map((x) => countryOption(env, x));
    return finalize(env, baseCard('tani', ctx, {
      variant: 'varyant',
      plateVariant: variant,
      options,
      answer: variant.cc,
      question_tr: 'Bu plaka hangi ülkeye ait?',
      level: o.level ?? null,
      grid: 'faz1',
    }));
  }
  return null;
}

// Varyant plakada "ilk nereye bakarsın?": renk ipucu yanlış seçenekler arasındadır (tuzak);
// doğru yanıt, adayları eleyen ilk ipucudur.
export function makeVaryantNereye(env, variant, pool, rng, o = {}) {
  if (!variant || !variant.scored || !env.variantVisible(variant)) return null;
  return makeNereye(env, variant.cc, pool, o.blur || 'yari', rng, {
    mask: o.mask || VARYANT_MASK,
    variant,
    set: 'active',
    scene: false,
    include: ['arka_zemin', 'arka_yazi'],
  });
}

// Sahne kartı: kutu gösterilir, plaka ve araç kutusu boştur. Doğru yanıt, bu değerin kayıtlı
// olduğu ülkedir; yanlış seçeneklerin aynı ailede kayıtlı başka bir değeri vardır.
export function makeSahne(env, feature, rng, o = {}) {
  if (!feature || !feature.usable || !feature.option) return null;
  return feature.kind === 'bolge' ? makeSahneBolge(env, feature, rng, o) : makeSahneUlke(env, feature, rng, o);
}

function makeSahneUlke(env, feature, rng, o = {}) {
  const targets = feature.supports.filter((cc) => env.coreSet.has(cc));
  const wrong = env.scene.wrongCandidates(feature);
  if (!targets.length || wrong.length < 2) return null;
  const cc = pick(targets, rng);
  const ds = sample(wrong, Math.min(3, wrong.length), rng);
  const cue = sceneCue(feature);
  const options = shuffle([cc, ...ds], rng).map((x) => countryOption(env, x));
  return finalize(env, {
    type: o.type || 'tani',
    variant: 'sahne',
    cc,
    sides: [],
    blur: 'net',
    mask: [],
    plate: false,
    vehicle: false,
    grid: 'faz1',
    cues: [cue],
    scenes: [cue],
    scored: true,
    timeLimitSec: null,
    level: null,
    traits: [cue.trait],
    question_tr: `Bu ${BOX_NOUN[cue.box]} aşağıdaki ülkelerden hangisini destekler?`,
    options,
    answer: cc,
    sources: feature.sources,
  });
}

function makeSahneBolge(env, feature, rng, o = {}) {
  const cc = feature.supports[0];
  const others = env.scene.regionCandidates(feature);
  if (!env.coreSet.has(cc) || !feature.regionGroup || others.length < 2) return null;
  const ds = sample(others, Math.min(3, others.length), rng);
  const cue = sceneCue(feature);
  const options = shuffle([
    { id: feature.regionGroup, label_tr: feature.region_tr },
    ...ds.map((x) => ({ id: x.group, label_tr: x.label_tr })),
  ], rng);
  return finalize(env, {
    type: o.type || 'tani',
    variant: 'sahne-bolge',
    cc,
    sides: [],
    blur: 'net',
    mask: [],
    plate: false,
    vehicle: false,
    grid: 'faz1',
    cues: [cue],
    scenes: [cue],
    scored: true,
    timeLimitSec: null,
    level: null,
    traits: [cue.trait],
    question_tr: `Bu ${BOX_NOUN[cue.box]} ${env.nameOf(cc)} içinde hangi bölgeyi destekler?`,
    options,
    answer: feature.regionGroup,
    sources: feature.sources,
  });
}

// Tekrar dersi için: bir sahne ailesinden üretilebilen ilk kart.
export function makeSahneFamily(env, familyId, rng) {
  const list = shuffle((env.scene.byFamily.get(familyId) || []).filter((f) => f.usable), rng);
  for (const f of list) {
    const made = makeSahne(env, f, rng);
    if (made) return made;
  }
  return null;
}

// ---------- öğretim kartları (puanlanmaz) ----------

function hardList(env, trait, value) {
  return env.core.filter((cc) => {
    const v = env.hardValue(cc, trait);
    return v && v.value === value;
  });
}

function unionSources(env, list) {
  const seen = new Map();
  for (const cc of list) for (const s of env.sourcesFor(cc)) seen.set(s.id, s);
  return [...seen.values()];
}

function ipucu(env, key) {
  const lht = env.core.filter((cc) => env.traffic.get(cc).side === 'sol');
  const rht = env.core.filter((cc) => env.traffic.get(cc).side === 'sag');
  const ex = (cc, caption, blur = 'net', mask = []) => ({ cc, side: 'arka', blur, mask, caption_tr: caption });
  const cards = {
    'trafik-1': {
      title_tr: 'Trafik yönü',
      body_tr: [
        'İlk bakılacak şeylerden biri: araçlar yolun solundan mı, sağından mı akıyor?',
        `Çekirdek 50 ülkenin ${lht.length} tanesinde trafik soldan akar: ${names(env, lht)}. Diğer ${rht.length} ülkede sağdan akar.`,
        `Genişletme kümesindeki ${env.expansion.length} ülkenin ${env.expansion.filter((cc) => env.traffic.get(cc).side === 'sol').length} tanesinde daha trafik soldan akar.`,
        'Araç kutusundaki şemada aracın bulunduğu şeride bak. Direksiyon sağdaysa trafik soldan, soldaysa sağdan akar; "sağdan direksiyon" ile "sağdan trafik" karıştırılır.',
      ],
      examples: [],
      vehicles: ['sol', 'sag'],
      sources: [env.trafficSource('wp-lht-1386816282')].filter(Boolean),
    },
    'trafik-2': {
      title_tr: 'Tek ipucu yetmez',
      body_tr: [
        `Soldan trafik ${lht.length} ülkeyi kapsar; sağdan trafik ${rht.length} ülkeyi. Tek başına hiçbir zaman ülkeyi belirlemez.`,
        'Bu yüzden her kartta ikinci bir ipucu gerekir: plakanın rengi, şeridi, üst bandı, arması, biçimi ya da plakadaki harfler.',
      ],
      examples: [],
      vehicles: ['sol'],
      sources: [env.trafficSource('wp-lht-1386816282')].filter(Boolean),
    },
    'yazi-1': {
      title_tr: 'Plakadaki harfler',
      body_tr: [
        'Latin harfleri birçok ülkede görülür. Latin dışı harfler çok daha ayırt edicidir: kanji ile hiragana Japonya\'da, Hangul Kore\'de, Tay yazısı Tayland\'da.',
        'Yazı ipucu yalnızca plakada Latin dışı harf gerçekten görünüyorsa kullanılır; Latin plakalarda adayları elemez.',
      ],
      examples: [
        ex('JP', 'Japonya: kanji + hiragana', 'net', ['kod', 'ulke_adi']),
        ex('KR', 'Kore: Hangul', 'net', ['kod', 'ulke_adi']),
        ex('TH', 'Tayland: Tay yazısı', 'net', ['kod', 'ulke_adi']),
      ],
      sources: unionSources(env, ['JP', 'KR', 'TH']),
    },
    'yazi-2': {
      title_tr: 'Latin gibi görünen Kiril',
      body_tr: [
        'Rusya, Ukrayna ve Moğolistan plakalarındaki Kiril harfleri Latin harflerine benzer (A, B, E, K, M, H, O, P, C, T, Y, X). Plaka Latin gibi okunur.',
        'Bu yüzden bu ülkelerde yazı ipucu işe yaramaz; renk, şerit, bölge kutusu gibi başka ipuçlarına bakılır.',
      ],
      examples: [
        ex('RU', 'Rusya: Kiril, Latin gibi görünür', 'net', ['kod', 'ulke_adi']),
        ex('UA', 'Ukrayna: Kiril, Latin gibi görünür', 'net', ['kod', 'ulke_adi']),
      ],
      sources: unionSources(env, ['RU', 'UA']),
    },
    'renk-1': {
      title_tr: 'Plaka rengi',
      body_tr: [
        'Çoğu plaka beyaz zemin, siyah yazıdır. Farklı olanlar hemen göze çarpar.',
        `Sarı arka zemin: ${names(env, hardList(env, 'arka_zemin', 'sarı'))}. Siyah zemin: ${names(env, hardList(env, 'arka_zemin', 'siyah'))}. Yeşil yazı: ${names(env, hardList(env, 'arka_yazi', 'yeşil'))}. Mavi yazı: ${names(env, hardList(env, 'arka_yazi', 'mavi'))}. Kırmızı yazı: ${names(env, hardList(env, 'arka_yazi', 'kırmızı'))}.`,
        'Bazı ülkelerde ön ve arka plaka farklı renktedir (ör. Birleşik Krallık: ön beyaz, arka sarı).',
      ],
      examples: [
        ex('GB', 'Birleşik Krallık: arka sarı'),
        ex('MY', 'Malezya: siyah zemin'),
        ex('JP', 'Japonya: yeşil yazı'),
        ex('BE', 'Belçika: kırmızı yazı'),
      ],
      sources: unionSources(env, ['GB', 'MY', 'JP', 'BE']),
    },
    'renk-2': {
      title_tr: 'Tam bulanık plakada ne kalır?',
      body_tr: [
        'Tam bulanık plakada seri ve bütün yazılar okunmaz. Geriye zemin ve yazı rengi, mavi şerit, üst bant, arma silueti ve biçim kalır.',
        'Bu ipuçları çoğu zaman ülkeyi tek başına belirlemez; adayları daraltır. Bir sonraki dersde şerit ve bant ipuçlarını ekleyeceğiz.',
      ],
      examples: [
        ex('GB', 'Tam bulanık: sarı zemin, uzun biçim', 'tam'),
        ex('JP', 'Tam bulanık: yeşil yazı, kısa biçim', 'tam'),
        ex('AR', 'Tam bulanık: üst bant, orta biçim', 'tam'),
      ],
      sources: unionSources(env, ['GB', 'JP', 'AR']),
    },
    'serit-1': {
      title_tr: 'Sol şerit',
      body_tr: [
        `AB şeridi: mavi zemin üzerinde sarı yıldız çemberi ve ülke kodu (${names(env, hardList(env, 'serit', 'ab'))}).`,
        `Bayrak + ülke kodu şeridi, yıldız çemberi yok: ${names(env, hardList(env, 'serit', 'ulke_kodu'))}. Şeritsiz plakalar: geri kalan ülkeler.`,
        'Şeritteki ülke kodu en hızlı ipucudur; bu derste kod gizlenir, şeridin türüne bakılır.',
      ],
      examples: [
        ex('DE', 'Almanya: AB şeridi', 'yari', ['kod', 'ulke_adi']),
        ex('TR', 'Türkiye: bayrak + kod şeridi', 'yari', ['kod', 'ulke_adi']),
        ex('JP', 'Japonya: şerit yok', 'yari', ['kod', 'ulke_adi']),
      ],
      sources: unionSources(env, ['DE', 'TR', 'JP']),
    },
    'serit-2': {
      title_tr: 'Mercosur üst bandı',
      body_tr: [
        `Üst bant: plakanın üstünde mavi bir şerit, içinde ülke adı ve bayrak. ${names(env, hardList(env, 'ust_bant', 'mercosur'))} plakalarında görülür.`,
        'Tam bulanıkta üst banttaki yazı okunmaz ama bant ve bayrak silueti kalır. Şerit ve üst bant birlikte "bölgesel ipucu"dur: ülkeyi değil bölgeyi gösterir.',
      ],
      examples: [
        ex('BR', 'Brezilya: Mercosur üst bandı', 'yari', ['kod', 'ulke_adi']),
        ex('AR', 'Arjantin: Mercosur üst bandı', 'yari', ['kod', 'ulke_adi']),
        ex('UY', 'Uruguay: Mercosur üst bandı', 'yari', ['kod', 'ulke_adi']),
      ],
      sources: unionSources(env, ['BR', 'AR', 'UY']),
    },
    'eleme-1': {
      title_tr: 'Eleme kuralı',
      body_tr: [
        'Bir ipucu ülkeyi yalnızca "asla olmaz" ve kaynak güveni yüksekse eler. "Bazen" ya da "nadiren" olan değer ülkeyi elemez.',
        '"Bilinmiyor" hiçbir zaman elemez. Bu yüzden önce görünen ipuçlarını say, sonra her adayı tek tek kontrol et.',
      ],
      examples: [ex('GB', 'Sarı arka zemin: Birleşik Krallık', 'tam')],
      sources: unionSources(env, ['GB']),
    },
    'eleme-2': {
      title_tr: 'Çelişki ve doğrulama',
      body_tr: [
        'Ticari, taksi, eski ya da özel plakalarda farklı renkler görülebilir. Böyle bir değer ülkeyi elemez; "doğrulanmalı" olarak işaretlenir.',
        'Eleme masasındaki ile aynı kural geçerlidir: şüpheli adayı tut, başka bir ipucuyla doğrula.',
      ],
      examples: [ex('JP', 'Japonya: kei araçlarda sarı zemin de görülür', 'tam')],
      sources: unionSources(env, ['JP']),
    },
    // ---- sahne birimi (levha ve yazı) ----
    'levha-yazi-1': {
      title_tr: 'Dur, yol ver ve tek yön',
      body_tr: [
        'Dur levhasının yazısı ülkeye göre değişir: Türkiye’de DUR, Meksika ve Guatemala’da ALTO, Malezya’da BERHENTI.',
        'Yol ver levhası GIVE WAY (Birleşik Krallık, Avustralya; Yeni Zelanda’da kırmızı yazı) ya da YIELD (İrlanda; ABD de kullanır) olabilir.',
        'Tek yön levhası: Einbahnstraße (Almanya), EINBAHN (Avusturya), ONE WAY (ABD; Kanada’da da benzeri var).',
        'Bu yazılar ülkeyi destekler ama elemez: aynı yazı birkaç ülkede görülebilir. Levha kutusu, plakadan bağımsız ikinci bir ipucudur.',
      ],
      scenes: [['dur-dur', 'Türkiye: DUR'], ['dur-alto', 'Meksika, Guatemala: ALTO'], ['dur-berhenti', 'Malezya: BERHENTI'], ['tekyon-einbahnstrasse', 'Almanya: Einbahnstraße'], ['tekyon-einbahn', 'Avusturya: EINBAHN'], ['tekyon-one-way', 'ABD: ONE WAY']],
    },
    'levha-yazi-2': {
      title_tr: 'Hız, yol numarası ve durak',
      body_tr: [
        'Hız levhasının yazısı: SPEED LIMIT (ABD), MAXIMUM (Kanada), Sone (Norveç). Sollama yasağı: sarı, yana bakan üçgende NO PASSING ZONE (ABD).',
        'Yol numarası: üstünde MEXICO yazan kalkan (Meksika), sarı altıgen (Malezya), yeşil levhada kırmızı kalkan (Yeni Zelanda), SS / SR / SP (İtalya), A / M / B (Birleşik Krallık).',
        'Otobüs durağı: sarı-yeşil H (Almanya, Avusturya), küçük siyah-sarı levha (Danimarka), mavi zeminde büyük beyaz M (Norveç, İsveç).',
      ],
      scenes: [['hiz-speed-limit', 'ABD: SPEED LIMIT'], ['hiz-maximum', 'Kanada: MAXIMUM'], ['gecis-no-passing', 'ABD: NO PASSING ZONE'], ['yolno-mexico', 'Meksika: MEXICO kalkanı'], ['yolno-altigen', 'Malezya: sarı altıgen'], ['yolno-ss-sr-sp', 'İtalya: SS / SR / SP'], ['durak-h', 'Almanya, Avusturya: H'], ['m-levhasi', 'Norveç, İsveç: M']],
    },
    'levha-renk-1': {
      title_tr: 'Viraj okları ve uyarı levhaları',
      body_tr: [
        'Viraj oklarının renk düzeni: mavi zemin, beyaz ok (Fransa, İspanya); siyah zemin, beyaz ok (Birleşik Krallık, İspanya, Yunanistan, İtalya, İsviçre); siyah zemin, sarı ok (İrlanda, Brezilya, Kamboçya, Portekiz); sarı zemin, siyah ok (Şili, Uruguay, Tayvan); kırmızı zemin, beyaz ok (Macaristan, Ukrayna).',
        'Uyarı levhası: sarı eşkenar dörtgen (İrlanda); kırmızı kenarlı beyaz üçgen (Birleşik Krallık, Güney Afrika, Kenya); kırmızı kenarlı sarı üçgen (Kore, İsveç, Yunanistan).',
        'Renk düzeni yaygın olabilir. Ayırt edici olan, aynı ailedeki farklı düzenlerdir: önce zemin rengine, sonra ok rengine bak.',
      ],
      scenes: [['viraj-mavi-beyaz', 'Fransa, İspanya: mavi-beyaz'], ['viraj-siyah-beyaz', 'Birleşik Krallık, İspanya, Yunanistan, İtalya, İsviçre: siyah-beyaz'], ['viraj-siyah-sari', 'İrlanda, Brezilya, Kamboçya, Portekiz: siyah-sarı'], ['viraj-sari-siyah', 'Şili, Uruguay, Tayvan: sarı-siyah'], ['viraj-kirmizi-beyaz', 'Macaristan, Ukrayna: kırmızı-beyaz'], ['uyari-sari-baklava', 'İrlanda: sarı eşkenar dörtgen'], ['uyari-kirmizi-beyaz-ucgen', 'Birleşik Krallık, Güney Afrika, Kenya: beyaz üçgen'], ['uyari-kirmizi-sari-ucgen', 'Kore, İsveç, Yunanistan: sarı üçgen']],
    },
    'levha-renk-2': {
      title_tr: 'Yön, yaya ve yerleşim levhaları',
      body_tr: [
        'Yön levhası: mavi zemin (Finlandiya, İtalya, İsviçre, Belçika), yeşil zemin (Polonya, Kore, Kenya), sarı zemin (Norveç), beyaz zemin (Fransa, İspanya, Portekiz).',
        'Yaya geçidi levhasındaki şerit sayısı: yedi (İsviçre), beş (Almanya, Finlandiya, İtalya, Portekiz, Macaristan, Danimarka), dört (Norveç, İsveç), üç (Rusya, Ukrayna); iki yatay noktalı çizgi (Belçika, Yunanistan), tek yatay çizgi (Polonya).',
        'Yerleşim levhası: sarı zemin (Almanya), üstte ve altta kalın mavi şerit (Yunanistan), altında iki harfli kanton kısaltması (İsviçre).',
      ],
      scenes: [['yon-mavi', 'Finlandiya, İtalya, İsviçre, Belçika: mavi'], ['yon-yesil', 'Polonya, Kore, Kenya: yeşil'], ['yon-sari', 'Norveç: sarı'], ['yaya-7', 'İsviçre: yedi şerit'], ['yaya-5', 'Almanya, Finlandiya, İtalya, Portekiz, Macaristan, Danimarka: beş şerit'], ['yaya-3', 'Rusya, Ukrayna: üç şerit'], ['yaya-2-cizgi', 'Belçika, Yunanistan: iki çizgi'], ['yerlesim-sari', 'Almanya: sarı'], ['yerlesim-mavi-serit', 'Yunanistan: mavi şeritli'], ['yerlesim-kanton', 'İsviçre: kanton kısaltması']],
    },
    'levha-renk-3': {
      title_tr: 'Levha arkası ve ayağı',
      body_tr: [
        'Levhanın arka yüzü: turkuaz-mavi (Ekvador), turuncu (Belçika), siyah ya da koyu gri (Brezilya, Almanya, Romanya), ön kenarı arkaya kıvrık (Hollanda).',
        'Levha ayağı: siyah-beyaz şeritli (Peru, Sri Lanka, Hindistan, Malezya), kalın kare kesitli beyaz ve altı siyah (Tayland), üst ucunda uzun yarıklar (Şili), haç biçimli beyaz destek (Kolombiya), mavi-beyaz bant (Finlandiya, İsveç).',
        'Arka yüz ve ayak her levhada görülmez; "bazen" olan bir ipucudur. Görürsen destekler, görmezsen bir şey söylemez.',
      ],
      scenes: [['arka-turkuaz', 'Ekvador: turkuaz arka yüz'], ['arka-turuncu', 'Belçika: turuncu arka yüz ve ayak'], ['arka-siyah', 'Brezilya, Almanya, Romanya: siyah arka yüz'], ['arka-kivrik-kenar', 'Hollanda: kıvrık kenar'], ['ayak-siyah-beyaz', 'Peru, Sri Lanka, Hindistan, Malezya: siyah-beyaz şerit'], ['ayak-kare-siyah-taban', 'Tayland: kare kesit, altı siyah'], ['ayak-yarik', 'Şili: yarıklar'], ['ayak-hac', 'Kolombiya: haç destek'], ['ayak-mavi-beyaz', 'Finlandiya, İsveç: mavi-beyaz bant']],
    },
    'yazi-harf-1': {
      title_tr: 'Aksanlar ve özel harfler',
      body_tr: [
        'Almanca: ä ö ü ß (Almanya, Avusturya, İsviçre). Macarca: ő ű. Çekçe: ř ě ů. Rumence: ă ș ț. Portekizce: ã õ ç. Lehçe: Ł Ą Ę Ń. Türkçe: ı İ ğ ş ç ö ü.',
        'İskandinav dilleri: Æ Ø Å (Danimarka, Norveç), Å Ä Ö (İsveç, Finlandiya), ä ö ve çift ünlüler (Finlandiya).',
        'Kiril: ы э ё ъ (Rusya), Ө Ү (Moğolistan), Є Ґ І Ї (Ukrayna).',
      ],
      scenes: [['harf-almanca', 'Almanya, Avusturya, İsviçre: ä ö ü ß'], ['harf-macarca', 'Macaristan: ő ű'], ['harf-cekce', 'Çekya: ř ě ů'], ['harf-rumence', 'Romanya: ă ș ț'], ['harf-portekizce', 'Portekiz: ã õ ç'], ['harf-lehce', 'Polonya: Ł Ą Ę Ń'], ['harf-turkce', 'Türkiye: ı İ ğ ş ç ö ü'], ['harf-danca-norvecce', 'Danimarka, Norveç: Æ Ø Å'], ['harf-isvecce', 'İsveç, Finlandiya: Å Ä Ö'], ['harf-rusca', 'Rusya: ы э ё ъ'], ['harf-mogolca', 'Moğolistan: Ө Ү'], ['harf-ukraynaca', 'Ukrayna: Є Ґ І Ї']],
    },
    'yazi-harf-2': {
      title_tr: 'Harf ipucu nasıl okunur?',
      body_tr: [
        'Tek harf çoğu zaman ülkeyi belirlemez: Æ Ø Å hem Danca hem Norveççede var; ä ve ö Almanca, Fince ve İsveççede görülür.',
        'Birden fazla sözcüğe bak: harflerin bir arada bulunması (ör. ı, İ, ğ, ş, ç, ö, ü) daha güçlü bir ipucudur. İtalyancada çift ünsüzler ve çok sayıda i, Lehçede sz ve cz kümeleri görülür.',
        'Harf ipucu destekler; plaka ya da trafik yönü gibi eleyici bir ipucuyla birlikte kullanılır.',
      ],
      scenes: [['harf-danca-norvecce', 'Danimarka, Norveç: Æ Ø Å'], ['harf-italyanca', 'İtalya: çift ünsüzler, çok sayıda i'], ['harf-lehce-kume', 'Polonya: sz, cz, w']],
    },
    'yazi-sokak-1': {
      title_tr: 'Sokak adı sözcükleri',
      body_tr: [
        'Sokak adının sonu ya da başı: utca / út (Macaristan), tie / katu (Finlandiya), -vej (Danimarka), vei / veien / gate / gata (Norveç, İsveç), -vägen / -gatan (İsveç, Norveç), Rua (Portekiz, İspanya), fontein / dorp / kop / berg (Güney Afrika).',
        'Kiril: улица / ул. (Rusya), вулиця / вул. (Ukrayna), город / г. (Rusya), місто / м. (Ukrayna). Ukraynaca sözcük baştaki в harfiyle ayrılır.',
      ],
      scenes: [['sokak-utca', 'Macaristan: utca / út'], ['sokak-tie', 'Finlandiya: tie / katu'], ['sokak-vej', 'Danimarka: -vej'], ['sokak-vei', 'Norveç, İsveç: vei / gate'], ['sokak-vagen', 'İsveç, Norveç: -vägen / -gatan'], ['sokak-rua', 'Portekiz, İspanya: Rua'], ['sokak-afrikaans', 'Güney Afrika: fontein / dorp'], ['sokak-ulitsa', 'Rusya: улица / ул.'], ['sokak-vulitsa', 'Ukrayna: вулиця / вул.'], ['sokak-gorod', 'Rusya: город / г.'], ['sokak-misto', 'Ukrayna: місто / м.']],
    },
    'yazi-sokak-2': {
      title_tr: 'Etiketler, birimler ve bölgesel adlar',
      body_tr: [
        'Fiyat etiketinde Rp (Endonezya); mil ve feet birimleri (ABD, Birleşik Krallık).',
        'İspanya’da bölgeye göre: carrer ve Gual permanent (Katalanca bölgeler), kalea (Bask ülkesi / kuzey Navarra), Rúa ve A Pena / O Burgo (Galicia).',
        'Bölgesel ad ülkeyi değil, ülke içindeki bölgeyi destekler.',
      ],
      scenes: [['para-rp', 'Endonezya: Rp'], ['birim-mil', 'ABD, Birleşik Krallık: mph / feet'], ['es-carrer', 'Katalanca bölgeler: carrer'], ['es-kalea', 'Bask ülkesi / kuzey Navarra: kalea'], ['es-rua', 'Galicia: Rúa'], ['es-a-pena', 'Galicia: A Pena / O Burgo']],
    },
    'yazi-sistem-1': {
      title_tr: 'Yazı sistemleri',
      body_tr: [
        'Latin dışı yazılar en güçlü sahne ipucudur: Hangul (Kore), Tay yazısı (Tayland), Khmer (Kamboçya), Sinhala (Sri Lanka), kanji + hiragana (Japonya), geleneksel Çince (Tayvan), Devanagari (Hindistan), Yunan alfabesi (Yunanistan), Kiril (Rusya, Moğolistan, Ukrayna).',
        'Yalnızca kanji içeren kısa bir tabeladan Japonca–Çince ayrımı yapılamaz; hiragana işaretlerine bak.',
      ],
      scenes: [['sistem-hangul', 'Kore: Hangul'], ['sistem-tay', 'Tayland: Tay yazısı'], ['sistem-khmer', 'Kamboçya: Khmer'], ['sistem-sinhala', 'Sri Lanka: Sinhala'], ['sistem-kanji-hiragana', 'Japonya: kanji + hiragana'], ['sistem-geleneksel-cince', 'Tayvan: geleneksel Çince'], ['sistem-devanagari', 'Hindistan: Devanagari'], ['sistem-yunan', 'Yunanistan: Yunan alfabesi'], ['sistem-kiril', 'Rusya, Moğolistan, Ukrayna: Kiril']],
    },
    'yazi-sistem-2': {
      title_tr: 'Çift dilli yazılar ve bölgeler',
      body_tr: [
        'Çift dilli levhalar: İngilizce + italik İrlandaca (İrlanda), Yunanca sarı + Latin beyaz (Yunanistan), Malayca + Çince tabelalar (Malezya, Endonezya).',
        'Hindistan’da eyalete göre yazı değişir: Marathi (Maharashtra), Gurmukhi (Punjab), Gujarati (Gujarat), Kannada (Karnataka), Telugu (Telangana), Tamil (Tamil Nadu), Odia (Odisha), Malayalam (Kerala), Meitei (Manipur).',
        'Bölgesel yazı ülkeyi göstermez; ülke doğrulanmadan bölge ipucu ülke eleme kuralı yapılmaz.',
      ],
      scenes: [['ikidil-irlandaca', 'İrlanda: İngilizce + İrlandaca'], ['ikidil-yunanca', 'Yunanistan: Yunanca + Latin'], ['ikidil-malayca-cince', 'Malezya, Endonezya: Malayca + Çince'], ['in-maharashtra', 'Maharashtra: Marathi'], ['in-punjab', 'Punjab: Gurmukhi'], ['in-gujarat', 'Gujarat: Gujarati'], ['in-karnataka', 'Karnataka: Kannada'], ['in-tamil-nadu', 'Tamil Nadu: Tamil'], ['in-kerala', 'Kerala: Malayalam']],
    },
    // ---- sahne birimi (direk ve yol çizgisi) ----
    'direk-govde-1': {
      title_tr: 'Beton direkte delikler ve oyuklar',
      body_tr: [
        'Beton direkler ülkeye göre farklı oyuk ve delik düzenleri taşır: basamak benzeri çıkıntı ve girintiler (Japonya, Fransa, Ekvador, Kamboçya; İspanya’da da yaygın), yanlarda sıralanmış küçük delikler (Tayland, Belçika, Kamboçya, Portekiz), alt yarısında içinden görülebilen büyük delikler (Sri Lanka, Romanya), alt bölümünde uzun dikdörtgen oyuklar (Brezilya), iki yanında uzun girinti (Şili), zemine kadar uzanan dar uzun delikler (Macaristan).',
        'Aynı ailede birbirine benzeyen düzenler vardır: Romanya’nın büyük delikleriyle Macaristan’ın dar uzun delikleri, Ekvador’un çok sayıda küçük basamak oyuğuyla Brezilya’nın daha az sayıda uzun oyuğu karşılaştırılır.',
        'Deliklerin biçimi destekler; görmemek ülkeyi elemez.',
      ],
      scenes: [['basamak', 'Japonya, Fransa, Ekvador, Kamboçya: basamak'], ['kucuk-delik', 'Tayland, Belçika, Kamboçya, Portekiz: küçük delik'], ['buyuk-delik', 'Sri Lanka, Romanya: büyük delik'], ['uzun-dikdortgen-oyuk', 'Brezilya: uzun dikdörtgen oyuk'], ['iki-yanda-uzun-girinti', 'Şili: iki yanda girinti'], ['dar-uzun-delik', 'Macaristan: dar uzun delik']],
    },
    'direk-govde-2': {
      title_tr: 'Direk yapısı',
      body_tr: [
        'Direğin yapısı da bir ipucudur: merdiven ya da kafes biçimli metal direk (Türkiye), sekizgen kesitli direk (Meksika, Filipinler; Kolombiya, Ekvador ve Malezya’da da bulunur), yan yana çift beton direk (Arjantin, Çekya; Bolivya’da da görülür), ahşap A biçimli direk (Arjantin), doğal ağaç gövdesi gibi eğri ahşap direk (Bolivya), kare beton direk ve tabanında beton destek bloğu (Rusya; Ukrayna ile ortak), uzun koyu kahverengi ahşap direk (Yunanistan).',
        'Kırsalda sokak tipi küçük direklerden çok iri yüksek gerilim hatları görülmesi Danimarka lehine olabilir.',
        'Yuvarlak ahşap direk (Avusturya) ve yuvarlak beton direk (Romanya) komşu ülkelerde de bulunduğundan tek başına ayırt etmez; yalnızca tanıtılır, puanlanan kartta kullanılmaz.',
      ],
      scenes: [['kafes-metal', 'Türkiye: kafes metal direk'], ['sekizgen', 'Meksika, Filipinler: sekizgen kesit'], ['cift-beton', 'Arjantin, Çekya: çift beton direk'], ['a-bicimli-ahsap', 'Arjantin: A biçimli ahşap'], ['egri-ahsap', 'Bolivya: eğri ahşap'], ['kare-taban-blogu', 'Rusya: kare direk, taban bloğu'], ['koyu-kahve-ahsap', 'Yunanistan: koyu kahverengi ahşap'], ['buyuk-yuksek-gerilim', 'Danimarka: iri yüksek gerilim hatları']],
    },
    'direk-boya-1': {
      title_tr: 'Direk boyası ve şeritleri',
      body_tr: [
        'Direk boyası: kısa sarı şeritler zemine ulaşmadan biter (Kore; Japonya’da kısa dikey ya da çapraz sarı şeritli reflektör), sarı-siyah çapraz şerit zemine kadar uzanır (Tayvan), kırmızı-beyaz boyama (Endonezya), siyah-sarı ya da siyah-turuncu bantlar (Kolombiya), direğin altı pembe, yeşil ya da iki renk birlikte (Guatemala), gövdenin alt kısmı beyaz (Romanya; Ukrayna ve Rusya’da da görülür).',
        'Japonya, Kore ve Tayvan’ın sarı-siyah şeritleri en çok karıştırılan üçlüdür: önce şeridin zemine ulaşıp ulaşmadığına bak.',
        'Boya ülke bayrağı renkleriyle uyumlu olabilir (Endonezya) ama tek başına kesin değildir.',
      ],
      scenes: [['sari-siyah-capraz-kisa', 'Kore, Japonya: kısa sarı şerit'], ['sari-siyah-capraz-zemine', 'Tayvan: zemine kadar şerit'], ['kirmizi-beyaz', 'Endonezya: kırmızı-beyaz'], ['siyah-sari-turuncu-bant', 'Kolombiya: siyah-sarı bant'], ['pembe-yesil-taban', 'Guatemala: pembe-yeşil taban'], ['beyaz-taban', 'Romanya: beyaz taban']],
    },
    'direk-boya-2': {
      title_tr: 'Direk etiketleri',
      body_tr: [
        'Direk etiketleri: küçük mavi dikdörtgen metal etiket (Fransa), sarı uyarı etiketinde yıldırım ve çarpılan insan figürü (Birleşik Krallık), sarı uyarı etiketinde yalnızca yıldırım (İrlanda), çok büyük sarı etiketin ortasında yerleşim adı (Romanya), etikette kafatası ve tehlike uyarısı (Kenya), siyah kutuda üç harfli il kısaltması ve rakamlar (Tayland), siyah ya da beyaz küçük tanımlama etiketi (Malezya).',
        'Birleşik Krallık ve İrlanda’nın sarı uyarı etiketleri birlikte görülür: insan figürü olup olmadığına bak.',
        'Etiket rengi bölgeye ve görüntü nesline bağlıdır; etiket yokluğu ülkeyi elemez. Küçük beyaz etiket (İtalya, Almanya) başka ülkelerde de olduğundan puanlanan kartta kullanılmaz.',
      ],
      scenes: [['kucuk-mavi-dikdortgen', 'Fransa: küçük mavi etiket'], ['sari-yildirim-insan', 'Birleşik Krallık: yıldırım ve insan'], ['sari-yildirim-tek', 'İrlanda: yalnızca yıldırım'], ['buyuk-sari-yerlesim-adi', 'Romanya: büyük sarı etiket'], ['kafatasi-tehlike', 'Kenya: kafatası ve tehlike'], ['siyah-kutu-il-kisaltmasi', 'Tayland: siyah kutuda kısaltma'], ['kucuk-siyah-beyaz', 'Malezya: küçük siyah-beyaz etiket']],
    },
    'direk-baslik-1': {
      title_tr: 'Direk başlığı ve kolları',
      body_tr: [
        'Direğin tepesi: üç çatallı başlık (Hindistan, İtalya, Uruguay, Çekya), L biçimli çapraz kol (Kenya), çapraz destek kolları (Ukrayna; Rusya ile ortak), tepeye yakın çift bağlantılı lamba kolu (Finlandiya, İsveç), ahşap direkte ince yatay tırmanma çubukları (Birleşik Krallık, İrlanda), ahşap direğin tepesinde küçük siyah metal başlık (İsveç; Nordik komşularla ortak), arpı andıran metal taşıyıcı ve yan yana beş dikey izolatör (Yunanistan), yatay traverslerde kuş sırası gibi ince beyaz izolatörler (Güney Afrika).',
        'Çatal başlığı ve tırmanma çubukları tek başına ülke belirlemez; aynı ailedeki farklı başlıklarla karşılaştırılır.',
      ],
      scenes: [['uc-catal', 'Hindistan, İtalya, Uruguay, Çekya: üç çatal'], ['l-capraz-kol', 'Kenya: L biçimli kol'], ['capraz-destek-kol', 'Ukrayna: çapraz destek kolları'], ['lamba-kolu-cift-baglanti', 'Finlandiya, İsveç: çift bağlantılı lamba kolu'], ['tirmanma-cubugu', 'Birleşik Krallık, İrlanda: tırmanma çubukları'], ['siyah-metal-baslik', 'İsveç: siyah metal başlık'], ['arp-tasiyici', 'Yunanistan: arp taşıyıcı'], ['bes-dikey-izolator', 'Yunanistan: beş dikey izolatör'], ['kus-sirasi-izolator', 'Güney Afrika: kuş sırası izolatörler']],
    },
    'direk-baslik-2': {
      title_tr: 'Bölgesel direkler',
      body_tr: [
        'Bazı direk özellikleri ülkeyi değil, ülke içindeki bölgeyi destekler: Endonezya’da Batı Java’da iki yanda girintili direkler, Orta Java’da üç çatallı başlıklar, Bali’de direk üzerinde yatay yazılı koyu mavi boyama, Nusa adalarında çok uzun destek kolları.',
        'Japonya’da Chugoku’da en üst plakanın üzerinde turuncu ok, Shikoku’da turuncu-siyah bantlar, Kansai’de yaklaşık 120 derecelik açılı kol, Hokkaido’da artı biçimli taşıyıcı. Malezya’da Johor’da siyah etikette TEL TNB, Sarawak’ta beyaz etiketler, yarımadada aydınlatma kolunda iki küçük halka.',
        'Aynı ülke içinde başka bölgelerin de kendi düzenleri vardır (ör. Kanto, Hokuriku, Chubu, Sabah); bölge kartlarında seçenek olarak karşına çıkar. Bölgesel ipucu, ülke doğrulanmadan ülke eleme kuralı yapılmaz.',
      ],
      scenes: [['id-bati-java-girinti', 'Batı Java: iki yanda girinti'], ['id-orta-java-uc-catal', 'Orta Java: üç çatal'], ['id-bali-yazi', 'Bali: koyu mavi yazı'], ['id-nusa-uzun-kol', 'Nusa adaları: uzun destek kolları'], ['jp-chugoku-ok', 'Chugoku: turuncu ok'], ['jp-shikoku-turuncu-siyah', 'Shikoku: turuncu-siyah bant'], ['jp-kansai-120', 'Kansai: 120 derecelik kol'], ['jp-hokkaido-arti', 'Hokkaido: artı taşıyıcı'], ['my-johor-tel-tnb', 'Johor: TEL TNB'], ['my-sarawak-beyaz-etiket', 'Sarawak: beyaz etiket'], ['my-yarimada-iki-halka', 'Yarımada: iki halka']],
    },
    'yol-kenar-1': {
      title_tr: 'Kenar çizgisi',
      body_tr: [
        'Kenar çizgisi: kesik sarı (İrlanda; Yeni Zelanda’da da görülebilir), küçük beyaz kare parçalar (Danimarka; İsveç’te de benzeri var), küçük parçalara bölünmüş beyaz çizgi (İsveç; Danimarka’da da benzer desen), uzun ve aralıklı beyaz kesikler (Fransa), kısa ve dar aralıklı kesikler (Romanya), çoğunlukla sürekli beyaz (Finlandiya), park yasağını belirten kırmızı (Tayvan), kent içinde çift sarı (Birleşik Krallık, İrlanda).',
        'Danimarka ve İsveç’in kenar desenleri birbirine benzer; parçaların biçimine bak: kare mi, küçük parça mı?',
      ],
      scenes: [['kesik-sari-kenar', 'İrlanda: kesik sarı kenar'], ['kucuk-kare-kenar', 'Danimarka: küçük kare parçalar'], ['kucuk-parca-kenar', 'İsveç: küçük parçalar'], ['uzun-kesik-kenar', 'Fransa: uzun kesikler'], ['kisa-dar-kesik-kenar', 'Romanya: kısa dar kesikler'], ['surekli-beyaz-kenar', 'Finlandiya: sürekli beyaz'], ['kirmizi-kenar', 'Tayvan: kırmızı kenar'], ['cift-sari-kenar', 'Birleşik Krallık, İrlanda: çift sarı']],
    },
    'yol-kenar-2': {
      title_tr: 'Bisiklet şeritleri ve zayıf kenar ipuçları',
      body_tr: [
        'Belçika’da beyaz yol çizgilerine iki yanda bisiklet şeritleri eşlik edebilir; bisiklet yolunun dışında çok kısa beyaz kesikler de görülebilir.',
        'Sarı dış kenar çizgileri ile beyaz orta çizgiler (Güney Afrika), kırsalda kesik dış kenar çizgileri (İspanya) ve yer yer kesik dış çizgiler (Hollanda) başka ülkelerle ortaktır; puanlanan kartta kullanılmaz.',
        'Kenar çizgisinin yokluğu ülke hakkında bir şey söylemez.',
      ],
      scenes: [['bisiklet-seridi', 'Belçika: iki yanda bisiklet şeridi'], ['bisiklet-disinda-kisa-kesik', 'Belçika: dışta çok kısa kesikler'], ['sari-dis-kenar', 'Güney Afrika: sarı dış kenar'], ['kesik-dis-kenar', 'İspanya: kesik dış kenar'], ['beyaz-kesik-kenar', 'Hollanda: yer yer kesik dış çizgi']],
    },
    'yol-orta-1': {
      title_tr: 'Orta çizgi',
      body_tr: [
        'Orta çizgi: iki sarı sürekli çizginin arasında kesik beyaz çizgi (Uruguay), iki sürekli beyaz çizgi arasında kesik beyaz (Güney Afrika), iki beyaz çizgi arasında sarı (Güney Afrika), orta çizgi yok ve iki beyaz kenar çizgisi (Sri Lanka, İtalya, Peru, Çekya), sarı ve beyaz orta çizgiler aynı yolda birlikte (Filipinler), uzun beyaz kesiklerin aralarında yol reflektörleri (Birleşik Krallık), belirgin kalın orta çizgi (Romanya), büyük yollarda turuncuya çalan sarı (Norveç; İsveç ve Finlandiya ile ayrımda yararlı), uzun kesikli sarı (İsviçre).',
        'Çift beyaz orta çizgi, çift sarı orta çizgi, tek sarı orta çizgi ve tümüyle beyaz çizgiler çok sayıda ülkede görülür; yalnızca tanıtılır, puanlanan kartta kullanılmaz.',
      ],
      scenes: [['sari-cift-ara-kesik-beyaz', 'Uruguay: iki sarı arasında kesik beyaz'], ['beyaz-cift-ara-kesik-beyaz', 'Güney Afrika: iki beyaz arasında kesik beyaz'], ['beyaz-cift-ara-sari', 'Güney Afrika: iki beyaz arasında sarı'], ['orta-cizgi-yok', 'Sri Lanka, İtalya, Peru, Çekya: orta çizgi yok'], ['sari-beyaz-birlikte', 'Filipinler: sarı ve beyaz birlikte'], ['beyaz-kesik-reflektor', 'Birleşik Krallık: kesikler arasında reflektör'], ['kalin-orta', 'Romanya: kalın orta çizgi'], ['turuncu-sari-orta', 'Norveç: turuncuya çalan sarı'], ['uzun-kesik-sari', 'İsviçre: uzun kesikli sarı']],
    },
    'yol-orta-2': {
      title_tr: 'Yol üzerindeki özel işaretler',
      body_tr: [
        'Yaya geçidi çizgileri sarı boyalı olabilir (İsviçre); yaya geçitlerinde beyaz ve sarı çizgiler dönüşümlü olabilir (Rusya).',
        'Güney Kore’de yol yüzeyinde kırmızı blok boyamalar ve sarı-beyaz boyalı kasisler görülebilir; Macaristan’da bisiklet yolu çizgileri sarı olabilir.',
        'Avusturya’nın Salzburg bölgesinde kilometre işareti yanında yol ortasına çizilmiş büyük beyaz kare görülebilir.',
      ],
      scenes: [['sari-yaya-gecidi', 'İsviçre: sarı yaya geçidi'], ['beyaz-sari-donusumlu-yaya', 'Rusya: beyaz-sarı dönüşümlü'], ['kirmizi-blok', 'Güney Kore: kırmızı bloklar'], ['sari-beyaz-kasis', 'Güney Kore: sarı-beyaz kasis'], ['sari-bisiklet-yolu', 'Macaristan: sarı bisiklet yolu'], ['at-salzburg-kare', 'Salzburg: yol ortasında beyaz kare']],
    },
  };
  const c = cards[key];
  if (!c) throw new Error(`Öğretim kartı bulunamadı: ${key}`);
  const scenes = (c.scenes || []).map(([id, caption_tr]) => {
    const f = env.scene.featureById.get(id);
    if (!f) throw new Error(`Öğretim sahnesi bulunamadı: ${id}`);
    return { featureId: id, box: f.box, draw: f.draw, caption_tr };
  });
  // Sahne örneklerinin kaynakları, örnekte geçen bütün kayıtların kaynaklarının birleşimidir.
  const sceneSources = [];
  const seenSources = new Set();
  for (const sc of scenes) {
    for (const src of env.scene.featureById.get(sc.featureId).sources) {
      if (!seenSources.has(src.id)) {
        seenSources.add(src.id);
        sceneSources.push(src);
      }
    }
  }
  return {
    type: 'ipucu',
    variant: key,
    key,
    scored: false,
    cc: null,
    sides: [],
    blur: 'net',
    mask: [],
    plate: false,
    vehicle: false,
    grid: 'faz1',
    cues: [],
    traits: [],
    title_tr: c.title_tr,
    body_tr: c.body_tr,
    examples: c.examples || [],
    scenes,
    vehicles: c.vehicles || [],
    sources: c.sources || sceneSources,
    options: [],
    answer: null,
  };
}

// ---------- dersler ----------

const UNIT_RECIPES = {
  nereye: ['nereye', 'nereye', 'tani', 'nereye', 'nereye', 'nereye', 'tani', 'nereye'],
  tani: ['tani', 'tani', 'yeterli', 'tani', 'ayirt', 'tani', 'tani'],
  ayirt: ['ayirt', 'ayirt-test', 'ayirt', 'tani', 'ayirt', 'ayirt-test', 'ayirt'],
  ele: ['ele', 'ele', 'yeterli', 'ele', 'tani', 'ele'],
  bolgesel: ['bolgesel', 'bolgesel', 'tani', 'bolgesel', 'bolgesel', 'bolgesel'],
  hiz: ['tani', 'ayirt', 'bolgesel', 'tani', 'ayirt', 'tani', 'bolgesel', 'ayirt'],
};
const FALLBACK_TYPES = ['tani', 'ayirt', 'nereye', 'bolgesel', 'yeterli', 'ele'];

function makeUnitCard(env, type, cc, pool, lesson, rng) {
  const blur = lesson.blur === 'karma' ? pick(['net', 'yari', 'tam'], rng) : lesson.blur;
  // Genişletme birimleri, zayıf ülke ve tekrar dersleri bütün etkin ülkeleri (86) aday havuzuna katar.
  const set = lesson.set === 'expansion' || lesson.set === 'active' ? 'active' : 'core';
  const o = {
    level: lesson.crownLevel,
    timeLimitSec: lesson.timeLimitSec,
    grid: lesson.key === 'nereye' ? 'tam' : 'faz1',
    set,
    wide: set === 'active' ? env.active : env.core,
    // "Nereye bakmalı?" ve "Ayırt et" derslerinde kod ve ülke adı önce gizlenir; aksi halde yanıt hep
    // "ülke kodu" olur. Kod olmadan çift ayrılamıyorsa üretici kodu açık gösterir.
    mask: lesson.key === 'nereye' || lesson.key === 'ayirt' ? ['kod', 'ulke_adi'] : [],
  };
  const fast = lesson.key === 'hiz';
  switch (type) {
    case 'tani': return makeTani(env, cc, pool, blur, rng, { ...o, type: fast ? 'hiz' : 'tani', variant: fast ? 'tani' : null });
    case 'ayirt': return makeAyirt(env, cc, pool, blur, rng, { ...o, type: fast ? 'hiz' : 'ayirt', variant: fast ? 'ayirt' : null });
    case 'ayirt-test': return makeAyirtTest(env, cc, pool, blur, rng, o);
    case 'ele': return makeEle(env, cc, pool, blur, rng, o);
    case 'bolgesel': return makeBolgesel(env, cc, pool, blur, rng, { ...o, type: fast ? 'hiz' : 'bolgesel' });
    case 'nereye': return makeNereye(env, cc, pool, blur, rng, o);
    case 'yeterli': return makeYeterli(env, cc, pool, blur, rng, { ...o, variant: rng() < 0.5 ? 'plaka' : undefined });
    default: return null;
  }
}

function fillSlots(env, slots, targets, pool, lesson, rng) {
  const used = new Set();
  const out = [];
  const ring = shuffle(targets, rng);
  slots.forEach((type, i) => {
    const start = i % ring.length;
    const order = [...ring.slice(start), ...ring.slice(0, start)];
    let made = null;
    for (const t of [type, ...FALLBACK_TYPES.filter((x) => x !== type)]) {
      for (const cc of order) {
        made = makeUnitCard(env, t, cc, pool, lesson, rng);
        if (made && !used.has(made.key)) break;
        made = null;
      }
      if (made) break;
    }
    if (!made) throw new Error(`${lesson.id}: ${type} kartı üretilemedi`);
    used.add(made.key);
    out.push(made);
  });
  return out;
}

const TEMELLER = {
  trafik: { ipucu: ['trafik-1', 'trafik-2'], cards: ['trafik-yon', 'trafik-ulke', 'yeterli', 'trafik-yon', 'nereye', 'trafik-ulke'] },
  yazi: { ipucu: ['yazi-1', 'yazi-2'], cards: ['yazi', 'yazi', 'yeterli', 'tani', 'yazi', 'nereye'] },
  renk: { ipucu: ['renk-1', 'renk-2'], cards: ['tani', 'ayirt', 'yeterli', 'tani', 'ayirt', 'tani'] },
  serit: { ipucu: ['serit-1', 'serit-2'], cards: ['tani', 'ayirt', 'nereye', 'tani', 'ayirt', 'tani'] },
  eleme: { ipucu: ['eleme-1', 'eleme-2'], cards: ['ele', 'ele', 'yeterli', 'ele', 'tani', 'ele'] },
};

function temellerCards(env, lesson, rng) {
  const spec = TEMELLER[lesson.key];
  const pool = env.core;
  const out = spec.ipucu.map((key) => ipucu(env, key));
  const used = new Set();
  const seen = new Set();
  // Önce bu derste henüz hedef olmamış ülkeler denenir; aynı ülke iki kartta hedef olmasın.
  const take = (fn, targets) => {
    const order = [...targets.filter((cc) => !seen.has(cc)), ...targets.filter((cc) => seen.has(cc))];
    for (const cc of order) {
      const made = fn(cc);
      if (made && !used.has(made.key)) {
        used.add(made.key);
        seen.add(cc);
        return made;
      }
    }
    return null;
  };
  const nonLatin = ['JP', 'KR', 'TH'];
  const latin = pool.filter((cc) => !nonLatin.includes(cc));
  const colourful = pool.filter((cc) => {
    const bg = env.hardValue(cc, 'arka_zemin');
    const fg = env.hardValue(cc, 'arka_yazi');
    return (bg && bg.value !== 'beyaz') || (fg && fg.value !== 'siyah');
  });
  const banded = pool.filter((cc) => env.hardValue(cc, 'serit') || env.hardValue(cc, 'ust_bant'));
  const mask = lesson.key === 'serit' ? ['kod', 'ulke_adi'] : [];
  // Şerit dersinde aranan: şerit ya da üst bant adayı eleyen ipuçlarından biri olsun.
  const regional = (ctx) => (other) => ctx.cues.some((cue) => REGIONAL.has(cue.trait) && cueOutcome(env, other, cue) === 'elenir');

  const sideTargets = (side) => shuffle(pool.filter((cc) => env.traffic.get(cc).side === side), rng);
  let sideFlip = rng() < 0.5;
  spec.cards.forEach((type) => {
    let made = null;
    if (type === 'trafik-yon') {
      sideFlip = !sideFlip;
      made = take((cc) => makeTrafikYon(env, cc, rng, sideFlip ? 'sol' : 'sag'), sideTargets(sideFlip ? 'sol' : 'sag'));
    } else if (type === 'trafik-ulke') {
      sideFlip = !sideFlip;
      made = take((cc) => makeTrafikUlke(env, cc, pool, rng, sideFlip ? 'sol' : 'sag'), sideTargets(sideFlip ? 'sol' : 'sag'));
    } else if (type === 'yazi') {
      const order = [...shuffle(nonLatin, rng), ...shuffle(latin, rng)];
      made = take((cc) => makeYazi(env, cc, rng), order);
    } else if (type === 'nereye' && lesson.key === 'trafik') {
      made = take((cc) => makeNereye(env, cc, pool, 'net', rng, { mask: ['kod', 'ulke_adi'], prefer: 'trafik_yonu' }), shuffle(pool, rng));
    } else if (type === 'nereye' && lesson.key === 'yazi') {
      made = take((cc) => makeNereye(env, cc, pool, 'net', rng, { mask: ['kod', 'ulke_adi'], prefer: 'yazi' }), shuffle(nonLatin, rng));
    } else if (type === 'nereye') {
      const order = [...shuffle(banded, rng), ...shuffle(pool, rng)];
      made = take((cc) => makeNereye(env, cc, pool, lesson.blur, rng, { mask, preferAny: ['serit', 'ust_bant'] }), order)
        || take((cc) => makeNereye(env, cc, pool, lesson.blur, rng, { mask }), order);
    } else if (type === 'yeterli' && lesson.key === 'trafik') {
      made = take((cc) => makeYeterli(env, cc, pool, 'net', rng, { cueId: 'trafik_yonu', answer: 'hayir' }), shuffle(pool, rng));
    } else if (type === 'yeterli' && lesson.key === 'yazi') {
      // Yazı dersinde havuz küçüktür: hedef, öğrenme komşuları ve Latin dışı harfli ülkeler.
      made = take((cc) => makeYeterli(env, cc, uniq([cc, ...env.compareSet(cc), ...nonLatin]), 'net', rng, {
        cueId: 'yazi', mask: ['kod', 'ulke_adi'], extend: false,
      }), shuffle(nonLatin, rng));
    } else if (type === 'yeterli' && lesson.key === 'renk') {
      const order = [...shuffle(colourful, rng), ...shuffle(pool, rng)];
      made = take((cc) => makeYeterli(env, cc, pool, 'tam', rng, { cueId: rng() < 0.5 ? 'arka_zemin' : 'arka_yazi' }), order);
    } else if (type === 'yeterli') {
      made = take((cc) => makeYeterli(env, cc, pool, lesson.blur, rng, { variant: 'plaka', mask }), shuffle(pool, rng));
    } else if (type === 'tani' && lesson.key === 'renk') {
      const order = [...shuffle(colourful, rng), ...shuffle(pool, rng)];
      made = take((cc) => makeTani(env, cc, pool, 'tam', rng), order);
    } else if (type === 'ayirt' && lesson.key === 'renk') {
      const order = [...shuffle(colourful, rng), ...shuffle(pool, rng)];
      made = take((cc) => makeAyirt(env, cc, pool, 'tam', rng), order);
    } else if (type === 'tani' && lesson.key === 'serit') {
      const order = [...shuffle(banded, rng), ...shuffle(pool, rng)];
      made = take((cc) => {
        const ctx = makeContext(env, cc, { blur: 'yari', mask });
        return makeTani(env, cc, pool, 'yari', rng, { mask, filter: regional(ctx) });
      }, order);
    } else if (type === 'ayirt' && lesson.key === 'serit') {
      const order = [...shuffle(banded, rng), ...shuffle(pool, rng)];
      made = take((cc) => {
        const ctx = makeContext(env, cc, { blur: 'yari', mask });
        return makeAyirt(env, cc, pool, 'yari', rng, { mask, filter: regional(ctx) });
      }, order);
    } else if (type === 'tani' && lesson.key === 'yazi') {
      // Yazı dersinde tanı kartı: kod gizli, adayları yazı eler.
      made = take((cc) => {
        const ctx = makeContext(env, cc, { blur: 'net', mask: ['kod', 'ulke_adi'], vehicle: true });
        const script = ctx.cues.find((c) => c.id === 'yazi');
        return makeTani(env, cc, pool, 'net', rng, { mask: ['kod', 'ulke_adi'], filter: (other) => cueOutcome(env, other, script) === 'elenir' });
      }, shuffle(nonLatin, rng));
    } else if (type === 'tani') {
      made = take((cc) => makeTani(env, cc, pool, lesson.blur, rng, { mask }), shuffle(pool, rng));
    } else if (type === 'ele') {
      made = take((cc) => makeEle(env, cc, pool, lesson.blur, rng), shuffle(pool, rng));
    }
    if (!made) {
      // Son çare: odak yok, dersin bulanıklığında tanı kartı.
      made = take((cc) => makeTani(env, cc, pool, lesson.blur, rng, { mask }), shuffle(pool, rng));
    }
    if (!made) throw new Error(`${lesson.id}: ${type} kartı üretilemedi`);
    out.push(made);
  });
  return out;
}

const SAHNE = {
  'levha-yazi': { ipucu: ['levha-yazi-1', 'levha-yazi-2'], cards: ['ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke'] },
  'levha-renk': { ipucu: ['levha-renk-1', 'levha-renk-2', 'levha-renk-3'], cards: ['ulke', 'ulke', 'bolge', 'ulke', 'ulke', 'bolge', 'ulke', 'ulke'] },
  'yazi-harf': { ipucu: ['yazi-harf-1', 'yazi-harf-2'], cards: ['ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke'] },
  'yazi-sokak': { ipucu: ['yazi-sokak-1', 'yazi-sokak-2'], cards: ['ulke', 'ulke', 'bolge', 'ulke', 'ulke', 'bolge', 'ulke', 'ulke'] },
  'yazi-sistem': { ipucu: ['yazi-sistem-1', 'yazi-sistem-2'], cards: ['ulke', 'ulke', 'ulke', 'bolge', 'ulke', 'bolge', 'bolge', 'ulke'] },
  'direk-govde': { ipucu: ['direk-govde-1', 'direk-govde-2'], cards: ['ulke', 'ulke', 'ulke', 'ulke', 'bolge', 'ulke', 'ulke', 'ulke'] },
  'direk-boya': { ipucu: ['direk-boya-1', 'direk-boya-2'], cards: ['ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'bolge', 'ulke', 'ulke'] },
  'direk-baslik': { ipucu: ['direk-baslik-1', 'direk-baslik-2'], cards: ['ulke', 'ulke', 'bolge', 'ulke', 'ulke', 'bolge', 'ulke', 'bolge'] },
  'yol-kenar': { ipucu: ['yol-kenar-1', 'yol-kenar-2'], cards: ['ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke', 'ulke'] },
  'yol-orta': { ipucu: ['yol-orta-1', 'yol-orta-2'], cards: ['ulke', 'ulke', 'ulke', 'bolge', 'ulke', 'ulke', 'ulke', 'ulke'] },
};

// Sahne dersi: öğretim kartları, sonra ülke ve bölge kartları. Aynı özellik iki kez hedef olmaz;
// ülke kartlarında daha önce hedef olmamış ülke yeğlenir.
function sahneCards(env, lesson, rng) {
  const spec = SAHNE[lesson.key];
  if (!spec) throw new Error(`Sahne dersi tarifi yok: ${lesson.id}`);
  const out = spec.ipucu.map((key) => ipucu(env, key));
  const pool = {
    ulke: shuffle(env.scene.featuresByLesson(lesson.key, 'ulke'), rng),
    bolge: shuffle(env.scene.featuresByLesson(lesson.key, 'bolge'), rng),
  };
  const usedKeys = new Set();
  const usedFeatures = new Set();
  const seenCc = new Set();
  const take = (kind) => {
    const passes = [
      (f) => !usedFeatures.has(f.id) && (kind === 'bolge' || f.supports.some((cc) => !seenCc.has(cc))),
      (f) => !usedFeatures.has(f.id),
      () => true,
    ];
    for (const pass of passes) {
      for (const f of pool[kind]) {
        if (!pass(f)) continue;
        const made = makeSahne(env, f, rng);
        if (!made || usedKeys.has(made.key)) continue;
        usedFeatures.add(f.id);
        usedKeys.add(made.key);
        seenCc.add(made.cc);
        return made;
      }
    }
    return null;
  };
  spec.cards.slice(0, lesson.count).forEach((kind) => {
    const made = take(kind) || take(kind === 'bolge' ? 'ulke' : 'bolge');
    if (!made) throw new Error(`${lesson.id}: sahne kartı üretilemedi (${kind})`);
    out.push(made);
  });
  return out;
}

// Varyant dersi: iki öğretim kartı (renk düzeni + ilk bakılacak yer), sonra dört tanıma kartı.
// Ders başına ülke başına en çok iki varyant; her ders farklı ülkelerden başlar.
function varyantCards(env, lesson, rng) {
  const groups = { 'varyant-ticari': ['ticari'], 'varyant-eski': ['eski'], 'varyant-ozel': ['ozel'] }[lesson.key] || ['ticari'];
  const pool = env.active;
  const all = shuffle(env.allVariants().filter((v) => v.scored && groups.includes(v.group) && env.variantVisible(v)), rng);
  const perCc = new Map();
  const picked = [];
  for (const v of all) {
    const n = perCc.get(v.cc) || 0;
    if (n >= 2) continue;
    perCc.set(v.cc, n + 1);
    picked.push(v);
    if (picked.length >= 3) break;
  }
  const out = [];
  const seen = new Set();
  // Bir dersin kartları farklı ülkelerden gelir; varyantlar sırayla kullanılır.
  for (const v of picked) {
    if (seen.has(v.cc)) continue;
    seen.add(v.cc);
    const teach = makeVaryantNereye(env, v, pool, rng, { blur: lesson.blur });
    if (teach) out.push(teach);
    // Varyant birimi ülke tacı vermez: kartın seviyesi yoktur.
    const quiz = makeVaryant(env, v, pool, rng, { blur: lesson.blur });
    if (quiz) out.push(quiz);
  }
  // Eksik kalan yerleri, henüz bu derste görünmeyen ülkelerin varyantlarıyla doldur.
  for (const v of all) {
    if (out.length >= lesson.count) break;
    if (seen.has(v.cc)) continue;
    // Varyant birimi ülke tacı vermez: kartın seviyesi yoktur.
    const quiz = makeVaryant(env, v, pool, rng, { blur: lesson.blur });
    if (!quiz) continue;
    seen.add(v.cc);
    out.push(quiz);
  }
  if (out.length < lesson.count) throw new Error(`${lesson.id}: varyant kartı üretilemedi (${out.length}/${lesson.count})`);
  return out.slice(0, lesson.count);
}

export function generateLesson(env, lessonId, seed = 1) {
  const lesson = env.lessonById.get(lessonId);
  if (!lesson) throw new Error(`Ders bulunamadı: ${lessonId}`);
  const unit = env.unitById.get(lesson.unitId);
  const rng = mulberry32(hashString(lessonId) ^ (seed >>> 0));
  let cards;
  if (unit.kind === 'sahne') {
    cards = sahneCards(env, lesson, rng);
  } else if (unit.kind === 'varyant') {
    cards = varyantCards(env, lesson, rng);
  } else if (unit.kind === 'temeller') {
    cards = temellerCards(env, lesson, rng);
  } else {
    const recipe = UNIT_RECIPES[lesson.key].slice(0, lesson.count);
    cards = fillSlots(env, recipe, unit.countries, env.unitPool(unit), lesson, rng);
  }
  const scored = cards.filter((c) => c.scored).length;
  return {
    lessonId,
    unitId: unit.id,
    title_tr: `${unit.title_tr} · ${lesson.title_tr}`,
    cards,
    scored,
    passNeed: Math.round(0.7 * scored),
  };
}

// ---------- tek ülke çalışma kartları (Street View odaklı, tuzaklı ve görsel) ----------

// 4 Street View bulanık plaka arasından hedef ülkenin plakasını bulma.
// Ülke kodu ve ülke adı gizlenir; yalnızca renk, şerit, bant, biçim ve ön-arka farkı belirleyicidir.
export function makeVisualPickPlate(env, cc, pool, rng, o = {}) {
  const attempts = [
    { blur: 'tam', mask: ['kod', 'ulke_adi'] },
    { blur: 'yari', mask: ['kod', 'ulke_adi'] },
  ];
  for (const { blur, mask } of attempts) {
    const ctx = makeContext(env, cc, { blur, mask, vehicle: false, set: 'active' });
    let ds = rankedDistractors(env, ctx, pool, rng);
    if (ds.length < 3) {
      const extra = rankedDistractors(env, ctx, env.active, rng, (x) => x !== cc && !ds.includes(x));
      ds = [...ds, ...extra];
    }
    if (ds.length < 3) continue;
    const picked = ds.slice(0, 3);
    const options = shuffle([cc, ...picked], rng).map((x) => ({
      id: x,
      cc: x,
      label_tr: env.nameOf(x),
      visual: 'plate',
      sides: env.sidesFor(x),
      blur,
      mask,
    }));
    return finalize(env, baseCard('gorsel-plaka', ctx, {
      plate: false,
      vehicle: false,
      question_tr: `Street View'da hangisi ${env.nameOf(cc)} plakasıdır?`,
      options,
      answer: cc,
      level: o.level ?? null,
      grid: 'faz1',
    }));
  }
  return null;
}

// Türkçe soru eki uyumu (mı / mi / mu / mü).
function miParticle(word) {
  const s = String(word || '').toLocaleLowerCase('tr');
  // Kısa kısaltmalar (ABD -> a-be-de -> mi, AB -> mi)
  if (/^[a-zçğıöşü]{2,3}$/i.test(word) && word === word.toUpperCase()) return 'mi';
  const matches = s.match(/[aeıioöuü]/g);
  const last = matches ? matches[matches.length - 1] : 'e';
  if (last === 'a' || last === 'ı') return 'mı';
  if (last === 'o' || last === 'u') return 'mu';
  if (last === 'ö' || last === 'ü') return 'mü';
  return 'mi';
}

// 4 sahne görseli (levha, direk, yol çizgisi ya da yazı) arasından hedef ülkeye ait olanı seçme.
export function makeVisualPickScene(env, cc, rng, usedFeatureIds = new Set(), usedBoxes = new Set()) {
  const ownAll = shuffle(
    env.scene.featuresOf(cc).filter((f) => f.kind === 'ulke' && f.usable && !usedFeatureIds.has(f.id)),
    rng,
  );
  // Farklı kutulardan (ör. önce direk, sonra levha) çeşitlilik sağlamak için kullanılmamış kutular öncelikli.
  const own = [...ownAll.filter((f) => !usedBoxes.has(f.box)), ...ownAll.filter((f) => usedBoxes.has(f.box))];
  for (const feature of own) {
    const blocked = new Set(env.scene.related(feature));
    const sameFamily = shuffle(
      (env.scene.byFamily.get(feature.familyId) || []).filter((f) => f.kind === 'ulke'
        && f.usable
        && f.id !== feature.id
        && !f.supports.includes(cc)
        && f.supports.every((x) => !blocked.has(x))),
      rng,
    );
    const sameBox = shuffle(
      env.scene.features.filter((f) => f.kind === 'ulke'
        && f.usable
        && f.box === feature.box
        && f.familyId !== feature.familyId
        && f.id !== feature.id
        && !f.supports.includes(cc)
        && f.supports.every((x) => !blocked.has(x))
        && !env.scene.related(f).includes(cc)),
      rng,
    );
    const distractors = [];
    const seenCc = new Set([cc]);
    const seenVal = new Set([feature.value_tr]);
    for (const s of [...sameFamily, ...sameBox]) {
      const sCc = s.supports[0];
      if (!sCc || seenCc.has(sCc) || seenVal.has(s.value_tr)) continue;
      seenCc.add(sCc);
      seenVal.add(s.value_tr);
      distractors.push(s);
      if (distractors.length >= 3) break;
    }
    if (distractors.length < 3) continue;
    const cue = sceneCue(feature);
    const options = shuffle([feature, ...distractors], rng).map((f) => {
      const fCc = f.supports.includes(cc) ? cc : f.supports[0];
      return {
        id: f.id,
        cc: fCc,
        label_tr: `${env.nameOf(fCc)} · ${f.value_tr}`,
        short_label_tr: env.nameOf(fCc),
        value_tr: f.value_tr,
        visual: 'scene',
        cue: sceneCue(f),
      };
    });
    const noun = BOX_NOUN[feature.box] || 'ipucu';
    return finalize(env, {
      type: 'gorsel-sahne',
      variant: 'gorsel-sahne',
      scored: true,
      cc,
      sides: [],
      blur: 'net',
      mask: [],
      plate: false,
      vehicle: false,
      cues: [],
      scenes: [cue],
      traits: [`${SCENE_TRAIT_PREFIX}${feature.familyId}`],
      question_tr: `Hangisi ${env.nameOf(cc)} için tipik ${noun} görünümüdür?`,
      options,
      answer: feature.id,
      sources: feature.sources,
      level: null,
      grid: 'faz2',
    });
  }
  return null;
}

// Tuzak karşılaştırma: "Bu görünüm [focusCc] mı, yoksa [otherCc] mi?"
// isTarget === true ise gösterilen focusCc, false ise gösterilen tuzak komşu otherCc'dir.
// Önce Street View tam bulanık plaka (+ trafik), ayrılmazsa sahne ipucu (levha/direk/yazı/yol),
// son çare yarı bulanık (kod maskeli) denenir.
export function makeTrapCompare(env, focusCc, otherCc, rng, { isTarget = true, usedScenes = new Set() } = {}) {
  const shownCc = isTarget ? focusCc : otherCc;
  const partnerCc = isTarget ? otherCc : focusCc;
  const pairKey = env.pairKey(focusCc, otherCc);
  const fName = env.nameOf(focusCc);
  const oName = env.nameOf(otherCc);
  const question = `Bu görünüm ${fName} ${miParticle(fName)}, yoksa ${oName} ${miParticle(oName)}?`;

  // 1) Street View tam bulanık plaka (+ trafik yönü) ile ayrılıyorsa:
  {
    const ctx = makeContext(env, shownCc, { blur: 'tam', mask: ['kod', 'ulke_adi'], vehicle: true, set: 'active' });
    if (eliminatedBy(env, partnerCc, ctx.cues)) {
      const options = shuffle([focusCc, otherCc], rng).map((x) => countryOption(env, x));
      return finalize(env, attachScene(env, baseCard('tuzak', ctx, {
        variant: 'tuzak-plaka',
        focusCc,
        other: partnerCc,
        pairKey,
        question_tr: question,
        options,
        answer: shownCc,
        level: null,
        grid: 'faz1',
      }), [partnerCc], rng));
    }
  }

  // 2) Bulanık plakalar aynıysa (ör. iki AB ülkesi): aynı ailedeki farklı sahne ipucuyla ayır!
  const feats = shuffle(
    env.scene.featuresOf(shownCc).filter((f) => f.kind === 'ulke' && f.usable && !usedScenes.has(f.id)),
    rng,
  );
  for (const feature of feats) {
    const wrongCands = env.scene.wrongCandidates(feature);
    if (!wrongCands.includes(partnerCc)) continue;
    const cue = sceneCue(feature);
    const options = shuffle([focusCc, otherCc], rng).map((x) => countryOption(env, x));
    return finalize(env, {
      type: 'tuzak',
      variant: 'sahne',
      scored: true,
      cc: shownCc,
      focusCc,
      other: partnerCc,
      pairKey,
      sides: [],
      blur: 'net',
      mask: [],
      plate: false,
      vehicle: false,
      cues: [],
      scenes: [cue],
      traits: [`${SCENE_TRAIT_PREFIX}${feature.familyId}`],
      question_tr: question,
      options,
      answer: shownCc,
      sources: feature.sources,
      level: null,
      grid: 'faz2',
    });
  }

  // 3) Son çare: yarı bulanık (kod ve ülke adı maskeli)
  {
    const ctx = makeContext(env, shownCc, { blur: 'yari', mask: ['kod', 'ulke_adi'], vehicle: true, set: 'active' });
    if (eliminatedBy(env, partnerCc, ctx.cues)) {
      const options = shuffle([focusCc, otherCc], rng).map((x) => countryOption(env, x));
      return finalize(env, attachScene(env, baseCard('tuzak', ctx, {
        variant: 'tuzak-plaka',
        focusCc,
        other: partnerCc,
        pairKey,
        question_tr: question,
        options,
        answer: shownCc,
        level: null,
        grid: 'faz1',
      }), [partnerCc], rng));
    }
  }
  return null;
}

// Hedef ülkenin trafik yönü sorusu (2 görsel yol şeması seçeneği).
export function makeCountryTraffic(env, cc, rng) {
  const t = env.traffic.get(cc);
  if (!t) return null;
  const options = shuffle(['sol', 'sag'], rng).map((side) => ({
    id: side,
    label_tr: SIDE_OPTION[side],
    visual: 'vehicle',
    side,
  }));
  return finalize(env, {
    type: 'ulke-trafik',
    variant: 'ulke-trafik',
    scored: true,
    cc,
    sides: [],
    blur: 'net',
    mask: [],
    plate: false,
    vehicle: false,
    cues: [trafficCue(env, cc)],
    scenes: [],
    traits: ['trafik_yonu'],
    question_tr: `${env.nameOf(cc)} içinde trafik hangi yönden akar?`,
    options,
    answer: t.side,
    sources: env.trafficSourcesFor(cc),
    level: null,
    grid: 'faz1',
  });
}

// Zayıf / Tek ülke çalışma dersi:
// Seçilen ülkeyi gerçekten öğretir ve sınar; "hangi ülke?" diye sorup hep aynı ülkeyi cevap yapmaz!
// 8 kart: görsel plaka seçimi (Street View bulanık), görsel sahne ipuçları, %50 tuzaklı komşu
// karşılaştırmaları (yarısı hedef, yarısı komşu!), trafik yönü, fark testi ve varsa ülke içi bölge tahmini.
export function generateWeakLesson(env, cc, seed = 1) {
  const rng = mulberry32(hashString(`zayif:${cc}`) ^ (seed >>> 0));
  const ring = env.compareSet(cc, 'active');
  const neighbours = ring.filter((x) => x !== cc);
  const allOthers = uniq([...neighbours, ...shuffle(env.active.filter((x) => x !== cc && !neighbours.includes(x)), rng)]);
  const pool = ring.length >= 4 ? ring : env.active;
  const usedKeys = new Set();
  const usedScenes = new Set();
  const usedBoxes = new Set();
  const usedPartners = new Set();
  const cards = [];

  const pushCard = (card) => {
    if (!card || usedKeys.has(card.key)) return false;
    usedKeys.add(card.key);
    for (const sc of card.scenes || []) {
      usedScenes.add(sc.featureId);
      usedBoxes.add(sc.box);
    }
    cards.push(card);
    return true;
  };

  // 1) Street View bulanık 4 plaka arasından hedef ülkeyi bul
  pushCard(makeVisualPickPlate(env, cc, pool, rng));

  // 2) Trafik yönü sorusu (2 görsel yol şeması)
  pushCard(makeCountryTraffic(env, cc, rng));

  // 3) Görsel sahne ipuçları (levha, direk, yol çizgisi, yazı — farklı kutulardan en çok 2 kart)
  pushCard(makeVisualPickScene(env, cc, rng, usedScenes, usedBoxes));
  pushCard(makeVisualPickScene(env, cc, rng, usedScenes, usedBoxes));

  // 4) Ülke içi bölge tahmini (eğer bu ülkenin bölgesel sahne kayıtları varsa)
  const regFeats = shuffle(
    env.scene.featuresOf(cc).filter((f) => f.kind === 'bolge' && f.usable && env.scene.regionCandidates(f).length >= 2),
    rng,
  );
  if (regFeats.length) {
    pushCard(makeSahne(env, regFeats[0], rng));
  }

  // 5) Tuzak karşılaştırmalar: en az 2 tanesi komşu (answer !== cc), en az 1 tanesi hedef (answer === cc)!
  const trapPlan = [false, true, false];
  for (const isTarget of trapPlan) {
    if (cards.length >= 8) break;
    for (const other of allOthers) {
      if (usedPartners.has(other)) continue;
      const made = makeTrapCompare(env, cc, other, rng, { isTarget, usedScenes });
      if (made && pushCard(made)) {
        usedPartners.add(other);
        break;
      }
    }
  }

  // 6) Farkı bul (ayirt-test, Street View bulanık öncelikli, kod maskeli)
  if (cards.length < 8) {
    pushCard(makeAyirtTest(env, cc, pool, 'tam', rng, { mask: ['kod', 'ulke_adi'], set: 'active', wide: env.active }));
  }

  // 7) İlk nereye bakarsın (Street View bulanık)
  if (cards.length < 8) {
    pushCard(makeNereye(env, cc, pool, 'tam', rng, { mask: ['kod', 'ulke_adi'], set: 'active' }));
  }

  // 8) Kalan boşlukları ek tuzak (tekrarsız komşu, hedef/komşu dönüşümlü) veya ek görsel sahne ile 8'e tamamla
  let flip = false;
  for (const other of allOthers) {
    if (cards.length >= 8) break;
    if (usedPartners.has(other)) continue;
    const made = makeTrapCompare(env, cc, other, rng, { isTarget: flip, usedScenes });
    if (made && pushCard(made)) {
      usedPartners.add(other);
      flip = !flip;
    }
  }
  const lesson = { id: `zayif:${cc}`, blur: 'tam', crownLevel: null, timeLimitSec: null, key: 'zayif', set: 'active' };
  const extras = ['ayirt-test', 'nereye', 'yeterli', 'bolgesel'];
  for (const t of extras) {
    if (cards.length >= 8) break;
    for (const who of uniq([cc, ...neighbours.slice(0, 4)])) {
      if (cards.length >= 8) break;
      const made = makeUnitCard(env, t, who, pool, lesson, rng);
      if (made) pushCard(made);
    }
  }
  if (cards.length < 8) throw new Error(`${cc} için çalışma kartları tamamlanamadı (${cards.length}/8)`);

  // Kart sırasını karıştır: tuzaklarda hangisinin hedef hangisinin komşu olduğu tahmin edilemesin.
  const ordered = shuffle(cards.slice(0, 8), rng);
  return {
    lessonId: `zayif:${cc}`,
    unitId: null,
    title_tr: `${env.nameOf(cc)} çalışması`,
    cards: ordered,
    scored: ordered.length,
    passNeed: Math.round(0.7 * ordered.length),
  };
}

// Tekrar dersi: zamanı gelen ülke, çift ve ipuçlarından üretilir.
export function generateReviewLesson(env, due, seed = 1) {
  const rng = mulberry32(hashString(`tekrar:${due.countries.join(',')}`) ^ (seed >>> 0));
  const slots = [];
  for (const cc of due.countries.slice(0, 5)) {
    slots.push(['tani', 'net', cc]);
    slots.push(['ayirt', 'yari', cc]);
  }
  for (const key of due.pairs.slice(0, 3)) {
    const [a, b] = key.split('-');
    if (env.activeSet.has(a) && env.activeSet.has(b)) slots.push(['ayirt', 'yari', rng() < 0.5 ? a : b]);
  }
  for (const trait of due.traits.slice(0, 3)) {
    if (trait.startsWith(SCENE_TRAIT_PREFIX)) {
      slots.push(['sahne', null, trait.slice(SCENE_TRAIT_PREFIX.length)]);
      continue;
    }
    const cc = pick(env.active.filter((x) => env.hardValue(x, trait)), rng);
    if (cc) slots.push(['yeterli', 'net', cc, trait]);
  }
  const lesson = { id: 'tekrar', blur: 'net', crownLevel: null, timeLimitSec: null, key: 'tekrar', set: 'active' };
  const used = new Set();
  const cards = [];
  for (const [type, blur, target, cueId] of slots.slice(0, 10)) {
    let made = null;
    if (type === 'sahne') {
      made = makeSahneFamily(env, target, rng);
      if (made && used.has(made.key)) made = null;
    } else {
      for (const t of [type, 'tani']) {
        const fn = t === 'yeterli'
          ? () => makeYeterli(env, target, env.active, blur, rng, { cueId, wide: env.active })
          : () => makeUnitCard(env, t, target, env.compareSet(target, 'active'), { ...lesson, blur }, rng);
        made = fn();
        if (made && !used.has(made.key)) break;
        made = null;
      }
    }
    if (!made) continue;
    used.add(made.key);
    cards.push(made);
  }
  if (cards.length < 3) return null;
  return {
    lessonId: 'tekrar',
    unitId: null,
    title_tr: 'Tekrar dersi',
    cards,
    scored: cards.length,
    passNeed: Math.round(0.7 * cards.length),
  };
}

// ---------- doğrulama ----------

// Kartın kamusal alanlarından doğru yanıtı yeniden hesaplar. Testler ve üretim denetimi kullanır.
export function solveCard(env, card) {
  const kind = kindOf(card);
  const sub = subOf(card);
  if (kind === 'ipucu') return { ok: true, correct: [] };
  if (kind === 'nereye') {
    const ranked = rankCues(env, card.cues, card.candidates);
    const best = ranked.filter((r) => r.power === ranked[0].power).map((r) => r.cue.id);
    return { ok: best.length === 1 && ranked[0].power > 0, correct: best };
  }
  if (kind === 'ayirt-test') {
    const correct = card.options.filter((o) => cueOutcome(env, card.other, card.cues.find((c) => c.id === o.id)) === 'elenir').map((o) => o.id);
    return { ok: correct.length === 1, correct };
  }
  if (kind === 'yeterli') {
    const survivors = card.candidates.filter((x) => compatibleWith(env, x, card.cues));
    const correct = survivors.length === 1 ? ['evet'] : ['hayir'];
    return { ok: survivors.length >= 1 && survivors.includes(card.cc), correct };
  }
  if (kind === 'ele') {
    const wrong = card.options.filter((o) => {
      const should = eliminatedBy(env, o.cc, card.cues) ? 'elenir' : 'kalir';
      return card.marks[o.cc] !== should;
    });
    const left = card.options.filter((o) => !eliminatedBy(env, o.cc, card.cues)).map((o) => o.cc);
    return { ok: wrong.length === 0 && left.length === 1 && left[0] === card.answer, correct: left };
  }
  if (kind === 'ulke-trafik') {
    const correct = [env.traffic.get(card.cc).side];
    return { ok: correct[0] === card.answer, correct };
  }
  if (kind === 'gorsel-sahne') {
    const correct = card.options.filter((o) => o.cue && o.cue.supports.includes(card.cc)).map((o) => o.id);
    return { ok: correct.length === 1 && correct[0] === card.answer, correct };
  }
  if (card.variant === 'trafik-yon') {
    const correct = [env.traffic.get(card.cc).side];
    return { ok: correct[0] === card.answer, correct };
  }
  if (card.variant === 'yazi') {
    const correct = [visualScript(env.plateModel(card.cc, 'arka'))];
    return { ok: correct[0] === card.answer, correct };
  }
  if (card.variant === 'sahne') {
    // Yalnızca bu değerin kayıtlı olduğu ülke doğrudur.
    const correct = card.options.filter((o) => card.scenes[0].supports.includes(o.cc)).map((o) => o.cc);
    return { ok: correct.length === 1 && correct[0] === card.answer, correct };
  }
  if (card.variant === 'sahne-bolge') {
    const correct = card.options.filter((o) => o.id === card.scenes[0].regionGroup).map((o) => o.id);
    return { ok: correct.length === 1 && correct[0] === card.answer, correct };
  }
  if (kind === 'bolgesel' && sub === 'bolge') {
    const correct = card.options
      .filter((o) => env.unitById.get(o.id).countries.some((x) => !eliminatedBy(env, x, card.cues)))
      .map((o) => o.id);
    return { ok: correct.length === 1, correct };
  }
  // Ülke seçenekleri: yalnızca hedef elenmeden kalır.
  const correct = card.options.filter((o) => !eliminatedBy(env, o.cc, card.cues)).map((o) => o.cc);
  const targetLeft = !eliminatedBy(env, card.cc, card.cues);
  return { ok: correct.length === 1 && targetLeft, correct };
}

export function checkCard(env, card) {
  const problems = [];
  if (!card.scored) return problems;
  const solved = solveCard(env, card);
  if (!solved.ok) problems.push(`tek doğru yanıt yok (çözülen: ${solved.correct.join(',')}; kart: ${card.answer})`);
  if (!card.options.some((o) => o.id === card.answer)) problems.push('yanıt seçenekler arasında değil');
  if (card.type === 'ele' && card.marks[card.answer] !== 'kalir') problems.push('ele kartında hedef kalır işaretli değil');
  if (card.variant === 'sahne') {
    // Yanlış seçeneklerin aynı ailede kayıtlı başka bir değeri olmalı; "kaydı yok" eleme gerekçesi olamaz.
    const feature = env.scene.featureById.get(card.scenes[0].featureId);
    const wrong = env.scene.wrongCandidates(feature);
    for (const o of card.options) {
      if (o.cc !== card.answer && !wrong.includes(o.cc)) problems.push(`sahne seçeneği ${o.cc} bu ailede farklı bir değerle kayıtlı değil`);
    }
  }
  if (card.variant === 'sahne-bolge') {
    const feature = env.scene.featureById.get(card.scenes[0].featureId);
    const groups = env.scene.regionCandidates(feature).map((x) => x.group);
    for (const o of card.options) {
      if (o.id !== card.answer && !groups.includes(o.id)) problems.push(`bölge seçeneği ${o.id} bu ülkede kayıtlı değil`);
    }
  }
  if (!card.sources || !card.sources.length) problems.push('kaynak bağlantısı yok');
  else if (card.sources.some((s) => !s || !s.url)) problems.push('kaynak bağlantısı eksik');
  if (card.variant === 'varyant') {
    // Varyant kaydı profilde olmalı, nadir olmamalı ve çizimde gerçekten fark yaratmalı.
    const v = card.plateVariant;
    const known = v && env.variantsFor(card.cc).find((x) => x.id === v.id);
    if (!known) problems.push('varyant kaydı profilde yok');
    else {
      if (known.status === 'rare') problems.push('nadir varyant puanlanan kartta kullanılamaz');
      if (!env.variantVisible(known)) problems.push('varyant çizimde fark yaratmıyor');
    }
    const softTraits = new Set(['arka_zemin', 'arka_yazi', 'on_zemin', 'on_yazi', 'on_arka_farkli']);
    const soft = card.cues.filter((c) => c.soft);
    if (!soft.length) problems.push('varyant kartında yumuşak renk ipucu yok');
    for (const c of soft) if (!softTraits.has(c.trait)) problems.push(`yumuşak olmaması gereken ipucu ${c.trait}`);
    for (const c of card.cues) if (!c.soft && softTraits.has(c.trait)) problems.push(`varyant kartında renk ipucu sert kalmış: ${c.trait}`);
    if (!card.mask.includes('kod')) problems.push('varyant kartında ülke kodu gizli olmalı');
  }
  if (!card.question_tr) problems.push('soru metni yok');
  return problems;
}
