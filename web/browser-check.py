"""Read-only local Chromium contract; public artwork only, no network beyond loopback."""
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT = Path("web-browser-evidence")
OUT.mkdir(exist_ok=True)
BASE = "http://127.0.0.1:8777"
with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, width, height in [("desktop", 1440, 900), ("mobile", 390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(BASE + "/") else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        assert page.goto(BASE + "/").status == 200
        page.locator("img").first.wait_for()
        assert page.evaluate("Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)")
        assert page.evaluate("document.documentElement.scrollWidth===innerWidth")
        assert page.evaluate("getComputedStyle(document.documentElement).scrollBehavior") == "auto"
        art = page.locator("#home .art")
        assert art.evaluate("el => el.getAnimations().length") == 0
        page.emulate_media(reduced_motion="no-preference")
        assert art.evaluate("""el => {
            const animations = el.getAnimations();
            if (animations.length !== 1) return false;
            const motion = animations[0];
            const end = motion.effect.getComputedTiming().endTime;
            if (!(end > 0 && end <= 5000)) return false;
            motion.finish();
            return getComputedStyle(el).transform === 'none';
        }""")
        page.emulate_media(reduced_motion="reduce")
        assert page.evaluate("document.getAnimations().length") == 0
        if name == "mobile":
            bounds = page.get_by_role("link", name="Explore capabilities").bounding_box()
            assert bounds and bounds["y"] + bounds["height"] <= height, bounds
        page.screenshot(path=str(OUT / f"{name}-home.png"))
        page.keyboard.press("Tab")
        assert page.locator(":focus").inner_text() == "Skip to content"
        page.get_by_role("link", name="Explore capabilities").click()
        assert page.evaluate("window.scrollY") > 100
        page.get_by_text("Can Aegis execute remediation?").click()
        assert page.locator("details[open]").count() == 1
        assert page.goto(BASE + "/welcome").status == 200
        assert page.evaluate("document.documentElement.scrollWidth===innerWidth")
        page.screenshot(path=str(OUT / f"{name}-welcome.png"))
        page.get_by_role("link", name="Request invitation").click()
        with page.expect_download() as download:
            page.get_by_role("link", name="Download invitation request").click()
        assert download.value.suggested_filename == "aegis-invitation-request.txt"
        assert page.goto(BASE + "/login").status == 200
        with page.expect_navigation() as nav:
            page.get_by_role("link", name="Check workspace").click()
        assert nav.value.status == 503
        assert page.get_by_role("heading", name="Workspace locked").is_visible()
        assert not errors, errors
        print(f"{name} {width}x{height}: artwork, no overflow, reduced motion, keyboard, scroll, disclosure, invite and locked workspace PASS")
        page.close()
    browser.close()
