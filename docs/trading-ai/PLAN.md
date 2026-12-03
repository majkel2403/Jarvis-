# PLAN — macierz wymagań (ID z PDF V3)

Statusy: **PASS** = spełnione wg opisu i zweryfikowane dowodem · **PARTIAL** = działa część, lista braków obok · **BLOCKED** = wymaga decyzji/dostępu · **TODO** = nie zaczęte. Dowody: `TEST_REPORT.md`.

| ID | Pri | Wymaganie (skrót) | Status | Co jest / czego brak |
|---|---|---|---|---|
| FOUNDATION | P0 | audyt, branch, baseline, artefakty | **PASS** | `AUDIT.md`, branch `feat/trading-ai-v3`, baseline 377/377 |
| UX-01 | P0 | terminal desktop | **PARTIAL** | Jest: pasek (instrument, status feedu, zegar strefy, model), wykres z warstwami, panel dowodów/scenariuszy/warunków/czatu, stopka. Brak: lewa szyna (skaner/dziennik/ryzyko), dolny drawer zdarzeń, regulowana szerokość panelu, cofanie rysunków, przypinanie analiz |
| UX-02 | P0 | mobilny terminal i a11y | **PARTIAL** | Jest: układ wąski (wykres u góry, panel pod spodem), cele dotyku ≥44 px, pan/pinch/crosshair po przytrzymaniu, `aria-label`, statusy tekstem, `prefers-reduced-motion`. Brak: dolna nawigacja Wykres/AI/Dziennik/Ryzyko, czat jako bottom sheet, test VoiceOver, test na prawdziwym iOS Safari |
| UX-03 | P0 | system wizualny | **PARTIAL** | Tokeny z PDF w `.trd` (kolory, siatka 4/8, radius 8–12, ruch 120–250 ms, liczby tabularne). Komponenty: Button, Select, Tabs, EvidenceCard, ScenarioCard, FeedStatus, EmptyState, Skeleton. Brak: Tooltip, Drawer, Dialog, RiskMeter, Toast |
| DATA-01 | P0 | adapter + integralność | **PARTIAL** | `getCandles/getMarketStatus/subscribeQuotes`, walidacja OHLC/sort/duplikaty/luki bez interpolacji, DEMO jawnie oznaczone. **BLOCKED:** feed live i licencja; brak reconnect/cache (nie ma feedu) |
| AI-01 | P0 | czat + dowody | **PARTIAL** | Kontrakt odpowiedzi (summary, evidence[], scenarios[], missingData[], model, createdAt, status), walidacja `candleIds` i lookahead, czat oparty o reguły, „brak danych zamiast zgadywania”, eksport JSON. **BLOCKED:** LLM i `POST /api/analysis` (brak serwera/klucza). Brak: streaming, przerwanie/ponowienie, limit kosztu, feedback |
| ARCH-01 | P0 | architektura/bezpieczeństwo | **BLOCKED** | Brak backendu → brak RLS, rate limitów, migracji. Moduł jest czysto kliencki, nie zapisuje danych prywatnych. Wymaga decyzji o backendzie (patrz „Decyzje”) |
| QA-01 | P0 | testy i wdrożenie | **PARTIAL** | Unit + e2e Chromium (desktop, mobile-emulacja). Brak: iOS Safari, 768×1024, pomiary LCP/INP/CLS, preview deployment, staging |
| ICT-01 | P1 | silnik ICT/SMC | **PARTIAL** | FVG (bull/bear, statusy), swing (k, potwierdzenie), BOS, sweep, sesja w strefie czasowej. Brak: OB, equal highs/lows, premium/discount, MSS/CHoCH |
| STR-01 | P1 | Judas Swing, playbooki | **PARTIAL** | Checklist 8 warunków (spełnione/niespełnione/nieznane), parametry i wersja w wyniku. Brak: maszyna stanów WAIT_SESSION→…, edytowalne wersjonowane playbooki, szablon SL/TP |
| EVAL-01 | P1 | scenariusze i ocena | **TODO** | Scenariusze mają `asOf`, `snapshotHash`, `strategyVersion`, ale nie są zapisywane ani rozliczane |
| RISK-01 | P1 | Prop Firm Guardian | **TODO** | — |
| MEM-01 | P1 | pamięć i dziennik | **TODO** | — |
| BT-01 | P2 | replay i backtest | **PARTIAL** | Replay: wirtualny zegar (asOf), play/pauza/krok/prędkość/reset; detektory i czat widzą tylko świece ≤ asOf. Brak: symulator, koszty, walk-forward |
| AG-01 | P2 | agenci, skaner, alerty, głos | **TODO** | — |
| PROD-01 | P2 | benchmark | **TODO** | Eksperyment 20 snapshotów nie wykonany |

## Zależności i kolejność dalszych etapów
1. **Decyzja o backendzie** (odblokowuje ARCH-01, AI-01 LLM, EVAL-01 worker, MEM-01, RISK-01 z RLS). Opcje: (a) Supabase + Edge Functions (są podłączone konektory Supabase/Vercel — nic nie utworzono bez zgody), (b) istniejący most Pythona `bridge/` jako lokalny backend, (c) zostać lokalnie w IndexedDB bez konta.
2. Feed danych: wybór dostawcy + weryfikacja licencji → odblokowuje live w DATA-01.
3. P1: maszyna stanów playbooka → scenariusze zapisywane z niezmiennością → rozliczanie (EVAL-01).
4. P1: dziennik CSV + ryzyko (czyste funkcje, testowalne bez backendu).
5. P2: symulator backtestu na tym samym silniku.
