"""E2E Trading AI (Chromium, desktop 1440x900 + mobile 390x844 z dotykiem). Uruchom: python3 -I tests/e2e/trading_e2e.py
Wymaga: pip install playwright && playwright install chromium. Strona otwierana z pliku (bez serwera). Screenshoty: docs/trading-ai/screenshots/."""
import sys, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'docs' / 'trading-ai' / 'screenshots'; SHOTS.mkdir(parents=True, exist_ok=True)
from playwright.sync_api import sync_playwright
URL = (ROOT / 'index.html').as_uri()
out = {}
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp in (('desktop', dict(width=1440, height=900)), ('mobile', dict(width=390, height=844))):
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if name == 'mobile' else 1, has_touch=(name == 'mobile'), is_mobile=(name == 'mobile'))
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append('console.error: ' + m.text) if m.type == 'error' else None)
        pg.add_init_script("localStorage.setItem('jarvis-os:v2', JSON.stringify({settings:{hermesOn:false,skipBoot:true,speech:false,sound:false},ui:{onboarded:true,tourDone:true}}))")
        pg.goto(URL); pg.wait_for_timeout(2500)
        try:
            pg.click('#bootEnter', timeout=3000)
        except Exception:
            pass
        pg.wait_for_timeout(800)
        ok = pg.evaluate("() => !!(window.J && J.apps.trading && J.wm.open('trading'))")
        pg.wait_for_timeout(1200)
        out[name] = {'opened': ok, 'trd': pg.locator('.trd').count(), 'state': pg.locator('.trd').first.get_attribute('data-state') if pg.locator('.trd').count() else None}
        if pg.locator('.trd').count():
            out[name]['badge'] = pg.locator('#tBadge').inner_text()
            out[name]['evidence_cards'] = pg.locator('.trd-card').count()
            out[name]['narrow'] = pg.evaluate("() => document.querySelector('.trd').classList.contains('narrow')")
            out[name]['hscroll'] = pg.evaluate("() => document.documentElement.scrollWidth > innerWidth")
            pg.screenshot(path=str(SHOTS / f'{name}-1-terminal.jpg'))
            # click first evidence -> chart highlight + overlay text
            btn = pg.locator('.trd-card button').first
            if btn.count():
                btn.click(); pg.wait_for_timeout(300)
                out[name]['overlay_after_evidence_click'] = pg.locator('#tOvl').inner_text()
                pg.screenshot(path=str(SHOTS / f'{name}-2-evidence.jpg'))
            for tab in ('sc', 'ck', 'ch'):
                pg.locator(f'.trd-tabs [data-tab={tab}]').click(); pg.wait_for_timeout(250)
            # chat: chip + free text
            pg.locator('.trd-chip', has_text='Jaki jest scenariusz').click(); pg.wait_for_timeout(250)
            pg.fill('.trd-in', 'jaka będzie cena jutro?'); pg.press('.trd-in', 'Enter'); pg.wait_for_timeout(250)
            out[name]['chat_msgs'] = pg.locator('.trd-msg').count()
            out[name]['chat_last'] = pg.locator('.trd-msg.ai').last.inner_text()[:140]
            pg.screenshot(path=str(SHOTS / f'{name}-3-chat.jpg'))
            # replay: step back x3 and check asOf moves + badge REPLAY, then reset
            before = pg.locator('#tClock').inner_text()
            for _ in range(3): pg.click('#rBack')
            out[name]['replay_badge'] = pg.locator('#tBadge').inner_text()
            out[name]['asof_moved'] = before != pg.locator('#tClock').inner_text()
            pg.locator('.trd-tabs [data-tab=ev]').click(); pg.wait_for_timeout(200)
            pg.screenshot(path=str(SHOTS / f'{name}-4-replay.jpg'))
            pg.click('#rReset'); out[name]['reset_badge'] = pg.locator('#tBadge').inner_text()
            # layer toggle
            pg.locator('.trd-chip', has_text='FVG').click(); out[name]['fvg_pressed'] = pg.locator('.trd-chip', has_text='FVG').get_attribute('aria-pressed')
            # keyboard: focus canvas, pan, zoom
            pg.focus('#tCanvas'); pg.keyboard.press('ArrowLeft'); pg.keyboard.press('+')
            # live BLOCKED path
            pg.evaluate("() => { J.trade.adapter.source = 'live'; }")
            out[name]['touch_min_px'] = pg.evaluate("() => { const r=[...document.querySelectorAll('.trd .trd-b,.trd .trd-chip,.trd-tabs button')].map(e=>{const b=e.getBoundingClientRect();return Math.min(b.width,b.height)}); return Math.round(Math.min(...r)) }")
        out[name]['errors'] = errs
        ctx.close()
    b.close()
print(json.dumps(out, indent=1, ensure_ascii=False))
