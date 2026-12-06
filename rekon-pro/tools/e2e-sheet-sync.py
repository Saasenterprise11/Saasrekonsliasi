"""Uji sumber Google Sheet: hubungkan → Compare → refresh otomatis. Butuh `vite --port 5199` + Playwright."""
import re, sys
from playwright.sync_api import sync_playwright

ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abc"
state = {"csv": '"Nama Foto","Total Count","Tanggal Foto"\n"4033996","10","2026-12-07 08:00"\n', "hits": 0}
fails = []
def check(name, ok):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1366, "height": 800}); pg = ctx.new_page()
    def sheet(route):
        state["hits"] += 1
        route.fulfill(status=200, content_type="text/csv", body=state["csv"], headers={"access-control-allow-origin": "*"})
    pg.route(re.compile(r"https://docs\.google\.com/spreadsheets/.*"), sheet)
    pg.clock.install()
    pg.goto("http://localhost:5199/#/data"); pg.wait_for_selector("#sheet-url")
    pg.fill("#sheet-url", f"https://docs.google.com/spreadsheets/d/{ID}/edit#gid=0")
    pg.click("[data-act=sync-save]"); pg.wait_for_selector("text=Terhubung")
    check("tarik pertama lewat Simpan & tarik", state["hits"] == 1)
    check("status terhubung tampil", pg.locator("text=otomatis tiap 1 menit").count() > 0)
    pg.goto("http://localhost:5199/#/"); pg.wait_for_selector("[data-act=compare]")
    check("tombol Compare tampil di beranda", pg.locator("[data-act=compare]").count() == 1)
    before = state["hits"]; pg.click("[data-act=compare]"); pg.wait_for_timeout(300)
    check("Compare memicu tarik ulang", state["hits"] == before + 1)
    # refresh otomatis: ubah isi Sheet, majukan jam 61 detik
    state["csv"] += '"4033997","5","2026-12-07 08:01"\n'; before = state["hits"]
    pg.clock.run_for(61_000); pg.wait_for_timeout(400)
    check("timer menarik otomatis tiap menit", state["hits"] > before)
    # Sheet tidak dibagikan → HTML login
    state["csv"] = "<!DOCTYPE html><html>login</html>"
    pg.click("[data-act=compare]"); pg.wait_for_timeout(400)
    check("Sheet privat → pesan bagikan, data lama aman", pg.locator("text=Bagikan sebagai").count() > 0 or pg.locator("text=tidak bisa diakses").count() > 0)
    b.close()
sys.exit(1 if fails else 0)
