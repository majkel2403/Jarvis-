# CHANGELOG — Trading AI

## [Unreleased] — feat/trading-ai-v3
### Dodano
- Aplikacja **Trading AI** (okno Jarvis OS): wykres świecowy EURUSD M15 (DEMO), warstwy FVG/Swing/BOS/Sweep, panel Dowody/Scenariusze/Warunki/Czat, replay z asOf, eksport analizy do JSON.
- Silnik deterministyczny (`js/trading-engine.js`): walidacja świec, FVG, swing, BOS, sweep, sesja w strefie czasowej, walidacja dowodów, checklist playbooka, hash snapshotu.
- Adapter danych (`js/trading-data.js`) z jawnym trybem DEMO; live oznaczony BLOCKED.
- Polecenie „otwórz trading” (`open_app`), wpis w Bibliotece aplikacji, cache offline.
- 14 testów jednostkowych, skrypt e2e (Chromium), dokumentacja w `docs/trading-ai/`.
### Zmieniono
- `js/commands.js`: `trading` w `APP_IDS`/`APP_NAMES`/aliasach; regeneracja `bridge/tools.json` i `docs/spec/katalog-polecen.*`.
### Nie zmieniono
- Dane użytkownika, ustawienia, istniejące aplikacje, most, Hermes. 377 istniejących testów dalej PASS.
