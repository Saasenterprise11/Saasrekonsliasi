"""QAD: hanya shift berjalan yang bisa diisi+Simpan; yang lupa diisi dicari di Riwayat; yang sudah terisi terkunci.
Jalankan: npx vite --port 5199 & python3 tools/e2e-qad.py"""
from playwright.sync_api import sync_playwright
U="http://127.0.0.1:5199/"
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True); pg=c.new_page(); errs=[]
    pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.clock.install(time="2026-12-04T10:00:00"); pg.goto(U+"#/data"); pg.click("text=Muat data contoh"); pg.goto(U+"#/")
    r={}
    # cari grup yang bekerja di shift 1 pada 4 Des
    for g in "ABCD":
        pg.click("[data-act=mopen]"); pg.select_option("#role-m",value="shift"); pg.select_option("#grp-m",value=g); pg.keyboard.press("Escape")
        pg.click("nav[aria-label='Menu utama']:visible [data-k=qad]"); pg.wait_for_timeout(250)
        if pg.locator("text=/Pukul .* sedang berjalan/").count(): r["grup"]=g; break
    r["now_card"]=pg.locator("text=Shift 1 · 04 Des 2026").count()>0
    inp=pg.locator("input[data-qad]:visible").first; key=inp.get_attribute("data-qad"); r["key_now"]=key
    r["save_disabled_when_empty"]=pg.locator("[data-act=qadsave]:visible").first.is_disabled()
    inp.fill("1234"); pg.click("[data-act=qadsave]:visible"); pg.wait_for_timeout(300)
    r["saved_toast"]=pg.locator("[role=status]:has-text('tersimpan')").count()>0
    r["persisted"]=pg.evaluate("JSON.parse(localStorage.getItem('rkv.qad')||'{}')['%s']"%key)=="1234"
    # riwayat: yang lupa diisi
    pg.click("[data-act=qadv][data-k=hist]"); pg.wait_for_timeout(250)
    miss=pg.locator("input[data-qad]:visible"); r["missing_in_hist"]=miss.count()
    hk=miss.first.get_attribute("data-qad"); r["hist_key_is_past"]=hk<key
    miss.first.fill("777"); pg.locator("[data-act=qadsave]:visible").first.click(); pg.wait_for_timeout(300)
    r["hist_saved"]=pg.evaluate("JSON.parse(localStorage.getItem('rkv.qad')||'{}')['%s']"%hk)=="777"
    pg.uncheck("input[data-chg=qadmiss]"); pg.wait_for_timeout(250)
    r["locked_badge"]=pg.locator("text=Terkunci").count()>0
    r["no_input_for_filled"]=pg.locator(f"input[data-qad='{hk}']").count()==0
    # pengaman: simpan paksa lewat DOM tidak boleh menimpa
    pg.evaluate("""(k)=>{const i=document.createElement('input');i.dataset.qad=k;i.value='1';document.body.appendChild(i);const b=document.createElement('button');b.dataset.act='qadsave';b.dataset.key=k;document.body.appendChild(b);b.click();}""",hk)
    pg.wait_for_timeout(250)
    r["tamper_blocked"]=pg.evaluate("JSON.parse(localStorage.getItem('rkv.qad')||'{}')['%s']"%hk)=="777"
    r["ovf"]=pg.evaluate("document.documentElement.scrollWidth>innerWidth")
    ok=all(v for k,v in r.items() if k not in("ovf","grup","key_now","missing_in_hist","save_disabled_when_empty")) and r["save_disabled_when_empty"] and r["missing_in_hist"]>0 and not r["ovf"] and not errs
    print("OK" if ok else "FAIL",r,errs); b.close(); raise SystemExit(0 if ok else 1)
