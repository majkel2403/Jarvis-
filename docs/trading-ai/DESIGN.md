# DESIGN — Trading AI

Tokeny z PDF V3 (UX-03), zakres `.trd` w `css/jarvis.css`: bg `#050A12`, surface `#0B1421`, elevated `#121F2C`, border `#243448`, text `#E8F0FA`, muted `#9CAFC3`, accent `#35DBFF`, positive `#B8FF54`, warning `#FFA34A`, negative `#FF647C`. Okno aplikacji dziedziczy ramę HUD z Jarvis OS; wnętrze terminala jest płaskie i ciemne, żeby wykres był czytelny.

## Układ
- **Desktop (≥640 px szerokości okna):** pasek górny → pasek narzędzi (warstwy, replay) → siatka `wykres | panel` (panel `clamp(320px, 34%, 440px)`) → stopka (feed, walidacja, eksport).
- **Wąski (<640 px):** wykres ~44% wysokości, panel pod nim; cele dotyku ≥44×44 px; stopka z odstępem na pływający przycisk czatu i safe-area.
- Przełączanie przez `ResizeObserver` na kontenerze okna (działa też po zmianie rozmiaru okna).

## Stany
Loading (skeleton), empty, error + „Spróbuj ponownie”, BLOCKED (feed live), replay (badge z tekstem i ikoną ⏪, nie samym kolorem), brak danych (insufficient_data). Nie ma wskaźników fałszywej aktywności: badge zawsze mówi DEMO albo REPLAY.

## Ruch
Karty: `opacity/transform` 200 ms. Wykres nie animuje świec. `prefers-reduced-motion` wyłącza animacje i przejścia.

## Interakcje wykresu
Przeciąganie = przesuwanie; kółko/pinch = zoom; crosshair po najechaniu (mysz) lub przytrzymaniu 380 ms (dotyk); klawiatura po fokusie na wykresie: ←/→ przesuwanie, +/- zoom, Esc zdejmuje zaznaczenie. Kliknięcie „Pokaż na wykresie” centruje świece dowodu i rysuje ramkę zakresu.

## Dostępność (stan faktyczny)
Zrobione: `role=tablist/tab`, `aria-pressed` na warstwach i play, `aria-label` na przyciskach i płótnie (opis aktualizowany), widoczny focus. Niezrobione/niezweryfikowane: VoiceOver, pełny test kontrastu WCAG, tryb prosty.

## Decyzje
- Własny canvas zamiast Lightweight Charts: CSP `script-src 'self'` + brak builda; unikamy też pytania o licencję biblioteki. Koszt: mniej funkcji (brak rysowania ręcznego).
- Okno jako aplikacja Jarvis OS (nie osobna strona): zachowuje istniejący produkt i wejście głosowe/tekstowe („otwórz trading”).
