// Ders ve kart üretimi (DOM'dan bağımsız).
//
// Her puanlanan kartın tek doğru yanıtı vardır: üretici, hedef ülkenin o bulanıklık
// düzeyinde görünen ipuçlarıyla seçenekler arasında yalnızca hedefin uyumlu kaldığını
// doğrular (checkCard aynı kuralı kartın kamusal alanlarından yeniden hesaplar).
// Seçenekler, hedefle en çok ipucuyu paylaşan ama en az bir ipucuda ayrılan ülkelerdir.

import { mulberry32, hashString, shuffle, sample, pick, uniq } from './core.js';
import {
  blurFallbacks, targetCues, trafficCue, cueOutcome, eliminatedBy, compatibleWith,
  rankCues, pruneCues, explainTable, cueLines, lookText, visualScript,
} from './cues.js';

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

export function makeContext(env, cc, { blur, mask = [], vehicle = true }) {
  const sides = env.sidesFor(cc);
  const cues = targetCues(env, cc, { sides, blur, mask });
  const traffic = vehicle ? trafficCue(env, cc) : null;
  if (traffic) cues.push(traffic);
  return { cc, sides, blur, mask, cues, vehicle };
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

function buildExplain(env, c) {
  const kind = kindOf(c);
  const sub = subOf(c);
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
    const same = env.core.filter((x) => env.traffic.get(x).side === c.answer);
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
  c.key = `${c.type}:${c.variant || ''}:${c.cc}:${c.options.map((o) => o.id).sort().join(',')}`;
  return c;
}

// ---------- kart türleri ----------

export function makeTani(env, cc, pool, blur, rng, o = {}) {
  for (const b of blurFallbacks(blur)) {
    const ctx = makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: o.vehicle !== false });
    const ds = rankedDistractors(env, ctx, pool, rng, o.filter).slice(0, 3);
    if (ds.length < 3) continue;
    const options = shuffle([cc, ...ds], rng).map((x) => countryOption(env, x));
    return finalize(env, baseCard(o.type || 'tani', ctx, {
      variant: o.variant || null,
      question_tr: o.question || 'Bu plaka hangi ülkeye ait?',
      options,
      answer: cc,
      level: o.level ?? null,
      grid: o.grid || 'faz1',
      timeLimitSec: o.timeLimitSec ?? null,
    }));
  }
  return null;
}

// Eş seçimi: önce plaka ipucusuyla ayrılanlar, sonra belgelenmiş karışabilir çiftler, sonra öğrenme komşuları.
function partnerOrder(env, ctx, cands) {
  const nb = new Set(env.neighboursOf(ctx.cc));
  const pr = new Set(env.pairsFor(ctx.cc).map((p) => env.otherOf(p, ctx.cc)));
  const plateSep = (x) => ctx.cues.some((cue) => cue.kind === 'plaka' && cueOutcome(env, x, cue) === 'elenir');
  const score = (x) => (plateSep(x) ? 4 : 0) + (pr.has(x) ? 2 : 0) + (nb.has(x) ? 1 : 0);
  return [...cands].sort((a, b) => score(b) - score(a));
}

export function makeAyirt(env, cc, pool, blur, rng, o = {}) {
  const masks = o.mask ? [o.mask, []] : [[]];
  for (const b of blurFallbacks(blur)) {
    for (const mask of masks) {
      const ctx = makeContext(env, cc, { blur: b, mask, vehicle: o.vehicle !== false });
      const cands = partnerOrder(env, ctx, rankedDistractors(env, ctx, pool, rng, o.filter));
      if (!cands.length) continue;
      const other = cands[0];
      const options = shuffle([cc, other], rng).map((x) => countryOption(env, x));
      return finalize(env, baseCard(o.type || 'ayirt', ctx, {
        variant: o.variant || null,
        other,
        pairKey: env.pairKey(cc, other),
        question_tr: o.question || 'Bu plaka hangi ülkeye ait?',
        options,
        answer: cc,
        level: o.level ?? null,
        grid: o.grid || 'faz1',
        timeLimitSec: o.timeLimitSec ?? null,
      }));
    }
  }
  return null;
}

