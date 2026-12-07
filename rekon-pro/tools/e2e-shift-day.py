"""Peran shift hanya melihat hari ini; ganti hari = kosong. Jalankan: npx vite --port 5199 & python3 tools/e2e-shift-day.py"""
from playwright.sync_api import sync_playwright
U="http://127.0.0.1:5199/"
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True); pg=c.new_page(); errs=[]
    pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.clock.install(time="2026-12-03T08:00:00"); pg.goto(U+"#/data"); pg.click("text=Muat data contoh"); pg.goto(U+"#/"); pg.wait_for_selector("#q")
    pg.click("[data-act=mopen]"); pg.select_option("#role-m",value="shift"); pg.keyboard.press("Escape")
    pg.wait_for_selector("text=Tugas hari ini")
    banner=pg.locator("section[aria-label='Ringkasan tugas hari ini']").inner_text().replace("\n"," | ")
    rows_today=pg.locator("[data-act=open]:visible").count()
    has_date_select=pg.locator("select[data-chg=dt]").count()
    pg.clock.fast_forward("24:00:00"); pg.wait_for_timeout(500)   # pindah ke 4 Des
    banner2=pg.locator("[role=status]:has-text('Shift hari ini ·')").inner_text().replace("\n"," | ")
    rows_next=pg.locator("[data-act=open]:visible").count()
    pg.click("[data-act=mopen]"); pg.select_option("#role-m",value="spv"); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    rows_spv=pg.locator("[data-act=open]:visible").count()
    print("hari-1:",banner[:90]); print("hari-2:",banner2[:90])
    print(dict(rows_today=rows_today,rows_next_day=rows_next,rows_spv=rows_spv,date_select_for_shift=has_date_select,errors=errs))
    menu_ok=pg.evaluate("[...document.querySelectorAll('[role=tab]')].map(e=>e.textContent.trim()).join('|')")
    ok=rows_today>0 and rows_next==0 and rows_spv>0 and has_date_select==0 and not errs
    b.close(); raise SystemExit(0 if ok else 1)
