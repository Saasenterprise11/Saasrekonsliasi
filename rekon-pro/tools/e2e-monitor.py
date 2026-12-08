"""Monitor 'Rekap masuk?' dengan Google Sheet tiruan. Jalankan: npx vite --port 5199 & python3 tools/e2e-monitor.py"""
from playwright.sync_api import sync_playwright
U="http://127.0.0.1:5199/"
def csv(n, t0=100500):
    rows=['"Nama Foto","Total Count","Tanggal Foto"']
    for i in range(n): rows.append(f'"{4033990+i}_2026-12-04-{t0+i*100:06d}","{10+i}","2026-12-04 10:{5+i:02d}"')
    return "\n".join(rows)+"\n"
state={"n":3,"mode":"ok"}
def handler(route):
    if state["mode"]=="ok": route.fulfill(status=200,content_type="text/csv",body=csv(state["n"]))
    else: route.fulfill(status=200,content_type="text/html",body="<html>Sign in</html>")
def snap(pg):
    return pg.evaluate("""()=>{const d=document.querySelector('#actlog'); if(!d) return null;
      return {badge:d.querySelector('summary .badge')?.textContent, sum:d.querySelector('summary')?.innerText.replace(/\\s+/g,' '), open:d.open,
              body:d.innerText.replace(/\\s+/g," ").slice(0,200)}}""")
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True); pg=c.new_page(); errs=[]
    pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/docs.google.com/**",handler)
    pg.clock.install(time="2026-12-04T10:10:00"); pg.goto(U); pg.wait_for_selector("header"); pg.click("[data-act=mopen]"); pg.select_option("#role-m",value="shift"); pg.keyboard.press("Escape"); pg.wait_for_timeout(800)
    r=[]
    a=snap(pg); r.append(("awal: Rekap masuk, total 3", a and a["badge"]=="Rekap masuk" and "total 3" in a["sum"]))
    state["n"]=5; pg.clock.run_for(16000); pg.wait_for_timeout(600); a=snap(pg); r.append(("+2 data baru terlihat", "total 5" in a["sum"] and "baru 2" in a["sum"]))
    r.append(("capture terbaru tampil tanpa dibuka", "4033994" in a["sum"] and not a["open"]))
    state["mode"]="bad"; pg.clock.run_for(16000); pg.wait_for_timeout(600); a=snap(pg); r.append(("gagal: status merah, data terakhir tetap", a["badge"]=="Gagal tarik data" and "total 5" in a["sum"]))
    state["mode"]="ok"; pg.clock.run_for(16000); pg.wait_for_timeout(600); a=snap(pg); r.append(("pulih otomatis", a["badge"]=="Rekap masuk"))
    pg.locator("#actlog").screenshot(path="/tmp/mon.png")
    ok=all(v for _,v in r) and not errs
    for k,v in r: print("OK  " if v else "FAIL", k)
    print("errors",errs); b.close(); raise SystemExit(0 if ok else 1)