export function makeAyirtTest(env, cc, pool, blur, rng, o = {}) {
  const masks = o.mask ? [o.mask, []] : [[]];
  for (const b of blurFallbacks(blur)) {
    for (const mask of masks) {
    const ctx = makeContext(env, cc, { blur: b, mask, vehicle: o.vehicle !== false });
    const cands = partnerOrder(env, ctx, rankedDistractors(env, ctx, pool, rng, o.filter));
    for (const other of cands.slice(0, 4)) {
      const sep = ctx.cues.filter((c) => cueOutcome(env, other, c) === 'elenir');
      const non = ctx.cues.filter((c) => cueOutcome(env, other, c) !== 'elenir');
      if (!sep.length || non.length < 3) continue;
      // En ayırt edici ipucu: çekirdek ülkelerin en azında uyumlu olan.
      const reach = (cue) => env.core.filter((x) => compatibleWith(env, x, [cue])).length;
      sep.sort((a, b) => reach(a) - reach(b));
      const right = sep[0];
      const options = shuffle([right, ...sample(non, 3, rng)], rng).map(cueOption);
      return finalize(env, baseCard('ayirt-test', ctx, {
        other,
        pairKey: env.pairKey(cc, other),
        question_tr: `Bu plakayı ${env.nameOf(other)}'dan ayıran ipucu hangisi?`,
        options,
        answer: right.id,
        level: o.level ?? null,
        grid: o.grid || 'faz1',
      }));
    }
    }
  }
  return null;
}

export function makeEle(env, cc, pool, blur, rng, o = {}) {
  for (const b of blurFallbacks(blur)) {
    const ctx = makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: o.vehicle !== false });
    // Seçeneklerin hepsi elenir; kalan tek ülke hedeftir. "Doğrulanmalı" hücreleri yalnızca gerekçe tablosunda görünür.
    let cands = rankedDistractors(env, ctx, pool, rng);
    if (cands.length < 5) {
      const extra = rankedDistractors(env, ctx, env.core, rng, (x) => !pool.includes(x) && !cands.includes(x));
      cands = [...cands, ...extra];
    }
    if (cands.length < 5) continue;
    const size = Math.min(cands.length, 6 + Math.floor(rng() * 3));
    const options = shuffle([cc, ...cands.slice(0, size - 1)], rng);
    const marks = {};
    for (const x of options) marks[x] = x === cc ? 'kalir' : 'elenir';
    return finalize(env, baseCard('ele', ctx, {
      question_tr: 'Görünen ipuçlarına göre her ülkeyi işaretle: kalır ya da elenir.',
      options: options.map((x) => countryOption(env, x)),
      answer: cc,
      marks,
      level: o.level ?? null,
      grid: o.grid || 'faz1',
    }));
  }
  return null;
}

function regionSurvivors(env, ctx, unit) {
  return unit.countries.filter((x) => !eliminatedBy(env, x, ctx.cues));
}

export function makeBolgesel(env, cc, pool, blur, rng, o = {}) {
  for (const b of blurFallbacks(blur)) {
    const ctx = makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: o.vehicle !== false });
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
      return finalize(env, baseCard(o.type || 'bolgesel', ctx, {
        variant: o.type === 'hiz' ? 'bolgesel:ulke' : 'ulke',
        question_tr: 'Bu plakadaki bölgesel ipucu (şerit ya da üst bant) hangi ülkeye ait?',
        options,
        answer: cc,
        level: o.level ?? null,
        grid: o.grid || 'faz1',
        timeLimitSec: o.timeLimitSec ?? null,
      }));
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
    const options = shuffle([
      { id: [...own][0], label_tr: env.unitById.get([...own][0]).title_tr },
      ...others.slice(0, 3).map((r) => ({ id: r.u.id, label_tr: r.u.title_tr })),
    ], rng);
    return finalize(env, baseCard(o.type || 'bolgesel', ctx, {
      variant: o.type === 'hiz' ? 'bolgesel:bolge' : 'bolge',
      question_tr: 'Bu plaka hangi bölge kümesine ait?',
      options,
      answer: [...own][0],
      level: o.level ?? null,
      grid: o.grid || 'faz1',
      timeLimitSec: o.timeLimitSec ?? null,
    }));
  }
  return null;
}

