/* =========================================================
   JARVIS TRADING AI — adapter danych (PDF V3: DATA-01)
   Interfejs: getCandles(symbol, timeframe, from, to), subscribeQuotes, getMarketStatus.
   Jedyne źródło w tej wersji: DEMO (syntetyczne, deterministyczne). Brak licencjonowanego feedu EURUSD →
   tryb live jest BLOCKED i nigdy nie udaje produkcji. Każda świeca niesie source i receivedAt.
   ========================================================= */
'use strict';
(() => {
const T = J.trade = J.trade || {};
const mulberry32 = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const DEMO_ANCHOR = Date.UTC(2026, 0, 5, 10, 0);    // stały koniec serii: ten sam wykres przy każdym uruchomieniu
const PIP = { EURUSD: 0.0001 };

/* Syntetyczna seria: reżimy trendu + impulsy (displacement), żeby FVG/BOS w ogóle się pojawiały. Nie jest rynkiem. */
T.demoCandles = (symbol = 'EURUSD', tf = 'M15', n = 400, seed = 20260105) => {
  const ms = T.TF_MS[tf], rnd = mulberry32(seed), pip = PIP[symbol] || 0.0001, out = [];
  let price = 1.0850, drift = 0, left = 0;
  const start = DEMO_ANCHOR - n * ms;
  for (let i = 0; i < n; i++) {
    if (left <= 0) { drift = (rnd() - .5) * 1.6 * pip; left = 12 + Math.floor(rnd() * 25); }
    left--;
    const impulse = rnd() < .07 ? (rnd() < .5 ? -1 : 1) * (6 + rnd() * 9) * pip : 0;
    const o = price, move = drift + (rnd() - .5) * 5 * pip + impulse, c = o + move;
    const h = Math.max(o, c) + rnd() * 2.2 * pip, l = Math.min(o, c) - rnd() * 2.2 * pip;
    out.push({ t: start + i * ms, o: +o.toFixed(5), h: +h.toFixed(5), l: +l.toFixed(5), c: +c.toFixed(5), v: null, closed: true, source: 'demo-synthetic', receivedAt: DEMO_ANCHOR });
    price = c;
  }
  return out;
};

const SOURCES = {
  demo: { id: 'demo', label: 'DEMO — dane syntetyczne', live: false, status: 'ok', license: 'brak ograniczeń (generowane lokalnie)' },
  live: { id: 'live', label: 'Live EURUSD', live: true, status: 'BLOCKED', reason: 'Brak skonfigurowanego feedu i zweryfikowanej licencji na wyświetlanie/przechowywanie danych forex.' }
};
T.sources = SOURCES;

T.adapter = {
  source: 'demo',
  async getCandles(symbol, timeframe, from, to) {
    if (this.source !== 'demo') throw Object.assign(new Error(SOURCES.live.reason), { code: 'BLOCKED' });
    const all = T.demoCandles(symbol, timeframe);
    const v = T.validateCandles(all, timeframe);
    return { candles: v.candles.filter(c => (from == null || c.t >= from) && (to == null || c.t <= to)), issues: v.issues, source: SOURCES.demo };
  },
  subscribeQuotes() { return { ok: false, code: 'BLOCKED', reason: SOURCES.live.reason, unsubscribe() { } }; },
  getMarketStatus() { return this.source === 'demo' ? { mode: 'demo', live: false, label: SOURCES.demo.label, lastUpdate: DEMO_ANCHOR } : { mode: 'live', live: false, status: 'BLOCKED', label: SOURCES.live.reason }; }
};
})();
