"""Team Shift WAJIB bisa impor voucher & foto. Jalankan: npx vite --port 5199 & python3 tools/e2e-shift-import.py"""
from playwright.sync_api import sync_playwright
import tempfile, os
U="http://127.0.0.1:5199/"
d=tempfile.mkdtemp()
vp=os.path.join(d,"voucher.csv"); fp=os.path.join(d,"foto.csv")
open(vp,"w").write("No Voucher,Qty,Tgl Voucher,Shift,Group,Nama Item,No Lori\n4033990,10,2026-12-04,1,A,AW 3/4 X 4M,LR-1\n4033991,20,2026-12-04,1,A,AW 1 X 4M,LR-2\n4033992,30,2026-12-04,1,A,D 4 X 4M,LR-3\n4033993,40,2026-12-03,1,A,D 5 X 4M,LR-4\n")
open(fp,"w").write("Nama Foto,Total Count,Tanggal Foto\n4033990_2026-12-04-100500,10,2026-12-04 10:05\n4033991_2026-12-04-100600,25,2026-12-04 10:06\n")
with sync_playwright() as p:
    b=p.chromium.launch(); r={}
    for n,w,h,m in [("phone",390,844,True),("tablet",820,1100,True),("desktop",1366,820,False)]:
        c=b.new_context(viewport={"width":w,"height":h},is_mobile=m,has_touch=m); pg=c.new_page(); errs=[]
        pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/docs.google.com/**",lambda rt: rt.fulfill(status=403,content_type="text/html",body="<html>x</html>"))
        pg.clock.install(time="2026-12-04T10:00:00"); pg.goto(U); pg.wait_for_selector("header:visible")
        pg.evaluate("localStorage.setItem('rkp.me', JSON.stringify({role:'shift',group:'A',name:'Team Shift'}))"); pg.reload(); pg.wait_for_selector("header:visible")
        vis=lambda s: pg.locator(s+":visible")
        rr={}
        rr["menu_data_tab"]=vis("[data-act=menu][data-k=data]").count()>0
        rr["import_btn_home"]=pg.locator("a[href='#/data']:visible").count()>0
        vis("[data-act=menu][data-k=data]").first.click(); pg.wait_for_timeout(300)
        rr["data_page"]=pg.locator("#fv").count()==1 and pg.locator("#ff").count()==1
        pg.set_input_files("#fv",vp); pg.wait_for_timeout(700); pg.set_input_files("#ff",fp); pg.wait_for_timeout(700)
        vis("[data-act=menu][data-k=list]").first.click(); pg.wait_for_timeout(500)
        fu=pg.locator("[data-act=open]:visible").count()            # tab bawaan Shift: "Perlu tindak lanjut"
        pg.locator("[data-act=st][data-k=all]:visible").first.click(); pg.wait_for_timeout(300)
        rows=pg.locator("[data-act=open]:visible").count()
        rr["tindak_lanjut_2"]=fu==2                                   # 4033991 selisih, 4033992 tanpa foto
        rr["voucher_hari_ini_terlihat"]=rows==3                       # 3 voucher grup A hari ini; kemarin (4033993) tidak tampil
        rr["role_tetap_shift"]=pg.evaluate("JSON.parse(localStorage.getItem('rkp.me')).role")=="shift"
        pg.goto(U+"#/data"); pg.wait_for_timeout(300); rr["url_data_langsung"]=pg.locator("#fv").count()==1
        rr["ovf"]=pg.evaluate("document.documentElement.scrollWidth>innerWidth")
        ok=all(v for k,v in rr.items() if k!="ovf") and not rr["ovf"] and not errs
        print(n,"OK" if ok else "FAIL",rr,"rows=",rows,errs); r[n]=ok; c.close()
    b.close(); raise SystemExit(0 if all(r.values()) else 1)
