from playwright.sync_api import sync_playwright
import json
sizes=[("mobile",390,844,True),("tablet",820,1180,True),("desktop",1366,820,False)]
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,w,h,touch in sizes:
        ctx=b.new_context(viewport={"width":w,"height":h},has_touch=touch,is_mobile=(name=="mobile"))
        pg=ctx.new_page(); errs=[]
        pg.on("console",lambda m: errs.append(m.text) if m.type=="error" and "Failed to load resource" not in m.text else None)
        pg.on("pageerror",lambda e: errs.append(str(e)))
        pg.goto("http://127.0.0.1:5199/"); pg.wait_for_selector("main")
        pg.screenshot(path=f"/tmp/{name}-empty.png")
        pg.goto('http://127.0.0.1:5199/#/data'); pg.wait_for_timeout(300)
        pg.click("text=Muat data contoh"); pg.wait_for_timeout(500)
        pg.goto("http://127.0.0.1:5199/#/"); pg.wait_for_timeout(500)
        pg.screenshot(path=f"/tmp/{name}-home.png")
        ovf=pg.evaluate("document.documentElement.scrollWidth>innerWidth")
        small=pg.evaluate("""[...document.querySelectorAll('button,a,select,input')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&getComputedStyle(e).visibility!='hidden'&&e.offsetParent&&(r.height<40)&&!e.classList.contains('hit')&&!e.closest('[hidden]')}).length""") if touch else "n/a"
        mv=None
        if pg.locator("details.menu summary").count():
            pg.click("details.menu summary"); mv=pg.evaluate("(()=>{const m=document.querySelector('details.menu[open] > div').getBoundingClientRect();return m.left>=0&&m.right<=innerWidth})()"); pg.click("details.menu summary")
        pg.locator("[data-act=open]:visible").first.click(); pg.wait_for_timeout(400)
        pg.screenshot(path=f"/tmp/{name}-drawer.png")
        print(name,"overflowX:",ovf,"touch<40px:",small,"menu_ekspor_in_view:",mv,"errors:",errs)
        ctx.close()
    b.close()
