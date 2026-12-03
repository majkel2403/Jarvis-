/* =========================================================
   JARVIS TRADING AI — silnik deterministyczny (PDF V3: DATA-01, ICT-01, AI-01)
   Czyste funkcje, bez DOM i bez sieci. Ten sam wejściowy zestaw świec → ten sam wynik.
   Zasada no-lookahead: każda funkcja widzi wyłącznie ZAMKNIĘTE świece z closeTime <= asOf.
   Świeca: { t: openTime ms UTC, o, h, l, c, v: liczba|null, closed: bool, source, receivedAt }.
   Definicje ICT nie są uniwersalne — parametry i wersja idą z każdym wynikiem (ruleVersion, params).
   ========================================================= */
'use strict';
(() => {
const T = J.trade = J.trade || {};
const RULES_VERSION = 'ict-core-1';
const TF_MS = { M1: 60e3, M5: 300e3, M15: 900e3, M30: 1800e3, H1: 3600e3, H4: 14400e3, D1: 86400e3 };

T.RULES_VERSION = RULES_VERSION; T.TF_MS = TF_MS;
T.candleId = (symbol, tf, t) => symbol + '|' + tf + '|' + t;

/* ---------- walidacja integralności (DATA-01) ---------- */
/* Zwraca { candles: czyste i posortowane, issues: [{code, t, detail}] }. Luk NIE interpoluje — tylko je zgłasza. */
T.validateCandles = (raw, tf) => {
  const ms = TF_MS[tf], issues = [], seen = new Set(), out = [];
  if (!ms) return { candles: [], issues: [{ code: 'BAD_TIMEFRAME', t: null, detail: String(tf) }] };
  const sorted = [...(raw || [])].sort((a, b) => a.t - b.t);
  if (sorted.some((c, i) => raw[i] !== c)) issues.push({ code: 'UNSORTED', t: null, detail: 'dane nie były posortowane rosnąco po czasie' });
  for (const c of sorted) {
    const finite = ['t', 'o', 'h', 'l', 'c'].every(k => Number.isFinite(c[k]));
    if (!finite) { issues.push({ code: 'NOT_FINITE', t: c.t ?? null, detail: 'brak liczby w OHLC' }); continue; }
    if (seen.has(c.t)) { issues.push({ code: 'DUPLICATE', t: c.t, detail: 'duplikat openTime — zostaje pierwsza' }); continue; }
    if (!(c.l <= c.o && c.l <= c.c && c.h >= c.o && c.h >= c.c && c.l <= c.h)) { issues.push({ code: 'OHLC_INVALID', t: c.t, detail: 'low ≤ open/close ≤ high naruszone' }); continue; }
    seen.add(c.t); out.push(c);
  }
  for (let i = 1; i < out.length; i++) {
    const gap = out[i].t - out[i - 1].t;
    if (gap > ms) issues.push({ code: 'GAP', t: out[i - 1].t + ms, detail: 'brak ' + (Math.round(gap / ms) - 1) + ' świec (weekend/sesja/luka w danych)' });
    else if (gap < ms) issues.push({ code: 'MISALIGNED', t: out[i].t, detail: 'openTime nie leży na siatce ' + tf });
  }
  return { candles: out, issues };
};

/* Tylko zamknięte świece, które zakończyły się nie później niż asOf (brak lookahead). */
T.visible = (candles, tf, asOf) => {
  const ms = TF_MS[tf];
  return candles.filter(c => c.closed !== false && c.t + ms <= asOf);
};

/* ---------- swing (pivot z k świecami po obu stronach, potwierdzony dopiero po k świecach) ---------- */
T.detectSwings = (cs, tf, k = 2) => {
  const ms = TF_MS[tf], out = [];
  for (let i = k; i < cs.length - k; i++) {
    let hi = true, lo = true;
    for (let j = 1; j <= k; j++) {
      if (!(cs[i].h > cs[i - j].h && cs[i].h > cs[i + j].h)) hi = false;
      if (!(cs[i].l < cs[i - j].l && cs[i].l < cs[i + j].l)) lo = false;
    }
    const confirmedAt = cs[i + k].t + ms;   // moment zamknięcia k-tej świecy po pivocie
    if (hi) out.push({ kind: 'swingHigh', index: i, price: cs[i].h, t: cs[i].t, confirmedAt, confirmIndex: i + k });
    if (lo) out.push({ kind: 'swingLow', index: i, price: cs[i].l, t: cs[i].t, confirmedAt, confirmIndex: i + k });
  }
  return out.sort((a, b) => a.confirmIndex - b.confirmIndex || a.index - b.index);
};

/* ---------- FVG: trójka zamkniętych świec A,B,C ---------- */
/* bullish: low(C) > high(A) → strefa [high A, low C]; bearish: high(C) < low(A) → [high C, low A]. Równość granic ≠ luka. */
T.detectFVG = (cs, symbol, tf, opts = {}) => {
  const ms = TF_MS[tf], minSize = opts.minSize || 0, out = [];
  for (let i = 2; i < cs.length; i++) {
    const A = cs[i - 2], B = cs[i - 1], C = cs[i];
    let dir = null, lo, hi;
    if (C.l > A.h) { dir = 'bull'; lo = A.h; hi = C.l; }
    else if (C.h < A.l) { dir = 'bear'; lo = C.h; hi = A.l; }
    if (!dir || hi - lo < minSize || hi - lo <= 0) continue;
    let status = 'fresh', touchedAt = null;
    for (let j = i + 1; j < cs.length; j++) {
      const X = cs[j];
      const inv = dir === 'bull' ? X.c < lo : X.c > hi;                    // zamknięcie poza daleką krawędzią
      const full = dir === 'bull' ? X.l <= lo : X.h >= hi;                 // pełne wypełnienie knotem
      const touch = dir === 'bull' ? X.l <= hi : X.h >= lo;                // wejście ceny w strefę
      if (inv) { status = 'invalidated'; touchedAt = touchedAt ?? X.t + ms; break; }
      if (full) { status = 'mitigated'; touchedAt = touchedAt ?? X.t + ms; break; }
      if (touch) { status = 'touched'; touchedAt = touchedAt ?? X.t + ms; }
    }
    out.push({ ruleId: 'FVG', dir, range: [lo, hi], index: i, candleIds: [A, B, C].map(c => T.candleId(symbol, tf, c.t)), confirmedAt: C.t + ms, status, firstTouchAt: touchedAt, params: { minSize } });
  }
  return out;
};

/* ---------- BOS i sweep względem POTWIERDZONYCH swingów ---------- */
T.detectStructure = (cs, swings, symbol, tf) => {
  const ms = TF_MS[tf], bos = [], sweeps = [], broken = new Set();
  for (let j = 0; j < cs.length; j++) {
    const X = cs[j];
    const known = swings.filter(s => s.confirmIndex < j);                       // swing musi być potwierdzony PRZED świecą j
    const lastHigh = [...known].reverse().find(s => s.kind === 'swingHigh');
    const lastLow = [...known].reverse().find(s => s.kind === 'swingLow');
    const brk = (s, dir) => { broken.add(s.index + s.kind); bos.push({ ruleId: 'BOS', dir, level: s.price, index: j, swingIndex: s.index, candleIds: [T.candleId(symbol, tf, s.t), T.candleId(symbol, tf, X.t)], confirmedAt: X.t + ms }); };
    if (lastHigh && !broken.has(lastHigh.index + lastHigh.kind) && X.c > lastHigh.price) brk(lastHigh, 'bull');
    else if (lastLow && !broken.has(lastLow.index + lastLow.kind) && X.c < lastLow.price) brk(lastLow, 'bear');
    else {
      if (lastHigh && !broken.has(lastHigh.index + lastHigh.kind) && X.h > lastHigh.price && X.c <= lastHigh.price) sweeps.push({ ruleId: 'SWEEP', dir: 'bear', level: lastHigh.price, index: j, candleIds: [T.candleId(symbol, tf, lastHigh.t), T.candleId(symbol, tf, X.t)], confirmedAt: X.t + ms });
      if (lastLow && !broken.has(lastLow.index + lastLow.kind) && X.l < lastLow.price && X.c >= lastLow.price) sweeps.push({ ruleId: 'SWEEP', dir: 'bull', level: lastLow.price, index: j, candleIds: [T.candleId(symbol, tf, lastLow.t), T.candleId(symbol, tf, X.t)], confirmedAt: X.t + ms });
    }
  }
  return { bos, sweeps };
};

/* ---------- sesja w strefie czasowej (bez stałego przesunięcia UTC, DST obsłużone przez Intl) ---------- */
T.inSession = (tMs, win = { tz: 'Europe/Warsaw', from: '08:00', to: '10:00' }) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: win.tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(tMs));
  const hh = +parts.find(p => p.type === 'hour').value % 24, mm = +parts.find(p => p.type === 'minute').value;
  const m = hh * 60 + mm, [fh, fm] = win.from.split(':').map(Number), [th, tm] = win.to.split(':').map(Number);
  return m >= fh * 60 + fm && m < th * 60 + tm;
};