export function makeNereye(env, cc, pool, blur, rng, o = {}) {
  const masks = o.mask ? [o.mask, []] : [[]];
  for (const b of blurFallbacks(blur)) {
    for (const mask of masks) {
      const ctx = makeContext(env, cc, { blur: b, mask, vehicle: o.vehicle !== false });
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
        const wrong = uniq([ranked[1] ? ranked[1].cue : null, ...sample(rest, 4, rng)].filter(Boolean)).slice(0, 3);
        if (wrong.length < 3) continue;
        const options = shuffle([ranked[0].cue, ...wrong], rng).map(cueOption);
        return finalize(env, baseCard('nereye', ctx, {
          question_tr: 'Adaylar arasında ilk nereye bakarsın?',
          candidates: shuffle(cand, rng),
          options,
          answer: ranked[0].cue.id,
          level: o.level ?? null,
          grid: o.grid || 'tam',
        }));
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
      : makeContext(env, cc, { blur: b, mask: o.mask || [], vehicle: false });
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
      const wide = o.extend === false ? pool : uniq([...pool, ...env.core]);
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
      return finalize(env, baseCard('yeterli', ctx, {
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
      }));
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
  };
  const c = cards[key];
  if (!c) throw new Error(`Öğretim kartı bulunamadı: ${key}`);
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
    examples: c.examples,
    vehicles: c.vehicles || [],
    sources: c.sources,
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
  const o = {
    level: lesson.crownLevel,
    timeLimitSec: lesson.timeLimitSec,
    grid: lesson.key === 'nereye' ? 'tam' : 'faz1',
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

export function generateLesson(env, lessonId, seed = 1) {
  const lesson = env.lessonById.get(lessonId);
  if (!lesson) throw new Error(`Ders bulunamadı: ${lessonId}`);
  const unit = env.unitById.get(lesson.unitId);
  const rng = mulberry32(hashString(lessonId) ^ (seed >>> 0));
  let cards;
  if (unit.kind === 'temeller') {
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

// Zayıf ülke dersi: hedef ülke ve öğrenme komşuları; 8 kart, net → yarı → tam.
export function generateWeakLesson(env, cc, seed = 1) {
  const rng = mulberry32(hashString(`zayif:${cc}`) ^ (seed >>> 0));
  const ring = env.compareSet(cc);
  const neighbours = ring.filter((x) => x !== cc);
  const pool = ring.length >= 4 ? ring : env.core;
  const slots = [
    ['tani', 'net', cc], ['ayirt', 'net', cc], ['nereye', 'net', cc], ['tani', 'yari', neighbours[0] || cc],
    ['ayirt-test', 'yari', cc], ['ele', 'tam', cc], ['bolgesel', 'tam', neighbours[1] || cc], ['tani', 'tam', cc],
  ];
  const lesson = { id: `zayif:${cc}`, blur: 'net', crownLevel: null, timeLimitSec: null, key: 'zayif' };
  const used = new Set();
  const cards = [];
  for (const [type, blur, target] of slots) {
    let made = null;
    for (const t of [type, ...FALLBACK_TYPES.filter((x) => x !== type)]) {
      for (const who of uniq([target, cc, ...shuffle(neighbours, rng)])) {
        made = makeUnitCard(env, t, who, pool, { ...lesson, blur }, rng);
        if (made && !used.has(made.key)) break;
        made = null;
      }
      if (made) break;
    }
    if (!made) throw new Error(`${cc} için zayıf ülke kartı üretilemedi`);
    used.add(made.key);
    cards.push(made);
  }
  return {
    lessonId: `zayif:${cc}`,
    unitId: null,
    title_tr: `${env.nameOf(cc)} çalışması`,
    cards,
    scored: cards.length,
    passNeed: Math.round(0.7 * cards.length),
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
    if (env.coreSet.has(a) && env.coreSet.has(b)) slots.push(['ayirt', 'yari', rng() < 0.5 ? a : b]);
  }
  for (const trait of due.traits.slice(0, 3)) {
    const cc = pick(env.core.filter((x) => env.hardValue(x, trait)), rng);
    if (cc) slots.push(['yeterli', 'net', cc, trait]);
  }
  const lesson = { id: 'tekrar', blur: 'net', crownLevel: null, timeLimitSec: null, key: 'tekrar' };
  const used = new Set();
  const cards = [];
  for (const [type, blur, target, cueId] of slots.slice(0, 10)) {
    let made = null;
    for (const t of [type, 'tani']) {
      const fn = t === 'yeterli'
        ? () => makeYeterli(env, target, env.core, blur, rng, { cueId })
        : () => makeUnitCard(env, t, target, env.compareSet(target), { ...lesson, blur }, rng);
      made = fn();
      if (made && !used.has(made.key)) break;
      made = null;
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
  if (card.variant === 'trafik-yon') {
    const correct = [env.traffic.get(card.cc).side];
    return { ok: correct[0] === card.answer, correct };
  }
  if (card.variant === 'yazi') {
    const correct = [visualScript(env.plateModel(card.cc, 'arka'))];
    return { ok: correct[0] === card.answer, correct };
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
  if (!card.sources || !card.sources.length) problems.push('kaynak bağlantısı yok');
  else if (card.sources.some((s) => !s || !s.url)) problems.push('kaynak bağlantısı eksik');
  if (!card.question_tr) problems.push('soru metni yok');
  return problems;
}
