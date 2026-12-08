"""Navigasi: ponsel/tablet = tab bawah + menu pojok (☰); desktop = tab atas. Jalankan: npx vite --port 5199 & python3 tools/e2e-nav.py"""
from playwright.sync_api import sync_playwright
U="http://127.0.0.1:5199/"
def cnt(pg,s): return pg.locator(s).count()
with sync_playwright() as p:
    b=p.chromium.launch(); bad=0
    for n,w,h,m in [("phone",390,844,True),("tablet",820,1180,True),("phone-land",844,390,True),("desktop",1366,820,False)]:
        c=b.new_context(viewport={"width":w,"height":h},is_mobile=m,has_touch=m); pg=c.new_page(); errs=[]
        pg.on("pageerror",lambda e: errs.append(str(e)))
        pg.goto(U+"#/data"); pg.click("text=Muat data contoh"); r={}
        small=w<1024
        vis="[data-act=menu]:visible"
        pg.click(f"{vis}[data-k=list]"); pg.wait_for_timeout(200)
        if small:
            nav=pg.locator("nav[aria-label='Menu utama']:visible"); box=nav.bounding_box()
            r["bottom_nav"]=abs(box["y"]+box["height"]-h)<2 and cnt(pg,"nav[aria-label='Menu utama']:visible [data-act=menu]")==4
            pg.click("[data-act=mopen]"); pg.wait_for_timeout(300)
            r["panel_open"]=pg.evaluate("document.querySelector('#mpanel').classList.contains('on')")
            pg.click("#mpanel [data-k=sum]"); pg.wait_for_timeout(300)
            r["sum_via_panel"]=cnt(pg,"text=Komposisi status")>0 and not pg.evaluate("document.querySelector('#mpanel').classList.contains('on')")
            pg.click("[data-act=mopen]"); pg.select_option("#role-m",value="spv"); pg.wait_for_timeout(300)
            r["panel_stays_open_on_role"]=pg.evaluate("document.querySelector('#mpanel').classList.contains('on')")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            r["esc_closes"]=not pg.evaluate("document.querySelector('#mpanel').classList.contains('on')")
            pg.click(f"nav[aria-label='Menu utama']:visible [data-k=qad]"); pg.wait_for_timeout(200); r["qad"]=cnt(pg,"text=Shift berjalan")>0
            pg.click(f"nav[aria-label='Menu utama']:visible [data-k=data]"); pg.wait_for_timeout(200); r["data"]=cnt(pg,"text=Laporan Voucher")>0
        else:
            r["top_tabs"]=cnt(pg,"header [role=tab]:visible")==4 and cnt(pg,"[data-act=mopen]:visible")==0 and cnt(pg,"nav.fixed:visible")==0
            pg.click(f"{vis}[data-k=sum]"); pg.wait_for_timeout(200); r["sum"]=cnt(pg,"text=Komposisi status")>0
        r["ovf"]=pg.evaluate("document.documentElement.scrollWidth>innerWidth")
        ok=all(v is True or v is False and k=="ovf" for k,v in r.items()) and not r["ovf"] and not errs; bad+=not ok
        print(n,"OK" if ok else "FAIL",r,errs); c.close()
    b.close(); raise SystemExit(bad)
