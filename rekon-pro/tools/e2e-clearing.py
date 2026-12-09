"""Hasil clearing tampil di halaman Data saat/ setelah impor, dengan filter PIC. Jalankan: npx vite --port 5199 & python3 tools/e2e-clearing.py"""
from playwright.sync_api import sync_playwright
import tempfile, os
U="http://127.0.0.1:5199/"
d=tempfile.mkdtemp(); vp=os.path.join(d,"v.csv"); fp=os.path.join(d,"f.csv")
open(vp,"w").write("No Voucher,Qty,Tgl Voucher,Shift,Group,Nama Item,No Lori,PIC\n"
 "4040001,100,2026-12-04,1,A,AW 1 X 4M,L1,AAA\n4040002,200,2026-12-04,1,A,AW 1 X 4M,L2,AAA\n"   # item sama, faktor 10 -> satuan otomatis
 "4040003,50,2026-12-04,1,A,D 4 X 4M,L3,BBB\n"                                                      # 1 voucher beda satuan -> saran
 "4040004,30,2026-12-04,1,A,D 5 X 4M,L4,BBB\n4040006,10,2026-12-04,1,A,D 6 X 4M,L5,AAA\n")          # 4040004 tanpa foto, 4040005 foto tanpa voucher -> saran salah ketik
open(fp,"w").write("Nama Foto,Total Count,Tanggal Foto\n4040001,10,2026-12-04 10:01\n4040002,20,2026-12-04 10:02\n4040003,5,2026-12-04 10:03\n4040005,30,2026-12-04 10:04\n4040006,10,2026-12-04 10:05\n")
with sync_playwright() as p:
    b=p.chromium.launch(); res={}
    for n,role,w,h,m in [("admin-desktop","admin",1366,820,False),("shift-phone","shift",390,844,True)]:
        c=b.new_context(viewport={"width":w,"height":h},is_mobile=m,has_touch=m); pg=c.new_page(); errs=[]
        pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/docs.google.com/**",lambda rt: rt.fulfill(status=403,content_type="text/html",body="<html>x</html>"))
        pg.clock.install(time="2026-12-04T10:10:00")
        pg.goto(U); pg.wait_for_selector("header:visible")
        pg.evaluate("localStorage.setItem('rkp.me', JSON.stringify({role:'%s',group:'A',name:'Tes'}))"%role); pg.goto(U+"#/data"); pg.reload(); pg.wait_for_selector("#fv",state="attached")
        r={}
        pg.set_input_files("#fv",vp); pg.wait_for_timeout(600)
        r["toast_sesudah_voucher"]=pg.locator("[role=status]:has-text('voucher dimuat')").count()>0
        pg.set_input_files("#ff",fp); pg.wait_for_timeout(700)
        r["toast_clearing"]=pg.locator("[role=status]:has-text('Clearing:')").count()>0
        card=pg.locator("section[aria-label='Hasil clearing']"); r["kartu"]=card.count()==1
        tiles=card.locator(".num.text-xl").all_inner_texts(); r["tiles"]=tiles
        r["tiles_ok"]=tiles==["2","0","1","1"]       # konversi, diperbaiki, saran satuan, saran salah ketik
        r["baris"]=card.locator("[data-act=open]").count()
        r["pic_filter"]=card.locator("select[data-chg=clpic]").count()==1
        card.locator("select[data-chg=clpic]").select_option("BBB"); pg.wait_for_timeout(250)
        r["filter_bbb"]=pg.locator("section[aria-label='Hasil clearing'] [data-act=open]").count()==2 and "AAA" not in pg.locator("section[aria-label='Hasil clearing'] ul").first.inner_text()
        pg.locator("section[aria-label='Hasil clearing'] [data-act=open]:has-text('Mungkin salah ketik')").first.click(); pg.wait_for_timeout(400)
        r["buka_detail"]=pg.locator("#drawer:has-text('Mungkin salah ketik')").count()>0
        r["ovf"]=pg.evaluate("document.documentElement.scrollWidth>innerWidth")
        ok=r["toast_clearing"] and r["kartu"] and r["tiles_ok"] and r["baris"]==4 and r["pic_filter"] and r["filter_bbb"] and r["buka_detail"] and not r["ovf"] and not errs
        print(n,"OK" if ok else "FAIL",r,errs); res[n]=ok
        pg.screenshot(path=f"/tmp/cl-{n}.png"); c.close()
    b.close(); raise SystemExit(0 if all(res.values()) else 1)
