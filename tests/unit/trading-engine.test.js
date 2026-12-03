'use strict';
/* JARVIS Trading AI — testy silnika (ICT-01, DATA-01, AI-01). Czyste funkcje, bez DOM i sieci. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../harness.js');
const J = load({ files: ['core.js', 'trading-engine.js', 'trading-data.js'] });
const T = J.trade, MS = T.TF_MS.M15, S = 'EURUSD', TF = 'M15', t0 = Date.UTC(2026, 0, 5, 7, 0);
const mk = (i, o, h, l, c, extra = {}) => ({ t: t0 + i * MS, o, h, l, c, v: null, closed: true, source: 'test', receivedAt: 0, ...extra });
const eq = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);
const END = n => t0 + n * MS;   // asOf = koniec n-tej świecy

test('walidacja: low ≤ open/close ≤ high, duplikaty, sortowanie, luki bez interpolacji', () => {
  const bad = [mk(0, 1, 1.1, 0.9, 1), mk(1, 1, 0.9, 0.8, 1), mk(2, 1, 1.1, 0.9, 1), mk(2, 1, 1.1, 0.9, 1), mk(5, 1, 1.1, 0.9, 1), mk(3, 1, NaN, 0.9, 1)];
  const v = T.validateCandles(bad, TF), codes = v.issues.map(i => i.code);
  assert.ok(codes.includes('OHLC_INVALID')); assert.ok(codes.includes('DUPLICATE')); assert.ok(codes.includes('NOT_FINITE')); assert.ok(codes.includes('GAP')); assert.ok(codes.includes('UNSORTED'));
  assert.equal(v.candles.length, 3, 'zostają: 0, 2, 5 — nic nie dorabiamy w lukach');
  eq(v.candles.map(c => c.t), [0, 2, 5].map(i => t0 + i * MS));
  assert.equal(T.validateCandles([], 'X9').issues[0].code, 'BAD_TIMEFRAME');
});

test('visible: niezamknięta świeca i świeca kończąca się po asOf nie są widoczne', () => {
  const cs = [mk(0, 1, 1.1, .9, 1), mk(1, 1, 1.1, .9, 1), mk(2, 1, 1.1, .9, 1, { closed: false })];
  assert.equal(T.visible(cs, TF, END(2)).length, 2);
  assert.equal(T.visible(cs, TF, END(1)).length, 1, 'świeca 1 kończy się w END(2)');
  assert.equal(T.visible(cs, TF, END(3)).length, 2, 'niezakończona świeca zostaje poza zbiorem');
});

test('FVG bullish/bearish: zakres i status', () => {
  const up = [mk(0, 1.000, 1.002, .999, 1.001), mk(1, 1.001, 1.006, 1.001, 1.005), mk(2, 1.005, 1.008, 1.004, 1.007)];
  const f = T.detectFVG(up, S, TF);
  assert.equal(f.length, 1); assert.equal(f[0].dir, 'bull'); eq(f[0].range, [1.002, 1.004]); assert.equal(f[0].status, 'fresh');
  assert.equal(f[0].confirmedAt, END(3)); assert.equal(f[0].candleIds.length, 3);
  const dn = [mk(0, 1.008, 1.009, 1.006, 1.007), mk(1, 1.007, 1.007, 1.002, 1.003), mk(2, 1.003, 1.004, 1.001, 1.002)];
  const g = T.detectFVG(dn, S, TF);
  assert.equal(g[0].dir, 'bear'); eq(g[0].range, [1.004, 1.006]);
});

test('FVG: równość granic nie jest luką; minSize filtruje szum', () => {
  const eq = [mk(0, 1, 1.002, .999, 1.001), mk(1, 1.001, 1.006, 1.001, 1.005), mk(2, 1.005, 1.008, 1.002, 1.007)];   // low C == high A
  assert.equal(T.detectFVG(eq, S, TF).length, 0);
  const small = [mk(0, 1, 1.002, .999, 1.001), mk(1, 1.001, 1.006, 1.001, 1.005), mk(2, 1.005, 1.008, 1.0021, 1.007)];
  assert.equal(T.detectFVG(small, S, TF).length, 1);
  assert.equal(T.detectFVG(small, S, TF, { minSize: 0.001 }).length, 0);
});

test('FVG: statusy fresh → touched → mitigated / invalidated', () => {
  const base = [mk(0, 1.000, 1.002, .999, 1.001), mk(1, 1.001, 1.006, 1.001, 1.005), mk(2, 1.005, 1.008, 1.004, 1.007)];   // strefa [1.002, 1.004]
  const touched = [...base, mk(3, 1.007, 1.008, 1.003, 1.006)];     // knot do 1.003 — w strefie, nie dotarł do 1.002
  assert.equal(T.detectFVG(touched, S, TF)[0].status, 'touched');
  const mitigated = [...base, mk(3, 1.007, 1.008, 1.002, 1.005)];   // knot do dolnej krawędzi, zamknięcie nad nią
  assert.equal(T.detectFVG(mitigated, S, TF)[0].status, 'mitigated');
  const inval = [...base, mk(3, 1.007, 1.007, 1.0, 1.001)];         // zamknięcie poniżej strefy
  assert.equal(T.detectFVG(inval, S, TF)[0].status, 'invalidated');
});

test('swing: potwierdzany dopiero po k świecach, bez przyszłych danych', () => {
  const cs = [mk(0, 1, 1.001, .999, 1), mk(1, 1, 1.002, .999, 1), mk(2, 1, 1.005, .999, 1), mk(3, 1, 1.002, .999, 1), mk(4, 1, 1.001, .999, 1)];
  const all = T.detectSwings(cs, TF, 2);
  const hi = all.find(s => s.kind === 'swingHigh');
  assert.equal(hi.index, 2); assert.equal(hi.confirmedAt, END(5));
  assert.equal(T.detectSwings(cs.slice(0, 4), TF, 2).filter(s => s.kind === 'swingHigh').length, 0, 'bez k=2 świec po pivocie swingu nie ma');
});

test('BOS: zamknięcie ponad potwierdzonym swingiem; sweep: knot bez zamknięcia', () => {
  const cs = [mk(0, 1, 1.001, .999, 1), mk(1, 1, 1.002, .999, 1), mk(2, 1, 1.005, .999, 1), mk(3, 1, 1.002, .999, 1), mk(4, 1, 1.001, .999, 1),
    mk(5, 1, 1.0061, .999, 1.0), /* knot nad 1.005, zamknięcie pod = sweep */ mk(6, 1, 1.007, .999, 1.0065) /* zamknięcie nad = BOS */];
  const sw = T.detectSwings(cs, TF, 2), st = T.detectStructure(cs, sw, S, TF);
  assert.equal(st.sweeps.filter(s => s.dir === 'bear').length, 1); assert.equal(st.sweeps[0].index, 5);
  const b = st.bos.find(x => x.dir === 'bull'); assert.equal(b.index, 6); assert.equal(b.level, 1.005);
  assert.equal(st.bos.filter(x => x.dir === 'bull').length, 1, 'ten sam swing łamany raz');
});