/* ---------- walidacja dowodów (AI-01): odrzuca nieistniejące candleIds i dowody „z przyszłości” ---------- */
T.validateEvidence = (evidence, candles, symbol, tf, asOf) => {
  const ids = new Set(candles.map(c => T.candleId(symbol, tf, c.t))), valid = [], rejected = [];
  for (const e of evidence || []) {
    if (!e || !Array.isArray(e.candleIds) || !e.candleIds.length) { rejected.push({ evidence: e, reason: 'brak candleIds' }); continue; }
    const missing = e.candleIds.filter(id => !ids.has(id));
    if (missing.length) { rejected.push({ evidence: e, reason: 'nieistniejące candleIds: ' + missing.join(', ') }); continue; }
    if (e.confirmedAt > asOf) { rejected.push({ evidence: e, reason: 'dowód potwierdzony po asOf (lookahead)' }); continue; }
    if (!Array.isArray(e.priceRange) || e.priceRange.length !== 2 || !e.priceRange.every(Number.isFinite)) { rejected.push({ evidence: e, reason: 'brak priceRange' }); continue; }
    valid.push(e);
  }
  return { valid, rejected };
};

/* ---------- analiza: kontrakt AI-01 bez LLM (model: deterministic-rules) ---------- */
/* Zwraca { summary, evidence[], scenarios[], checklist, missingData[], model, createdAt, status, asOf, snapshotHash, strategyVersion, params }.
   Nie jest prognozą ani prawdopodobieństwem zysku — to opis spełnionych/niespełnionych warunków reguł. */
