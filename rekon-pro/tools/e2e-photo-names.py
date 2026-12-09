"""Nama foto berantakan + foto terbaru menang. Butuh `vite --port 5199 --host 127.0.0.1` + Playwright."""
import sys
from playwright.sync_api import sync_playwright
U = "http://127.0.0.1:5199/"
fails = []
def check(name, ok):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)

VOUCHER_CSV = "No Voucher,Qty,Tgl Voucher,Shift,Group,Nama Item,No Lori\n4033001,12,2026-12-07,1,A,PIPA X,L1\n4033002,5,2026-12-07,1,A,PIPA X,L2\n4033003,7,2026-12-07,1,A,PIPA X,L3\n4033004,9,2026-12-07,1,A,PIPA X,L4\n"
PHOTOS = "\n".join([
    "Nama Foto\tTotal Count\tTanggal Foto",
    "IMG_4033001.jpg\t10\t2026-12-07 08:00",   # nama berawalan huruf, lebih lama
    "4033001(1)\t12\t2026-12-07 09:00",          # nama sama, lebih baru -> dipakai
    "No 4033002 (2)\t5\t2026-12-07 08:00",       # berawalan huruf
    "foto\t3\t2026-12-07 08:00",                 # tidak terbaca
    "4033004\t9\t2026-12-07 08:00",
    "4033004(1)\t\t2026-12-07 09:00",            # lebih baru tapi gagal OCR -> OCR gagal
])
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1366, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(U + "#/data"); pg.wait_for_selector("#fv", state="attached")
    pg.set_input_files("#fv", files=[{"name": "voucher.csv", "mimeType": "text/csv", "buffer": VOUCHER_CSV.encode()}])
    pg.wait_for_selector("text=4 voucher dimuat")
    pg.click("summary:has-text('unggah file atau tempel')"); pg.fill("#paste", PHOTOS); pg.click("[data-act=paste]")
    pg.wait_for_selector("summary:has-text('nama foto tidak terbaca')")
    check("3 nama foto tidak terbaca dilaporkan (IMG_…, No …, foto)", pg.locator("summary:has-text('3 nama foto tidak terbaca')").count() == 1)
    pg.click("summary:has-text('nama foto tidak terbaca')")
    check("daftar memuat nama 'foto'", pg.locator("li.font-mono", has_text="foto").count() == 1)
    pg.goto(U + "#/"); pg.wait_for_selector("tr[data-act=open]")
    pg.click("[role=tab][data-k=all]")  # tab Semua
    row = lambda no: pg.locator("tr[data-act=open]", has_text=no).first.inner_text().replace("\n", " ")
    r1, r2, r3, r4 = row("4033001"), row("4033002"), row("4033003"), row("4033004")
    check("4033001: foto terbaru (12) dipakai -> Sesuai", "Sesuai" in r1)
    check("4033002: nama berawalan huruf tidak dibaca (aturan: 7 angka dari depan) -> Tidak ada foto", "Tidak ada foto" in r2)
    check("4033003: tanpa foto -> Tidak ada foto", "Tidak ada foto" in r3)
    check("4033004: foto terbaru gagal terbaca -> OCR gagal (bukan memakai foto lama)", "OCR gagal" in r4)
    check("tanpa galat JS", not errs)
    b.close()
sys.exit(1 if fails else 0)