test('no-lookahead: dodanie przyszłych świec nie zmienia wyniku do asOf', () => {
  const all = T.demoCandles(S, TF, 300);
  const asOfAbs = all[199].t + MS;
  const a = T.analyze({ candles: all.slice(0, 200), symbol: S, tf: TF, asOf: asOfAbs });
  const b = T.analyze({ candles: all, symbol: S, tf: TF, asOf: asOfAbs });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(a.snapshotHash, b.snapshotHash);
});

test('analyze: deterministyczne, kontrakt AI-01, scenariusz przeciwny, checklist', () => {
  const all = T.demoCandles(S, TF, 400), asOf = all[all.length - 1].t + MS;
  const a = T.analyze({ candles: all, symbol: S, tf: TF, asOf }), b = T.analyze({ candles: all, symbol: S, tf: TF, asOf });
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'ten sam snapshot → ten sam wynik');
  for (const k of ['summary', 'evidence', 'scenarios', 'missingData', 'model', 'createdAt', 'status', 'checklist']) assert.ok(k in a, 'brak pola ' + k);
  assert.equal(a.status, 'ok'); assert.ok(a.checklist.total >= 1 && a.checklist.met + a.checklist.unmet + a.checklist.unknown === a.checklist.total);
  assert.ok(a.evidence.length > 0, 'demo ma mieć jakąś strukturę');
  const ids = new Set(all.map(c => T.candleId(S, TF, c.t)));
  for (const e of a.evidence) { assert.ok(e.candleIds.every(id => ids.has(id))); assert.ok(e.confirmedAt <= asOf); assert.ok(e.ruleId && e.explanation); }
  if (a.scenarios.length) assert.ok(a.scenarios.some(s => s.id === 'sc-alt'), 'scenariusz przeciwny obowiązkowy');
  assert.match(a.summary, /nie prognoz/i);
});