T.analyze = ({ candles, symbol, tf, asOf, strategyVersion = 'playbook-ict-core@1', params = {} }) => {
  const p = { swingK: 2, fvgMinSize: 0, session: { tz: 'Europe/Warsaw', from: '08:00', to: '10:00' }, minCandles: 50, ...params };
  const cs = T.visible(candles, tf, asOf), missingData = [], evidence = [];
  const base = { model: 'deterministic-rules-1', createdAt: new Date(asOf).toISOString(), asOf, symbol, timeframe: tf, strategyVersion, rulesVersion: RULES_VERSION, params: p, snapshotHash: T.hash(cs) };
  if (cs.length < p.minCandles) {
    missingData.push('Za mało zamkniętych świec: ' + cs.length + ' (potrzeba ≥ ' + p.minCandles + ').');
    return { ...base, status: 'insufficient_data', summary: 'Brak wystarczających danych — nie zgaduję.', evidence: [], scenarios: [], checklist: T.checklist({ cs, fvgs: [], bos: [], sweeps: [], swings: [], p, asOf, missing: true }), missingData };
  }
  const swings = T.detectSwings(cs, tf, p.swingK), fvgs = T.detectFVG(cs, symbol, tf, { minSize: p.fvgMinSize }), { bos, sweeps } = T.detectStructure(cs, swings, symbol, tf);
  const ev = (o, expl) => ({ id: 'ev-' + o.ruleId.toLowerCase() + '-' + o.index, ruleId: o.ruleId, ruleVersion: RULES_VERSION, candleIds: o.candleIds, priceRange: o.range || [o.level, o.level], explanation: expl, confirmedAt: o.confirmedAt });
  const lastBos = bos[bos.length - 1], lastFvgs = fvgs.slice(-3), lastSweeps = sweeps.slice(-2);
  if (lastBos) evidence.push(ev(lastBos, (lastBos.dir === 'bull' ? 'Zamknięcie powyżej' : 'Zamknięcie poniżej') + ' potwierdzonego swingu ' + lastBos.level.toFixed(5) + ' (BOS ' + (lastBos.dir === 'bull' ? 'wzrostowy' : 'spadkowy') + ').'));
  lastFvgs.forEach(f => evidence.push(ev(f, 'FVG ' + (f.dir === 'bull' ? 'bullish' : 'bearish') + ' z trzech zamkniętych świec, strefa ' + f.range[0].toFixed(5) + '–' + f.range[1].toFixed(5) + ', status: ' + f.status + '.')));
  lastSweeps.forEach(s => evidence.push(ev(s, 'Sweep poziomu ' + s.level.toFixed(5) + ': knot poza poziom, zamknięcie z powrotem po właściwej stronie.')));
  const checked = T.validateEvidence(evidence, cs, symbol, tf, asOf);   // dowody odrzucone nie trafiają do odpowiedzi
  if (checked.rejected.length) missingData.push('Odrzucono ' + checked.rejected.length + ' dowodów, które nie przeszły walidacji.');
  const price = cs[cs.length - 1].c, scenarios = [];
  if (lastBos) {
    const dir = lastBos.dir, f = [...fvgs].reverse().find(x => x.dir === dir && x.index >= lastBos.swingIndex && (x.status === 'fresh' || x.status === 'touched'));
    const tgtSwing = [...swings].reverse().find(s => dir === 'bull' ? s.kind === 'swingHigh' && s.price > price : s.kind === 'swingLow' && s.price < price);
    if (f) {
      scenarios.push({ id: 'sc-main', label: 'Scenariusz bazowy', direction: dir === 'bull' ? 'long' : 'short', trigger: 'Powrót ceny w strefę FVG ' + f.range[0].toFixed(5) + '–' + f.range[1].toFixed(5) + ' i zamknięcie świecy po stronie kierunku.', invalidation: (dir === 'bull' ? 'Zamknięcie poniżej ' : 'Zamknięcie powyżej ') + (dir === 'bull' ? f.range[0] : f.range[1]).toFixed(5) + '.', targets: tgtSwing ? [tgtSwing.price] : [], evidenceIds: checked.valid.filter(e => e.candleIds.some(id => f.candleIds.includes(id)) || e.ruleId === 'BOS').map(e => e.id), asOf, snapshotHash: base.snapshotHash, strategyVersion });
      if (!tgtSwing) missingData.push('Brak potwierdzonego swingu jako celu — scenariusz bez targetu.');
    } else missingData.push('BOS jest, ale brak niezamkniętej strefy FVG zgodnej z kierunkiem — brak scenariusza bazowego.');
    scenarios.push({ id: 'sc-alt', label: 'Scenariusz przeciwny', direction: dir === 'bull' ? 'short' : 'long', trigger: (dir === 'bull' ? 'Zamknięcie poniżej ' : 'Zamknięcie powyżej ') + lastBos.level.toFixed(5) + ' (utrata złamanego poziomu).', invalidation: 'Powrót ceny za ' + lastBos.level.toFixed(5) + ' w kierunku BOS.', targets: [], evidenceIds: checked.valid.filter(e => e.ruleId === 'BOS').map(e => e.id), asOf, snapshotHash: base.snapshotHash, strategyVersion });
  } else missingData.push('Brak BOS w oknie danych — struktura niepotwierdzona, brak scenariuszy.');
  const checklist = T.checklist({ cs, fvgs, bos, sweeps, swings, p, asOf });
  const summary = lastBos ? ('Ostatnia struktura: BOS ' + (lastBos.dir === 'bull' ? 'wzrostowy' : 'spadkowy') + '. Warunki playbooka spełnione: ' + checklist.met + '/' + checklist.total + '. To opis reguł na danych do asOf, nie prognoza.') : ('Brak potwierdzonej struktury. Warunki playbooka: ' + checklist.met + '/' + checklist.total + '. To opis reguł, nie prognoza.');
  return { ...base, status: 'ok', summary, evidence: checked.valid, scenarios, checklist, missingData, overlays: { swings, fvgs, bos, sweeps } };
};

