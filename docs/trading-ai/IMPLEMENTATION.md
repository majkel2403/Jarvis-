# IMPLEMENTATION — Trading AI

## Pliki
| Plik | Rola |
|---|---|
| `js/trading-engine.js` | czyste funkcje: walidacja świec, `visible` (no-lookahead), swing, FVG, BOS/sweep, sesja w strefie czasowej, walidacja dowodów, `analyze`, checklist, hash snapshotu |
| `js/trading-data.js` | adapter danych: seria DEMO (seed, deterministyczna), `getCandles`, `getMarketStatus`, `subscribeQuotes` (BLOCKED) |
| `js/trading.js` | aplikacja `J.apps.trading`: UI, wykres canvas, panel, czat reguł, replay, eksport JSON |
| `css/jarvis.css` | sekcja `.trd` na końcu pliku |
| `js/commands.js`, `js/apps.js`, `index.html`, `sw.js` | rejestracja: `open_app trading`, alias („trading”, „ict”), Biblioteka aplikacji, ładowanie skryptów, cache offline |
| `bridge/tools.json`, `docs/spec/katalog-polecen.*` | wygenerowane (`node bridge/export-tools.js`, `node tools/gen-spec.js`) |
| `tests/unit/trading-engine.test.js`, `tests/e2e/trading_e2e.py` | testy |

## Kontrakt analizy (AI-01, bez LLM)
`T.analyze({candles, symbol, tf, asOf, strategyVersion, params})` →
`{ status: ok|insufficient_data, summary, evidence[], scenarios[], checklist, missingData[], model, createdAt, asOf, snapshotHash, strategyVersion, rulesVersion, params, overlays }`.
Evidence: `{ id, ruleId, ruleVersion, candleIds, priceRange, explanation, confirmedAt }`. Dowody przechodzą `validateEvidence` (istniejące `candleIds`, `confirmedAt ≤ asOf`, zakres cen). `summary` zawsze mówi, że to opis reguł, nie prognoza.

## Definicje (wersja `ict-core-1`; definicje ICT nie są uniwersalne, parametry w każdym wyniku)
- **FVG bullish:** `low(C) > high(A)`, zakres `[high A, low C]`; bearish odwrotnie; równość granic ≠ luka. Status: fresh → touched (wejście w strefę) → mitigated (pełne wypełnienie knotem) / invalidated (zamknięcie za daleką krawędzią).
- **Swing:** pivot z k=2 świecami po obu stronach, **potwierdzony dopiero po k świecach**.
- **BOS:** zamknięcie poza potwierdzonym swingiem; każdy swing łamany raz. **Sweep:** knot poza poziom, zamknięcie po właściwej stronie.
- **Sesja:** 08:00–10:00 `Europe/Warsaw` liczona przez `Intl` (DST bez stałego przesunięcia UTC).

## Tryb DEMO
Seria 400 świec M15 z seedu (`mulberry32`), stały koniec (2026-01-05 10:00 UTC). To **nie jest rynek**: reżimy dryfu i losowe impulsy. Służy do pokazania mechaniki; wyników z niej nie wolno interpretować inwestycyjnie. Świece mają `source: demo-synthetic`, `v: null`.

## Uruchomienie
Bez builda: otwórz `index.html` (albo `python3 -m http.server`, albo istniejący deployment Pages). Aplikacja: dok → „Trading AI” (Biblioteka → „Trading AI”) albo polecenie „otwórz trading”.
Testy: `npm test` · `npm run typecheck` · `python3 -I tests/e2e/trading_e2e.py` (wymaga `pip install playwright && playwright install chromium`) · `node tests/e2e/smoke.js file://$PWD` (po `npm i --no-save playwright`).

## Migracje i rollback
Brak migracji i brak zmian w danych użytkownika (`localStorage` nietknięty). Rollback: `git revert` commitu albo usunięcie branchu; po rollbacku uruchom `node bridge/export-tools.js && node tools/gen-spec.js`, jeśli odwracasz tylko część plików.

## Koszty i ograniczenia
Koszt uruchomieniowy: 0 (kod kliencki, bez API). Brak LLM ⇒ brak kosztu tokenów; limity kosztu z AI-01 nie mają zastosowania do czasu podłączenia modelu. Feed live i LLM wymagają osobnej decyzji i weryfikacji licencji/cen.

## Bezpieczeństwo
Wszystkie teksty z silnika trafiają do DOM przez `textContent`/`esc` (nie jako HTML). Brak sekretów, brak połączeń sieciowych w module. Nie składa zleceń i nie ma takiej ścieżki w kodzie.
