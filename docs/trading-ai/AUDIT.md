# AUDIT — stan repo przed zmianami (2026-12-03)

**Repo:** `majkel2403/jarvis-` (branch bazowy `main`, commit `1109442`). Praca na branchu `feat/trading-ai-v3`.
**Ważne:** PDF V3 opisuje „JARVIS Trading AI”, a repo to **Jarvis OS** — pulpit HUD w przeglądarce. Modułu tradingowego (wykres świecowy, silnik ICT) w repo nie było. Był tylko „Monitor rynku” (krypto: Binance WS + CoinGecko) i plan „Trading tab, read-only” w pamięci projektu.

## Stos (zweryfikowany w kodzie)
- Czysty HTML/CSS/JS PWA, **bez builda**; skrypty ładowane z `index.html` po kolei (`js/*.js`, ~10,7 tys. linii), `sw.js` (cache shell), `manifest.webmanifest`.
- Stan: `localStorage` (`jarvis-os:v2`), globalna przestrzeń nazw `J`. Okna aplikacji: `J.apps.<id>` + `J.wm.open(id)`.
- Warstwa poleceń: `registry` (≈150 narzędzi, jedno źródło prawdy), pliki generowane `bridge/tools.json` i `docs/spec/*` (CI sprawdza aktualność).
- Most Pythona `bridge/` + Hermes (`hermes/`), agenci, workflow — poza zakresem tej zmiany.
- Testy: `node --test tests/unit/*.test.js`, `tsc --noEmit` (tylko typecheck IDE, `checkJs:false`), smoke Playwright `tests/e2e/smoke.js`, pytest dla Pythona.
- CI: `.github/workflows/ci.yml` (składnia, unit, tsc, spójność plików generowanych, e2e Chromium, pytest na Windows), `pages.yml` (GitHub Pages z `main`).
- CSP: `script-src 'self'` — żadnych skryptów inline ani zewnętrznych bibliotek (wpływ: wykres rysowany własnym canvasem, Lightweight Charts nie użyty).
- Brak: backendu HTTP, bazy SQL, auth użytkowników, Next.js, Vercel, Supabase w repo.

## Baseline przed zmianami
| Kontrola | Wynik |
|---|---|
| `npm test` | 377 / 377 PASS |
| `npm run typecheck` | PASS (bez błędów) |
| smoke e2e | nie uruchamiany przed zmianami; uruchomiony po zmianach: PASS |

## Istniejące funkcje do zachowania
Czat/Jarvis, notatnik, harmonogram, monitor rynku (krypto), pogoda, kalkulator, minutnik, pliki, ustawienia, Process Log, rutyny, widgety, Hermes/Jev, most. Po zmianach: 377 starych testów dalej PASS, smoke PASS.

## Decyzje wynikające z audytu
1. **Nie przepisywać stosu na Next.js/Supabase/Vercel** (PDF: „propozycja, jeśli zgodne z repo”). Najmniej ryzykowna zgodna zmiana: nowy moduł w istniejącym stosie.
2. Silnik reguł jako **czyste funkcje** w osobnym pliku → testowalny w Node bez DOM.
3. Brak backendu ⇒ `POST /api/analysis`, RLS i izolacja kont **nie mają gdzie żyć** → oznaczone BLOCKED/NOT STARTED, nie symulowane.
4. Brak licencjonowanego feedu EURUSD ⇒ wyłącznie tryb DEMO, live = BLOCKED.
