"""Upload voucher berulang: tidak dobel, yang Close tidak berubah. Butuh `vite --port 5199 --host 127.0.0.1` + Playwright.
Pakai: python3 tools/e2e-upload-dedupe.py [path-laporan.xlsx]  (tanpa argumen: data sintetis)"""
import sys, io
from playwright.sync_api import sync_playwright
U = "http://127.0.0.1:5199/"
fails = []
def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (" " + extra if extra else ""))
    if not ok: fails.append(name)

HEAD = "No Voucher,Qty,Tgl Voucher,Shift,Group,Nama Item,No Lori,Status Voucher\n"
def csv(rows): return (HEAD + "\n".join(",".join(map(str, r)) for r in rows) + "\n").encode()
A = [(4039001,100,"2026-10-19",2,"A","PIPA","L1","Close"), (4039002,200,"2026-10-19",2,"A","PIPA","L2","Close"), (4039003,300,"2026-10-19",2,"A","PIPA","L3","Selesai Timbang")]
B = [(4039002,999,"2026-10-19",2,"A","PIPA","L2","Selesai Timbang"),   # sudah Close: tidak boleh berubah
     (4039003,300,"2026-10-19",2,"A","PIPA","L3","Close"),            # naik status
     (4039004,400,"2026-10-19",2,"A","PIPA","L4","Close"),            # baru
     (4039004,400,"2026-10-19",2,"A","PIPA","L4","Close")]            # ganda di dalam file

def upload(pg, name, data, mime="text/csv"):
    pg.set_input_files("#fv", files=[{"name": name, "mimeType": mime, "buffer": data}]); pg.wait_for_timeout(500)
def summary(pg): return pg.locator("[role=status]:has-text('Upload terakhir')").inner_text().replace("\n", " ")
def total(pg): return int(pg.locator("text=/\\d+ voucher dimuat/").first.inner_text().split()[0].replace(".", ""))

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1366, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(U + "#/data"); pg.wait_for_selector("#fv", state="attached")
    upload(pg, "A.csv", csv(A)); pg.wait_for_selector("text=3 voucher dimuat")
    check("upload pertama: 3 voucher", True)
    upload(pg, "A.csv", csv(A)); s = summary(pg)
    check("file yang sama dua kali: tidak dobel", total(pg) == 3, s)
    check("yang Close dilewati, yang belum Close tidak berubah", "2 sudah Close, dilewati" in s and "1 tidak berubah" in s, s)
    upload(pg, "B.csv", csv(B)); s = summary(pg)
    check("upload B: total 4 (1 baru), tidak dobel", total(pg) == 4, s)
    check("ringkasan: 1 baru, 1 Close dilewati, 1 naik jadi Close, 1 baris ganda digabung", all(t in s for t in ["1 baru", "1 sudah Close, dilewati", "1 naik jadi Close", "1 baris ganda digabung"]), s)
    check("konflik qty pada voucher Close dilaporkan", pg.locator("text=1 voucher Close sudah ada dengan qty berbeda").count() > 0)
    pg.select_option("select[data-chg=uploadmode]", "replace"); upload(pg, "A.csv", csv(A))
    check("mode ganti semua: hanya isi file terakhir", total(pg) == 3)
    if len(sys.argv) > 1:   # laporan WMS asli
        real = open(sys.argv[1], "rb").read(); xl = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        pg.select_option("select[data-chg=uploadmode]", "merge")
        upload(pg, "real.xlsx", real, xl); s1 = summary(pg)
        upload(pg, "real.xlsx", real, xl); s2 = summary(pg)
        print("ASLI #1:", s1); print("ASLI #2:", s2)
        check("laporan asli diupload dua kali: total tetap sama", "total 98 voucher" in s2 or "total 95 voucher" in s2, s2)
        check("asli: 94 Close dilewati", "94 sudah Close, dilewati" in s2, s2)
    check("tanpa galat JS", not errs, str(errs[:1]))
    b.close()
sys.exit(1 if fails else 0)
