"""Regresi: ketuk baris setelah mengetik di pencarian harus langsung membuka detail; catatan cepat mengisi textarea.
Jalankan: npx vite --port 5199 & python3 tools/e2e-regression.py"""
from playwright.sync_api import sync_playwright
U="http://127.0.0.1:5199/"
with sync_playwright() as p:
    b=p.chromium.launch(); bad=0
    for n,w,h,m in [("phone",390,844,True),("tablet",820,1180,False),("phone-land",844,390,True),("desktop",1366,820,False)]:
        c=b.new_context(viewport={"width":w,"height":h},has_touch=n!="desktop",is_mobile=m); pg=c.new_page(); errs=[]
        pg.on("pageerror",lambda e: errs.append(str(e)))
        pg.goto(U+"#/data"); pg.click("text=Muat data contoh"); pg.goto(U+"#/"); pg.wait_for_selector("#q")
        pg.fill("#q","4033"); pg.wait_for_timeout(300)
        pg.locator("[data-act=open]:visible").first.click(); pg.wait_for_timeout(400)
        opened=pg.evaluate("document.querySelector('#drawer').classList.contains('on')")
        pg.select_option("select[data-chg=quicknote]",label="Foto diulang"); pg.select_option("select[data-chg=quicknote]",label="Voucher dikoreksi")
        note=pg.input_value("#note"); ovf=pg.evaluate("document.documentElement.scrollWidth>innerWidth")
        ok=opened and note=="Foto diulang; Voucher dikoreksi" and not ovf and not errs; bad+=not ok
        print(n,"OK" if ok else "FAIL",dict(opened=opened,note=note,overflow=ovf,errors=errs)); c.close()
    b.close(); raise SystemExit(bad)