test('analyze: za mało danych → insufficient_data zamiast zgadywania', () => {
  const all = T.demoCandles(S, TF, 400).slice(0, 10), asOf = all[9].t + MS;
  const a = T.analyze({ candles: all, symbol: S, tf: TF, asOf });
  assert.equal(a.status, 'insufficient_data'); assert.equal(a.evidence.length, 0); assert.equal(a.scenarios.length, 0); assert.ok(a.missingData.length);
});

test('validateEvidence: odrzuca nieistniejące candleIds, lookahead i brak zakresu', () => {
  const cs = [mk(0, 1, 1.1, .9, 1), mk(1, 1, 1.1, .9, 1)], asOf = END(2);
  const id0 = T.candleId(S, TF, cs[0].t);
  const r = T.validateEvidence([
    { id: 'ok', candleIds: [id0], priceRange: [1, 1.1], confirmedAt: END(1) },
    { id: 'fake', candleIds: [S + '|' + TF + '|999'], priceRange: [1, 1.1], confirmedAt: END(1) },
    { id: 'future', candleIds: [id0], priceRange: [1, 1.1], confirmedAt: END(9) },
    { id: 'norange', candleIds: [id0], confirmedAt: END(1) },
    { id: 'empty', candleIds: [], priceRange: [1, 1.1], confirmedAt: 0 }
  ], cs, S, TF, asOf);
  eq(r.valid.map(e => e.id), ['ok']); assert.equal(r.rejected.length, 4);
});

test('sesja 08:00–10:00 Europe/Warsaw: zima UTC+1, lato UTC+2 (bez stałego przesunięcia)', () => {
  assert.equal(T.inSession(Date.UTC(2026, 0, 5, 7, 0)), true, 'styczeń: 07:00Z = 08:00 CET');
  assert.equal(T.inSession(Date.UTC(2026, 0, 5, 6, 59)), false);
  assert.equal(T.inSession(Date.UTC(2026, 6, 6, 6, 0)), true, 'lipiec: 06:00Z = 08:00 CEST');
  assert.equal(T.inSession(Date.UTC(2026, 6, 6, 7, 0)), true);
  assert.equal(T.inSession(Date.UTC(2026, 6, 6, 8, 0)), false, '10:00 CEST = koniec okna (wyłącznie)');
});

test('adapter: demo jawnie oznaczone; live = BLOCKED, nie udaje sukcesu', async () => {
  const st = T.adapter.getMarketStatus(); assert.equal(st.mode, 'demo'); assert.equal(st.live, false); assert.match(st.label, /DEMO/);
  const r = await T.adapter.getCandles(S, TF); assert.ok(r.candles.length >= 300); assert.ok(r.candles.every(c => c.source === 'demo-synthetic' && c.v === null));
  assert.equal(r.issues.length, 0, 'seria demo przechodzi własną walidację');
  assert.equal(T.adapter.subscribeQuotes().code, 'BLOCKED');
  T.adapter.source = 'live';
  await assert.rejects(() => T.adapter.getCandles(S, TF), e => e.code === 'BLOCKED');
  assert.equal(T.adapter.getMarketStatus().status, 'BLOCKED');
  T.adapter.source = 'demo';
});

test('demo: ta sama seria przy każdym wywołaniu (deterministyczny seed)', () => {
  assert.equal(T.hash(T.demoCandles(S, TF, 200)), T.hash(T.demoCandles(S, TF, 200)));
});