/* ---------- checklist playbooka 0–N: spełnione / niespełnione / nieznane (STR-01, wersja pierwsza) ---------- */
T.checklist = ({ cs, fvgs, bos, sweeps, swings, p, asOf, missing }) => {
  const U = 'unknown', M = 'met', X = 'unmet', items = [];
  const add = (id, label, st, note) => items.push({ id, label, status: st, note: note || '' });
  const lastBos = bos[bos.length - 1];
  add('data', 'Dość zamkniętych świec', missing ? X : M, cs.length + ' / ' + p.minCandles);
  add('swings', 'Potwierdzone swingi (góra i dół)', missing ? U : (swings.some(s => s.kind === 'swingHigh') && swings.some(s => s.kind === 'swingLow') ? M : X));
  add('bos', 'Struktura złamana (BOS)', missing ? U : lastBos ? M : X);
  add('fvg', 'FVG zgodne z kierunkiem BOS', !lastBos ? U : fvgs.some(f => f.dir === lastBos.dir && f.index >= lastBos.swingIndex) ? M : X);
  add('fvgAlive', 'FVG nieunieważnione', !lastBos ? U : fvgs.some(f => f.dir === lastBos.dir && f.index >= lastBos.swingIndex && f.status !== 'invalidated' && f.status !== 'mitigated') ? M : X);
  add('sweep', 'Sweep przeciwnej płynności przed BOS', !lastBos ? U : sweeps.some(s => s.dir === (lastBos.dir === 'bull' ? 'bull' : 'bear') && s.index < lastBos.index && lastBos.index - s.index <= 30) ? M : X, 'do 30 świec przed BOS');
  add('retest', 'Cena w strefie FVG (retest)', !lastBos || missing ? U : (() => { const f = [...fvgs].reverse().find(x => x.dir === lastBos.dir && x.index >= lastBos.swingIndex); if (!f) return X; const px = cs[cs.length - 1].c; return px >= f.range[0] && px <= f.range[1] ? M : X; })());
  add('session', 'Okno sesji ' + p.session.from + '–' + p.session.to + ' ' + p.session.tz, T.inSession(asOf, p.session) ? M : X, 'wg asOf');
  return { playbook: 'ict-core@1', total: items.length, met: items.filter(i => i.status === M).length, unmet: items.filter(i => i.status === X).length, unknown: items.filter(i => i.status === U).length, items };
};

/* Stabilny skrót snapshotu (FNV-1a po OHLC i czasie) — zapis scenariusza „przed wynikiem” wskazuje dokładnie te dane. */
T.hash = cs => { let h = 0x811c9dc5; for (const c of cs) { const s = c.t + ':' + c.o + ':' + c.h + ':' + c.l + ':' + c.c + ';'; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } } return h.toString(16).padStart(8, '0'); };
})();
