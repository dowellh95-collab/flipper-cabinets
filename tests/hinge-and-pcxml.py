#!/usr/bin/env python3
"""Playwright: hinge side on single-door cabinets, cart/checkout/confirmation, and the Premium Choice XML download.
Run from /tmp with the site served on 127.0.0.1:8777 (python3 -m http.server 8777 in the repo)."""
import re
import xml.etree.ElementTree as ET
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


def main():
    SHOT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))

        # single-door cabinet: hinge is required
        page.goto(BASE + "/product.html?sku=B12&style=liberty-shaker-white", wait_until="networkidle")
        ok(page.locator(".hinge-box").count() == 1, "B12 shows hinge selector")
        page.click("#add")
        ok(page.locator(".hinge-box.err").count() == 1, "adding without hinge is blocked with an error")
        ok(page.evaluate("JSON.parse(localStorage.getItem('fc_cart')||'[]').length") == 0 if page.evaluate("!!localStorage.getItem('fc_cart')") else True, "nothing added to cart")
        page.click('[data-hinge="L"]'); page.fill("#qty", "2"); page.dispatch_event("#qty", "input"); page.click("#add")
        page.click('[data-hinge="R"]'); page.fill("#qty", "1"); page.dispatch_event("#qty", "input"); page.click("#add")
        page.screenshot(path=str(SHOT / "hinge-product.png"))

        # two-door + drawer base + accessory: no hinge selector
        for sku in ("B30", "3DB18", "BF3"):
            page.goto(BASE + f"/product.html?sku={sku}&style=liberty-shaker-white", wait_until="networkidle")
            ok(page.locator(".hinge-box").count() == 0, f"{sku} has no hinge selector")
            page.click("#add")

        # a kit adds single-door cabinets without a hinge, which must be fixed in the cart
        page.goto(BASE + "/cart.html", wait_until="networkidle")
        lines = page.locator(".line")
        ok(lines.count() == 5, f"cart has 5 lines (B12 L, B12 R, B30, 3DB18, BF3): {lines.count()}")
        ok(page.locator(".hinge-row").count() == 2, "two hinge rows (B12 L and B12 R)")
        page.screenshot(path=str(SHOT / "hinge-cart.png"))

        # go to checkout and place an order
        page.goto(BASE + "/checkout.html", wait_until="networkidle")
        page.fill("#c-name", "Jordan Rivera"); page.fill("#c-email", "jordan@example.com"); page.fill("#c-phone", "8645550142")
        page.fill("#a-street", "123 Sample St"); page.fill("#a-city", "Greenville"); page.select_option("#a-state", "SC"); page.fill("#a-zip", "29601")
        page.check("#a-ack")
        ok("hinge" in page.locator(".summary").inner_text().lower(), "checkout summary shows hinge")
        page.click("#place")
        page.wait_for_url(re.compile("order-confirmation"))
        page.wait_for_selector(".order-sheet")
        txt = page.locator(".order-sheet").inner_text()
        ok("B12 - 2 - Hinge: L" in txt and "B12 - 1 - Hinge: R" in txt, "order sheet lists B12 - 2 - Hinge: L and B12 - 1 - Hinge: R")
        ok("[Hinge: Left]" in page.locator("table.tbl").inner_text(), "confirmation table shows hinge")
        page.screenshot(path=str(SHOT / "pcxml-confirmation.png"), full_page=True)
        with page.expect_download() as dl:
            page.click("[data-xml='0']")
        path = Path("/tmp/pcxml-test-download.xml"); dl.value.save_as(path)
        xml = path.read_bytes().decode()
        root = ET.fromstring(xml.encode())
        skus = [e.findtext("sku") for e in root.iter("ItemInfo")]
        ok(skus == ["B12", "B30", "3DB18", "BF3"], f"XML items (B12 L+R merged into one line): {skus}")
        b12 = [e for e in root.iter("ItemInfo") if e.findtext("sku") == "B12"][0]
        ok(b12.findtext("qty") == "3.0", "merged B12 qty is 3.0")
        ok(all((e.text or "") == "" for e in root.iter("hinge")), "XML <hinge> elements are all empty")
        ok(not re.search(r"hinge[: ]*(left|right|L\b|R\b)", xml, re.I) or "Salices" in xml, "no hinge side anywhere in XML")
        dstyle = [o for o in root.iter("option") if o.findtext("name") == "Door Style"][0]
        ok(dstyle.findtext("factoryCode") == "LSW", "door style factoryCode LSW")
        ok("\r\n" in xml, "CRLF line endings")
        # kit lines have no hinge yet: cart asks for it, checkout is blocked until it is set
        page.evaluate("localStorage.clear()")
        page.goto(BASE + "/kits.html", wait_until="networkidle")
        page.click("[data-addkit]")
        page.goto(BASE + "/checkout.html", wait_until="networkidle")
        ok("hinge sides" in page.locator("#checkout-root").inner_text().lower(), "checkout blocked while kit hinge sides are unset")
        page.goto(BASE + "/cart.html", wait_until="networkidle")
        n = page.locator(".hinge-row.missing").count()
        ok(n >= 1, f"cart flags {n} kit lines missing a hinge side")
        while page.locator(".hinge-row.missing").count():
            page.locator(".hinge-row.missing [data-hinge='R']").first.click()
        page.screenshot(path=str(SHOT / "hinge-cart-kit.png"))
        page.goto(BASE + "/checkout.html", wait_until="networkidle")
        ok(page.locator("#co").count() == 1, "checkout opens once all hinge sides are set")
        ok(not errs, f"no page errors {errs}")
        b.close()
    print("FAILED" if failed else "ALL PASSED")
    raise SystemExit(1 if failed else 0)


main()
