/* =========================================================
   JARVIS TRADING AI — aplikacja „Trading AI” (PDF V3: UX-01/02/03, AI-01, BT-01 w wersji podstawowej)
   Terminal: wykres świecowy (canvas), dowody klikalne, scenariusze, checklist playbooka, czat oparty o reguły, replay.
   Dane: wyłącznie DEMO (adapter w trading-data.js). Żadnych zleceń, żadnych prognoz. Czat LLM: BLOCKED (brak serwera z kluczem).
   ========================================================= */
'use strict';
(() => {
const { h, esc } = J, T = J.trade;
const C = { bg: '#050A12', surface: '#0B1421', elevated: '#121F2C', border: '#243448', text: '#E8F0FA', muted: '#9CAFC3', accent: '#35DBFF', pos: '#B8FF54', warn: '#FFA34A', neg: '#FF647C' };
const fmtP = v => v.toFixed(5);
const fmtT = (t, tz = 'Europe/Warsaw') => new Intl.DateTimeFormat('pl-PL', { timeZone: tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t));
const STATUS_TXT = { met: ['✓', 'spełniony', 'pos'], unmet: ['✕', 'niespełniony', 'neg'], unknown: ['?', 'nieznany', 'warn'] };

J.apps.trading = {
  title: 'Trading AI', icon: 'market', minW: 340, minH: 420, w: 920, h: 580, flush: true,
  mount(body, ctx) {
    body.innerHTML = `<div class="trd" data-state="loading">
      <div class="trd-top"><b class="trd-sym">EURUSD · M15</b><span class="trd-badge" id="tBadge" role="status"></span><span class="trd-clock" id="tClock"></span><span class="trd-model" id="tModel"></span></div>
      <div class="trd-tools" role="toolbar" aria-label="Warstwy i replay">
        <div class="trd-layers" id="tLayers"></div>
        <div class="trd-replay"><button class="trd-b" id="rReset" aria-label="Replay: wróć na koniec serii" title="Koniec serii">⏭</button><button class="trd-b" id="rBack" aria-label="Cofnij o jedną świecę" title="−1 świeca">◀</button><button class="trd-b" id="rPlay" aria-label="Odtwarzaj replay" aria-pressed="false" title="Odtwarzaj / pauza">▶</button><button class="trd-b" id="rStep" aria-label="Następna świeca" title="+1 świeca">▶|</button>
          <select class="trd-sel" id="rSpeed" aria-label="Prędkość replay"><option value="900">1×</option><option value="450">2×</option><option value="180">5×</option></select><button class="trd-b" id="rStart" aria-label="Replay od początku okna" title="Replay od 120. świecy">⏮</button></div>
      </div>
      <div class="trd-main">
        <div class="trd-chartwrap"><canvas id="tCanvas" tabindex="0" role="img" aria-label="Wykres świecowy EURUSD M15"></canvas><div class="trd-ro" id="tRead" aria-live="off"></div><div class="trd-ovl" id="tOvl"></div></div>
        <aside class="trd-panel" aria-label="Panel analizy">
          <div class="trd-tabs" role="tablist"><button role="tab" data-tab="ev" aria-selected="true">Dowody</button><button role="tab" data-tab="sc" aria-selected="false">Scenariusze</button><button role="tab" data-tab="ck" aria-selected="false">Warunki</button><button role="tab" data-tab="ch" aria-selected="false">Czat</button></div>
          <div class="trd-tabbody" id="tBody"></div>
        </aside>
      </div>
      <div class="trd-foot"><span id="tFeed"></span><span id="tIssues"></span><button class="trd-b sm" id="tExport" aria-label="Eksportuj analizę do JSON">Eksport JSON</button></div>
    </div>`;
    const root = body.querySelector('.trd'), $ = s => root.querySelector(s), cv = $('#tCanvas'), S = { candles: [], issues: [], source: null, n: 0, offset: 0, count: 90, layers: { fvg: true, swing: true, bos: true, sweep: true }, tab: 'ev', hl: null, analysis: null, play: null, chat: [], draft: '', cross: null };
    const LAYERS = [['fvg', 'FVG'], ['swing', 'Swing'], ['bos', 'BOS'], ['sweep', 'Sweep']];
    const idx = id => { const t = +id.split('|')[2]; return S.candles.findIndex(c => c.t === t); };
    const asOf = () => S.n ? S.candles[S.n - 1].t + T.TF_MS.M15 : 0;
    const isReplay = () => S.n < S.candles.length;

    /* ---------- dane + analiza ---------- */
    const load = async () => {
      root.dataset.state = 'loading'; $('#tBody').innerHTML = '<div class="trd-skel"></div><div class="trd-skel"></div><div class="trd-skel s"></div>';
      try {
        const r = await T.adapter.getCandles('EURUSD', 'M15');
        if (!r.candles.length) { root.dataset.state = 'empty'; return paintStates(); }
        S.candles = r.candles; S.issues = r.issues; S.source = r.source; S.n = r.candles.length; root.dataset.state = 'ready';
        recompute();
      } catch (e) { root.dataset.state = e.code === 'BLOCKED' ? 'blocked' : 'error'; S.err = e; paintStates(); }
    };
    const recompute = () => { S.analysis = T.analyze({ candles: S.candles.slice(0, S.n), symbol: 'EURUSD', tf: 'M15', asOf: asOf() }); paint(); };

    /* ---------- górny pasek, stopka, warstwy ---------- */
    const paintTop = () => {
      const st = T.adapter.getMarketStatus(), b = $('#tBadge');
      b.className = 'trd-badge ' + (isReplay() ? 'replay' : st.live ? 'live' : 'demo');
      b.textContent = isReplay() ? '⏪ REPLAY — świece do asOf' : st.live ? 'LIVE' : '◐ DEMO — dane syntetyczne, nie rynek';
      $('#tClock').textContent = S.n ? 'asOf ' + fmtT(asOf()) + ' Europe/Warsaw' : '';
      $('#tModel').textContent = S.analysis ? S.analysis.model + ' · reguły ' + S.analysis.rulesVersion : '';
      $('#tFeed').textContent = 'Feed: ' + (S.source?.label || st.label || '—') + ' · wolumen niedostępny (forex) · ostatnia aktualizacja ' + (st.lastUpdate ? fmtT(st.lastUpdate) : '—');
      $('#tIssues').textContent = S.source ? 'Walidacja: ' + (S.issues.length ? S.issues.length + ' uwag(i)' : '0 problemów') : '';
      $('#rPlay').textContent = S.play ? '⏸' : '▶'; $('#rPlay').setAttribute('aria-pressed', S.play ? 'true' : 'false'); $('#rPlay').setAttribute('aria-label', S.play ? 'Pauza replay' : 'Odtwarzaj replay');
      $('#tExport').disabled = !S.analysis;
    };
    const paintLayers = () => { const box = $('#tLayers'); box.innerHTML = ''; LAYERS.forEach(([k, l]) => { const b = h('button', { class: 'trd-chip', 'aria-pressed': S.layers[k] ? 'true' : 'false', title: 'Pokaż/ukryj warstwę ' + l }, esc(l)); b.onclick = () => { S.layers[k] = !S.layers[k]; paintLayers(); draw(); }; box.appendChild(b); }); };

    /* ---------- wykres ---------- */
    const draw = () => {
      const w = cv.clientWidth, hh = cv.clientHeight; if (!w || !hh) return;
      const dpr = globalThis.devicePixelRatio || 1; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
      const c = cv.getContext('2d'); if (!c) return; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = C.bg; c.fillRect(0, 0, w, hh);
      if (!S.n) return;
      const end = S.n - S.offset, start = Math.max(0, end - S.count), vis = S.candles.slice(start, end);
      const L = 6, R = 58, Tp = 10, B = 22, pw = w - L - R, ph = hh - Tp - B;
      let mn = Infinity, mx = -Infinity; vis.forEach(k => { mn = Math.min(mn, k.l); mx = Math.max(mx, k.h); }); const pad = (mx - mn) * .06 || .0005; mn -= pad; mx += pad;
      const slot = pw / S.count, X = i => L + (i - (end - S.count) + .5) * slot, Y = v => Tp + ph - (v - mn) / (mx - mn) * ph;
      S.geo = { start, end, slot, X, Y, L, R, Tp, B, pw, ph, mn, mx, w, hh };
      c.font = '10px ui-monospace,monospace'; c.textBaseline = 'middle';
      for (let g = 0; g <= 4; g++) { const v = mn + (mx - mn) * g / 4, y = Math.round(Y(v)) + .5; c.strokeStyle = 'rgba(36,52,72,.7)'; c.beginPath(); c.moveTo(L, y); c.lineTo(w - R, y); c.stroke(); c.fillStyle = C.muted; c.fillText(fmtP(v), w - R + 6, y); }
      const ov = S.analysis?.overlays; const inView = i => i >= start && i < end;
      if (ov && S.layers.fvg) ov.fvgs.forEach(f => { if (!inView(f.index) && !(f.index < start)) return; const x0 = X(Math.max(f.index - 1, start)) - slot / 2, last = f.status === 'fresh' || f.status === 'touched' ? end : Math.min(end, f.index + 12), x1 = X(Math.max(last - 1, start)) + slot / 2, bull = f.dir === 'bull'; if (x1 < L) return; c.fillStyle = (bull ? 'rgba(184,255,84,' : 'rgba(255,100,124,') + (f.status === 'fresh' ? '.16)' : f.status === 'touched' ? '.10)' : '.05)'); c.fillRect(x0, Y(f.range[1]), x1 - x0, Math.max(1, Y(f.range[0]) - Y(f.range[1]))); });
      if (ov && S.layers.bos) ov.bos.forEach(b => { if (b.index < start || b.index >= end) return; const y = Math.round(Y(b.level)) + .5, x0 = Math.max(L, X(Math.max(b.swingIndex, start))), x1 = X(b.index); c.strokeStyle = C.accent; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); c.setLineDash([]); c.fillStyle = C.accent; c.fillText('BOS' + (b.dir === 'bull' ? '▲' : '▼'), x1 + 3, y - 7); });
      if (ov && S.layers.sweep) ov.sweeps.forEach(s => { if (s.index < start || s.index >= end) return; c.fillStyle = C.warn; const x = X(s.index); c.beginPath(); if (s.dir === 'bear') { c.moveTo(x, Y(S.candles[s.index].h) - 3); c.lineTo(x - 4, Y(S.candles[s.index].h) - 10); c.lineTo(x + 4, Y(S.candles[s.index].h) - 10); } else { c.moveTo(x, Y(S.candles[s.index].l) + 3); c.lineTo(x - 4, Y(S.candles[s.index].l) + 10); c.lineTo(x + 4, Y(S.candles[s.index].l) + 10); } c.fill(); });
      const bw = Math.max(1, Math.min(14, slot * .66));
      vis.forEach((k, j) => { const i = start + j, x = X(i), up = k.c >= k.o, col = up ? C.pos : C.neg; c.strokeStyle = col; c.fillStyle = col; c.beginPath(); c.moveTo(Math.round(x) + .5, Y(k.h)); c.lineTo(Math.round(x) + .5, Y(k.l)); c.stroke(); const y1 = Y(Math.max(k.o, k.c)), y2 = Y(Math.min(k.o, k.c)); if (up && slot > 5) { c.fillRect(x - bw / 2, y1, bw, Math.max(1, y2 - y1)); } else c.fillRect(x - bw / 2, y1, bw, Math.max(1, y2 - y1)); });
      if (ov && S.layers.swing) ov.swings.forEach(s => { if (s.index < start || s.index >= end || s.confirmIndex >= end) return; const x = X(s.index), hi = s.kind === 'swingHigh'; c.fillStyle = C.muted; c.beginPath(); c.arc(x, hi ? Y(s.price) - 6 : Y(s.price) + 6, 2, 0, 7); c.fill(); });
      if (S.hl) { const ids = S.hl.candleIds.map(idx).filter(i => i >= 0), a = Math.min(...ids), z = Math.max(...ids), x0 = X(a) - slot / 2 - 2, x1 = X(z) + slot / 2 + 2; c.strokeStyle = C.accent; c.lineWidth = 1.5; c.setLineDash([]); c.strokeRect(x0, Y(S.hl.priceRange[1]) - 2, x1 - x0, Math.max(6, Y(S.hl.priceRange[0]) - Y(S.hl.priceRange[1])) + 4); c.lineWidth = 1; }
      const lastC = S.candles[S.n - 1], ly = Y(lastC.c); c.fillStyle = lastC.c >= lastC.o ? C.pos : C.neg; c.fillRect(w - R, ly - 8, R - 2, 16); c.fillStyle = '#050A12'; c.fillText(fmtP(lastC.c), w - R + 4, ly);
      c.fillStyle = C.muted; for (let g = 0; g < 4; g++) { const i = start + Math.floor((end - start) * (g + .5) / 4); if (S.candles[i]) c.fillText(fmtT(S.candles[i].t).replace(/^\d+\.\d+,?\s*/, ''), X(i) - 14, hh - 8); }
      if (S.cross != null && S.cross >= start && S.cross < end) { const k = S.candles[S.cross], x = X(S.cross); c.strokeStyle = 'rgba(232,240,250,.35)'; c.beginPath(); c.moveTo(Math.round(x) + .5, Tp); c.lineTo(Math.round(x) + .5, Tp + ph); c.stroke(); $('#tRead').textContent = fmtT(k.t) + '  O ' + fmtP(k.o) + '  H ' + fmtP(k.h) + '  L ' + fmtP(k.l) + '  C ' + fmtP(k.c); } else $('#tRead').textContent = '';
      cv.setAttribute('aria-label', 'Wykres świecowy EURUSD M15, ' + (end - start) + ' świec, ostatnie zamknięcie ' + fmtP(lastC.c) + (isReplay() ? ', tryb replay' : ', dane demo'));
    };
    const clampView = () => { S.count = J.clamp(Math.round(S.count), 20, Math.min(300, S.n)); S.offset = J.clamp(Math.round(S.offset), 0, Math.max(0, S.n - S.count)); };
    const showEvidence = e => { S.hl = e; const ids = e.candleIds.map(idx).filter(i => i >= 0); if (ids.length) { const mid = Math.round((Math.min(...ids) + Math.max(...ids)) / 2); S.offset = S.n - mid - Math.round(S.count / 2); clampView(); } draw(); cv.focus(); const o = $('#tOvl'); o.textContent = 'Zaznaczono: ' + e.ruleId + ' · ' + fmtP(e.priceRange[0]) + (e.priceRange[0] !== e.priceRange[1] ? '–' + fmtP(e.priceRange[1]) : ''); };

    /* ---------- gesty: przeciąganie, kółko, pinch, crosshair po przytrzymaniu, klawiatura ---------- */
    const ptrs = new Map(); let lastX = 0, pinch = 0, hold = null, dragged = false;
    const idxAt = x => { const g = S.geo; return g ? J.clamp(Math.floor(g.end - S.count + (x - g.L) / g.slot), g.start, g.end - 1) : null; };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture?.(e.pointerId); ptrs.set(e.pointerId, e.clientX); lastX = e.clientX; dragged = false; if (ptrs.size === 2) pinch = Math.abs([...ptrs.values()][0] - [...ptrs.values()][1]); if (e.pointerType === 'touch') { clearTimeout(hold); const r = cv.getBoundingClientRect(), x = e.clientX - r.left; hold = setTimeout(() => { if (!dragged && ptrs.size === 1) { S.cross = idxAt(x); cv.style.touchAction = 'none'; draw(); } }, 380); } });
    cv.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect();
      if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, e.clientX);
      if (ptrs.size === 2) { const d = Math.abs([...ptrs.values()][0] - [...ptrs.values()][1]); if (pinch) { S.count *= pinch / Math.max(20, d); clampView(); draw(); } pinch = d; return; }
      if (ptrs.has(e.pointerId) && S.cross == null) { const dx = e.clientX - lastX; if (Math.abs(dx) > 2) { dragged = true; clearTimeout(hold); } if (S.geo && Math.abs(dx) >= S.geo.slot) { S.offset += Math.round(dx / S.geo.slot); lastX = e.clientX; clampView(); draw(); } }
      else if (e.pointerType === 'mouse' || S.cross != null) { S.cross = idxAt(e.clientX - r.left); draw(); }
    });
    const up = e => { ptrs.delete(e.pointerId); clearTimeout(hold); pinch = 0; if (e.pointerType === 'touch' && ptrs.size === 0 && S.cross != null) { S.cross = null; cv.style.touchAction = ''; draw(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { S.cross = null; draw(); } });
    cv.addEventListener('wheel', e => { e.preventDefault(); S.count *= e.deltaY > 0 ? 1.12 : .89; clampView(); draw(); }, { passive: false });
    cv.addEventListener('keydown', e => { const k = e.key; if (k === 'ArrowLeft') S.offset += 5; else if (k === 'ArrowRight') S.offset -= 5; else if (k === '+' || k === '=') S.count *= .85; else if (k === '-') S.count *= 1.18; else if (k === 'Escape') { S.hl = null; $('#tOvl').textContent = ''; } else return; e.preventDefault(); clampView(); draw(); });

    /* ---------- replay: detektory i czat widzą tylko świece do asOf ---------- */
    const setN = n => { S.n = J.clamp(n, 60, S.candles.length); S.hl = null; $('#tOvl').textContent = ''; S.offset = 0; clampView(); recompute(); };
    const stop = () => { clearInterval(S.play); S.play = null; };
    $('#rStep').onclick = () => { stop(); setN(S.n + 1); }; $('#rBack').onclick = () => { stop(); setN(S.n - 1); }; $('#rReset').onclick = () => { stop(); setN(S.candles.length); }; $('#rStart').onclick = () => { stop(); setN(120); };
    $('#rPlay').onclick = () => { if (S.play) { stop(); paintTop(); return; } if (!isReplay()) setN(120); S.play = setInterval(() => { if (S.n >= S.candles.length) { stop(); paintTop(); return; } setN(S.n + 1); }, +$('#rSpeed').value); paintTop(); };
    $('#rSpeed').onchange = () => { if (S.play) { stop(); $('#rPlay').onclick(); } };
    ctx.onClose(stop);

    /* ---------- panel: dowody / scenariusze / warunki / czat ---------- */
    const evCard = e => { const el = h('div', { class: 'trd-card' }, `<div class="trd-cardh"><b>${esc(e.ruleId)}</b><small>${esc(e.ruleVersion)} · potw. ${esc(fmtT(e.confirmedAt))}</small></div><p></p><div class="trd-meta">${e.candleIds.length} świec · ${esc(fmtP(e.priceRange[0]))}${e.priceRange[0] !== e.priceRange[1] ? '–' + esc(fmtP(e.priceRange[1])) : ''}</div><button class="trd-b">Pokaż na wykresie</button>`); el.querySelector('p').textContent = e.explanation; el.querySelector('button').onclick = () => showEvidence(e); return el; };
    const tabEv = box => { const a = S.analysis; if (a.status !== 'ok') return box.appendChild(h('div', { class: 'trd-empty' }, '<b>Za mało danych</b><br>' + esc(a.missingData.join(' ')))); a.evidence.forEach(e => box.appendChild(evCard(e))); a.missingData.forEach(m => box.appendChild(h('div', { class: 'trd-note' }, '⚠ ' + esc(m)))); if (!a.evidence.length) box.appendChild(h('div', { class: 'trd-empty' }, 'Brak dowodów w tym oknie — nie zgaduję.')); };
    const tabSc = box => { const a = S.analysis; if (!a.scenarios.length) return box.appendChild(h('div', { class: 'trd-empty' }, '<b>Brak scenariuszy</b><br>' + esc(a.missingData.join(' ') || 'Struktura niepotwierdzona.'))); a.scenarios.forEach(s => { const el = h('div', { class: 'trd-card sc ' + s.direction }, `<div class="trd-cardh"><b>${esc(s.label)}</b><small>${s.direction === 'long' ? '▲ long' : '▼ short'} · symulacja, nie rekomendacja</small></div><dl><dt>Warunek</dt><dd></dd><dt>Unieważnienie</dt><dd></dd><dt>Cel</dt><dd></dd></dl><div class="trd-meta">asOf ${esc(fmtT(s.asOf))} · snapshot ${esc(s.snapshotHash)} · ${esc(s.strategyVersion)}</div>`); const dd = el.querySelectorAll('dd'); dd[0].textContent = s.trigger; dd[1].textContent = s.invalidation; dd[2].textContent = s.targets.length ? s.targets.map(fmtP).join(', ') : 'brak potwierdzonego celu'; const ev = a.evidence.filter(e => s.evidenceIds.includes(e.id)); if (ev.length) { const b = h('button', { class: 'trd-b' }, 'Pokaż dowód na wykresie'); b.onclick = () => showEvidence(ev[0]); el.appendChild(b); } box.appendChild(el); }); box.appendChild(h('div', { class: 'trd-note' }, 'Scenariusze to opis warunków reguł, nie prognoza ani prawdopodobieństwo zysku.')); };
    const tabCk = box => { const k = S.analysis.checklist; box.appendChild(h('div', { class: 'trd-score', role: 'status' }, `<b>Warunki ${k.met}/${k.total}</b><small>${k.unmet} niespełnionych · ${k.unknown} nieznanych · ${esc(k.playbook)}</small>`)); k.items.forEach(i => { const [ic, tx, cl] = STATUS_TXT[i.status]; box.appendChild(h('div', { class: 'trd-ck ' + cl }, `<span class="ic" aria-hidden="true">${ic}</span><span class="lb">${esc(i.label)}${i.note ? '<small>' + esc(i.note) + '</small>' : ''}</span><span class="st">${tx}</span>`)); }); };
    /* czat: odpowiedzi budowane z wyników reguł; tekst swobodny bez LLM → jawny brak odpowiedzi zamiast zgadywania */
    const answer = q => {
      const a = S.analysis, n = q.toLowerCase(), ev = r => a.evidence.filter(e => e.ruleId === r);
      if (a.status !== 'ok') return { text: 'Brak wystarczających danych (' + a.missingData.join(' ') + ') — nie zgaduję.', ev: [] };
      if (/fvg|luk/.test(n)) { const f = ev('FVG'); return f.length ? { text: 'Ostatnie FVG: ' + f[f.length - 1].explanation, ev: [f[f.length - 1]] } : { text: 'W tym oknie nie ma dowodu FVG.', ev: [] }; }
      if (/bos|struktur|zlam|złam/.test(n)) { const b = ev('BOS'); return b.length ? { text: b[b.length - 1].explanation, ev: b.slice(-1) } : { text: 'Brak potwierdzonego BOS w oknie danych.', ev: [] }; }
      if (/sweep|plynn|płynn/.test(n)) { const s = ev('SWEEP'); return s.length ? { text: s[s.length - 1].explanation, ev: s.slice(-1) } : { text: 'Brak sweepu w ostatnich świecach.', ev: [] }; }
      if (/scenar|plan|kierun/.test(n)) return a.scenarios.length ? { text: a.scenarios.map(s => s.label + ' (' + s.direction + '): ' + s.trigger + ' Unieważnienie: ' + s.invalidation).join('\n'), ev: a.evidence.filter(e => a.scenarios.some(s => s.evidenceIds.includes(e.id))).slice(0, 2) } : { text: 'Brak scenariuszy: ' + (a.missingData.join(' ') || 'struktura niepotwierdzona.'), ev: [] };
      if (/warun|checklist|spelni|spełni|niespel|niespeł/.test(n)) { const k = a.checklist; return { text: 'Warunki ' + k.met + '/' + k.total + '. Niespełnione: ' + (k.items.filter(i => i.status === 'unmet').map(i => i.label).join('; ') || 'brak') + '. Nieznane: ' + (k.items.filter(i => i.status === 'unknown').map(i => i.label).join('; ') || 'brak') + '.', ev: [] }; }
      if (/brak|czego|dane/.test(n)) return { text: a.missingData.length ? a.missingData.join(' ') : 'Dla tego okna nie zgłoszono braków danych. Nie ma wolumenu (forex) i feedu live (BLOCKED).', ev: [] };
      return { text: 'Na to pytanie nie odpowiem z domysłu. Czat z modelem językowym jest BLOCKED (wymaga serwera z kluczem — patrz docs/trading-ai/IMPLEMENTATION.md). Mogę odpowiedzieć o: FVG, BOS, sweep, scenariuszach, warunkach i brakach danych.', ev: [] };
    };
    const tabCh = box => {
      const log = h('div', { class: 'trd-log', 'aria-live': 'polite' }); box.appendChild(log);
      const ctxline = h('div', { class: 'trd-ctx' }, 'Kontekst: EURUSD · M15 · asOf ' + esc(fmtT(asOf())) + ' · ' + esc(S.analysis.strategyVersion) + (isReplay() ? ' · REPLAY' : ' · DEMO')); box.insertBefore(ctxline, log);
      const say = (who, text, evs = []) => { const m = h('div', { class: 'trd-msg ' + who }, '<p></p>'); m.querySelector('p').textContent = text; evs.forEach(e => { const b = h('button', { class: 'trd-b sm' }, 'Pokaż: ' + esc(e.ruleId)); b.onclick = () => showEvidence(e); m.appendChild(b); }); log.appendChild(m); log.scrollTop = log.scrollHeight; };
      if (!S.chat.length) say('ai', 'Zadaj pytanie o wykryte reguły. Odpowiadam wyłącznie na podstawie obliczonych dowodów do asOf.'); S.chat.forEach(m => say(m.who, m.text, m.ev));
      const ask = q => { q = q.trim(); if (!q) return; const r = answer(q); S.chat.push({ who: 'me', text: q }, { who: 'ai', text: r.text, ev: r.ev }); S.draft = ''; paintPanel(); const tb = $('#tBody'); tb.scrollTop = tb.scrollHeight; };
      const chips = h('div', { class: 'trd-chips' }); ['Gdzie jest ostatnie FVG?', 'Jaki jest scenariusz?', 'Które warunki są niespełnione?', 'Czego brakuje w danych?'].forEach(q => { const b = h('button', { class: 'trd-chip' }, esc(q)); b.onclick = () => ask(q); chips.appendChild(b); }); box.insertBefore(chips, log);
      const f = h('form', { class: 'trd-form' }, '<input class="trd-in" placeholder="Zadaj pytanie…" aria-label="Pytanie do analizy" maxlength="200" autocomplete="off"><button class="trd-b pri">Wyślij</button>'); const inp = f.querySelector('input'); inp.value = S.draft; inp.oninput = () => { S.draft = inp.value; }; f.onsubmit = ev => { ev.preventDefault(); ask(inp.value); }; box.appendChild(f);
    };
    const paintPanel = () => { const box = $('#tBody'); box.innerHTML = ''; if (!S.analysis) return; root.querySelectorAll('.trd-tabs [role=tab]').forEach(t => t.setAttribute('aria-selected', t.dataset.tab === S.tab ? 'true' : 'false')); ({ ev: tabEv, sc: tabSc, ck: tabCk, ch: tabCh })[S.tab](box); };
    root.querySelectorAll('.trd-tabs [role=tab]').forEach(t => { t.onclick = () => { S.tab = t.dataset.tab; paintPanel(); }; });
    $('#tExport').onclick = () => { if (!S.analysis) return; const a = S.analysis, data = JSON.stringify({ ...a, overlays: undefined, disclaimer: 'Dane DEMO/syntetyczne. Opis reguł, nie prognoza.' }, null, 2), url = URL.createObjectURL(new Blob([data], { type: 'application/json' })), l = h('a', { href: url, download: 'jarvis-analiza-EURUSD-M15-' + a.snapshotHash + '.json' }); document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); };

    /* ---------- stany: loading / empty / error / blocked ---------- */
    const paintStates = () => {
      const box = $('#tBody'), s = root.dataset.state;
      if (s === 'ready') return;
      const msg = { empty: ['Brak danych', 'Adapter nie zwrócił świec. Nie rysuję nic zamiast zgadywać.'], error: ['Nie udało się pobrać danych', S.err?.message || 'Błąd adaptera.'], blocked: ['Feed live: BLOCKED', S.err?.message || 'Brak licencji.'] }[s]; if (!msg) return;
      box.innerHTML = ''; const e = h('div', { class: 'trd-empty' }, '<b></b><br><span></span>'); e.querySelector('b').textContent = msg[0]; e.querySelector('span').textContent = msg[1]; const b = h('button', { class: 'trd-b pri' }, 'Spróbuj ponownie'); b.onclick = () => { T.adapter.source = 'demo'; load(); }; e.appendChild(h('div', {}, '')); e.lastChild.appendChild(b); box.appendChild(e); paintTop(); draw();
    };
    const paint = () => { paintTop(); paintPanel(); draw(); };

    /* ---------- układ: wąski ekran = panel pod wykresem; stały czas reakcji na zmianę rozmiaru ---------- */
    const lay = () => { const w = root.clientWidth; root.classList.toggle('narrow', w < 640); clampView(); draw(); };
    if (window.ResizeObserver) { const ro = new ResizeObserver(J.debounce(lay, 40)); ro.observe(root); ctx.onClose(() => ro.disconnect()); }
    paintLayers(); lay(); load();
    ctx.state = () => ({ view: 'trading', label: 'Trading AI' + (isReplay() ? ' (replay)' : ' (demo)') });
  },
  state: ctx => ctx?.state?.() || null
};
})();
