#!/usr/bin/env python3
"""Playwright: flat $250 freight, SC/NC/GA-only checkout, and job site delivery +$370.
Run from /tmp with the site served on 127.0.0.1:8777 (python3 -m http.server 8777 in the repo)."""
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8777"
SHOT = Path("/workspace/flipper-cabinets-shots")
failed = 0


def ok(cond, msg):
    global failed
    if cond:
        print("OK:", msg)
    else:
        failed += 1
        print("FAIL:", msg)


def money(n):
    return f"${n:,.2f}"


def main():
    SHOT.mkdir(exist_ok=True)
    cfg = json.loads(Path("/workspace/flipper-cabinets/data/config.json").read_text())
    freight = cfg["freight"]["freightPrice"]
    jobsite = cfg["freight"]["jobSiteDeliveryPrice"]
    ok(freight == 250, f"config freightPrice is 250 (got {freight})")
    ok(jobsite == 370, f"config jobSiteDeliveryPrice is 370 (got {jobsite})")
    ok(cfg["freight"]["allowedStates"] == ["SC", "NC", "GA"], "allowedStates are SC, NC, GA")
    ok("tiers" not in cfg["freight"] and "quoteAboveLbs" not in cfg["freight"], "placeholder weight tiers removed")
    ok(cfg["leadTimes"]["rta"] == "Usually ships in 2-3 weeks, depending on order", "lead time copy unchanged")

    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))

        page.goto(BASE + "/index.html", wait_until="networkidle")
        ok("Serving the Carolinas & Georgia" in page.inner_text("body"), "home mentions Serving the Carolinas & Georgia")

        page.goto(BASE + "/why-us.html", wait_until="networkidle")
        body = page.inner_text("body")
        ok("Serving the Carolinas & Georgia" in body, "Why Us mentions Serving the Carolinas & Georgia")
        ok("We currently ship to South Carolina, North Carolina and Georgia" in body, "Why Us has the ship-area message")
        ok("placeholder" not in body.lower() or "placeholder policy" not in body.lower(), "Why Us has no placeholder freight rates")
        # freight placeholder should be gone; policy placeholders live on FAQ, not Why Us
        ok("placeholder rates" not in body.lower(), "Why Us does not say placeholder rates")
        ok("nationwide" not in body.lower(), "Why Us no longer says nationwide")

        page.goto(BASE + "/faq.html", wait_until="networkidle")
        page.evaluate("() => document.querySelectorAll('details').forEach(d => d.open = true)")
        faq = page.inner_text("body")
        ok("We currently ship to South Carolina, North Carolina and Georgia" in faq, "FAQ has the ship-area message")
        ok("$250" in faq, "FAQ mentions $250 freight")
        ok("$370" in faq, "FAQ mentions $370 job site delivery")
        ok("placeholder rates" not in faq.lower(), "FAQ has no placeholder rates")

        # Two-door base: no hinge required
        page.goto(BASE + "/product.html?sku=B30&style=liberty-shaker-white", wait_until="networkidle")
        page.evaluate("localStorage.clear()")
        page.reload(wait_until="networkidle")
        page.click("#add")

        page.goto(BASE + "/cart.html", wait_until="networkidle")
        cart = page.locator(".summary").inner_text()
        ok("$250.00" in cart, f"cart freight shows $250.00: {cart!r}")
        ok("We currently ship to South Carolina, North Carolina and Georgia" in page.inner_text("body"), "cart has ship-area message")
        ok("tier" not in cart.lower() and "placeholder" not in cart.lower(), "cart has no weight-tier or placeholder freight")

        page.goto(BASE + "/checkout.html", wait_until="networkidle")
        values = page.evaluate("() => Array.from(document.querySelectorAll('#a-state option')).map(o => o.value)")
        ok(values[0] == "" and set(values[1:]) == {"SC", "NC", "GA"}, f"state dropdown is limited to SC, NC, GA: {values}")
        note = page.locator("#ship-area-note").inner_text().strip()
        ok(note == "We currently ship to South Carolina, North Carolina and Georgia", f"checkout ship note: {note!r}")
        ok(page.locator("#a-jobsite").count() == 1, "job site delivery checkbox is on checkout")
        ok("Job site delivery (+$370, crew must unload pallets)" in page.locator("label[for='a-jobsite'], #a-jobsite + span, label.check").nth(0).inner_text() or
           "Job site delivery (+$370, crew must unload pallets)" in page.inner_text("form"),
           "job site checkbox label includes +$370 and crew must unload pallets")

        # Freight is $250 before job site
        summary = page.locator(".summary").inner_text()
        ok("$250.00" in summary, f"checkout freight shows $250.00: {summary!r}")
        subtotal = page.evaluate("() => { const t = document.querySelector('#s-sub').textContent; return Number(t.replace(/[^0-9.]/g, '')); }")
        tot0 = page.evaluate("() => Number(document.querySelector('#s-tot').textContent.replace(/[^0-9.]/g, ''))")
        ok(abs(tot0 - (subtotal + freight)) < 0.011, f"total without job site is subtotal + $250 ({tot0} vs {subtotal}+{freight})")

        # Job site adds $370
        page.check("#a-jobsite")
        page.wait_for_timeout(100)
        js_row = page.locator("#s-js-row")
        ok(js_row.is_visible(), "job site row appears after checking the box")
        ok("$370.00" in js_row.inner_text(), f"job site row shows $370.00: {js_row.inner_text()!r}")
        tot1 = page.evaluate("() => Number(document.querySelector('#s-tot').textContent.replace(/[^0-9.]/g, ''))")
        ok(abs(tot1 - (subtotal + freight + jobsite)) < 0.011, f"total with job site is subtotal + $250 + $370 ({tot1} vs {subtotal}+{freight}+{jobsite})")
        ok(abs(tot1 - tot0 - jobsite) < 0.011, "checking job site increases the total by $370")

        # Fill an SC address with job site on, then screenshot
        page.fill("#c-name", "Jordan Rivera")
        page.fill("#c-email", "jordan@example.com")
        page.fill("#c-phone", "8645550142")
        page.fill("#a-street", "123 Sample St")
        page.fill("#a-city", "Greenville")
        page.select_option("#a-state", "SC")
        page.fill("#a-zip", "29601")
        page.check("#a-ack")
        page.add_style_tag(content=".site-header,.summary{position:static !important;}")
        page.screenshot(path=str(SHOT / "checkout-freight.png"), full_page=True)

        # A non-allowed state is blocked (even if forced onto the select)
        page.evaluate("""() => {
          const s = document.querySelector('#a-state');
          const o = document.createElement('option');
          o.value = 'FL'; o.textContent = 'Florida';
          s.appendChild(o); s.value = 'FL';
        }""")
        page.click("#place")
        page.wait_for_timeout(300)
        ok("order-confirmation" not in page.url, f"FL address did not go through (url={page.url})")
        err = page.locator("#co-err").inner_text() + " " + page.locator("#a-state").locator("xpath=../div[contains(@class,'err-msg')]").inner_text()
        ok("We currently ship to South Carolina, North Carolina and Georgia" in err, f"blocked state shows ship-area message: {err!r}")

        # SC address works
        page.select_option("#a-state", "SC")
        page.check("#a-jobsite")
        page.check("#a-ack")
        page.click("#place")
        page.wait_for_url(re.compile("order-confirmation"), timeout=8000)
        conf = page.inner_text("body")
        ok("Thanks" in conf and "demo order is confirmed" in conf.lower(), "SC checkout reaches the confirmation page")
        ok("$250.00" in conf, "confirmation shows $250 freight")
        ok("Job site delivery" in conf and "$370.00" in conf, "confirmation shows $370 job site delivery")
        ok("crew must unload pallets" in conf.lower(), "confirmation mentions crew must unload pallets")
        ok(not errs, f"no page errors: {errs}")

        b.close()

    if failed:
        raise SystemExit(f"{failed} check(s) failed")
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    main()
