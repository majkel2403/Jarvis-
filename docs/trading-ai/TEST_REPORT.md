# TEST_REPORT — 2026-12-03, branch `feat/trading-ai-v3`

Środowisko: Linux (kontener), Node 22.23, Python 3.13, Chromium przez Playwright. **Nie testowano na prawdziwym iOS Safari ani na fizycznym telefonie.**

| # | Komenda | Wynik | Dowód |
|---|---|---|---|
| 1 | `npm test` (baseline, przed zmianami) | **PASS** 377/377 | log |
| 2 | `npm test` (po zmianach) | **PASS** 391/391 (377 + 14 nowych) | log |
| 3 | `npm run typecheck` | **PASS** | brak błędów |
| 4 | `node --check js/*.js sw.js` | **PASS** | brak błędów składni |
| 5 | `node bridge/export-tools.js && node tools/gen-spec.js` | **PASS** | pliki wygenerowane i zatwierdzone (bramka CI „aktualne pliki”) |
| 6 | `node tests/e2e/smoke.js file://$PWD` (istniejący smoke repo) | **PASS** „smoke test przeszedł” | brak regresji w istniejącym zakresie |
| 7 | `python3 -I tests/e2e/trading_e2e.py` | **PASS** (desktop i mobile) | JSON z wynikami + `docs/trading-ai/screenshots/*.jpg` |
| — | pytest Pythona (`bridge`, Hermes) | **nie uruchamiano** | CI robi to na Windows; moje zmiany nie dotykają Pythona |
| — | LCP/INP/CLS | **nie mierzono** | wymaga realnego urządzenia i RUM |
| — | iOS Safari, VoiceOver, 768×1024 | **nie testowano** | — |
| — | preview deployment | **nie wykonano** | deploy Pages idzie z `main`; brak zgody/URL |

## Testy jednostkowe (nowe, `tests/unit/trading-engine.test.js`)
Walidacja świec (OHLC, duplikaty, sortowanie, luki bez interpolacji); `visible` (niezamknięta świeca, granica asOf); FVG bull/bear i równość granic, `minSize`, statusy fresh/touched/mitigated/invalidated; swing potwierdzany po k świecach; BOS i sweep; **no-lookahead** (dodanie przyszłych świec nie zmienia wyniku — porównanie JSON); determinizm `analyze`; kontrakt AI-01 i obowiązkowy scenariusz przeciwny; `insufficient_data`; odrzucanie dowodów (nieistniejące `candleIds`, lookahead, brak zakresu); sesja 08:00–10:00 w zimie i w lecie (DST); adapter DEMO i **BLOCKED** dla live; determinizm serii demo.

## E2E w przeglądarce (rzeczywiste interakcje, Chromium)
Dla 1440×900 i 390×844 (dotyk, `is_mobile`): otwarcie aplikacji przez `J.wm.open`; stan `ready`; badge DEMO; 6 kart dowodów; klik „Pokaż na wykresie” → zaznaczenie na wykresie; zakładki Scenariusze/Warunki/Czat; chip czatu i pytanie swobodne (odpowiedź „nie odpowiem z domysłu… BLOCKED”); replay ◀ ×3 (zegar asOf się cofa, badge REPLAY), reset; przełącznik warstwy FVG; klawiatura na wykresie; brak poziomego scrolla strony; najmniejszy cel dotyku 44 px (mobile) / 28 px (desktop, mysz). Zero `pageerror`.
Błędy konsoli `Failed to load resource` pochodzą z istniejących usług (brak `config.local.js`, CoinGecko/Binance i most lokalny niedostępne w piaskownicy) — nie z modułu Trading.

## Znalezione i naprawione podczas testów
- etykieta wersji reguły „vict-core-1” (doklejone „v”);
- karta Czat na wąskim ekranie: ściskany log, chipsy nachodzące na pole wpisywania, brak przewijania do nowej odpowiedzi;
- stopka kolidowała z pływającym przyciskiem czatu.

## Znane luki testowe
Gesty dotykowe (pinch, długie przytrzymanie) zaimplementowane, ale zweryfikowane tylko emulacją dotyku, nie na urządzeniu. Brak testów integracyjnych adaptera z prawdziwym feedem (feed BLOCKED).

## Screenshoty
`docs/trading-ai/screenshots/`: `desktop-1-terminal`, `desktop-2-evidence`, `desktop-3-chat`, `desktop-4-replay`, `mobile-1-terminal`, `mobile-3-chat`, `mobile-4-replay`.
