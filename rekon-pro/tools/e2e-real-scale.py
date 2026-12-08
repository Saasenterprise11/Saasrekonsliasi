"""Rekonsiliasi pada skala dan bentuk data asli: laporan WMS asli + Sheet REKAP tiruan 19.220 baris.
Pakai: python3 tools/e2e-real-scale.py /path/Laporan_Voucher.xlsx   (butuh vite --port 5199 --host 127.0.0.1)"""
import sys, re, time
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright
U = "http://127.0.0.1:5199/"; ID = "1HUO0bYa-ClVROP8aAsl58tnRvL9mHCGENUQD4sV3yD4"
path = sys.argv[1]
ws = load_workbook(path, read_only=True).active; rows = list(ws.iter_rows(values_only=True)); H = list(rows[0])
V = {int(r[H.index("No Voucher")]): int(r[H.index("Qty")] or 0) for r in rows[1:]}
nos = sorted(V); lo, hi = nos[0], nos[-1]
big = [n for n in nos if V[n] >= 50]
inj = dict(zip(["kurang", "lebih", "tanpa", "ocr", "refoto", "gagal_baru"], big[3:9]))   # voucher yang disuntik selisih
fails = []
def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (" " + extra if extra else ""))
    if not ok: fails.append(name)

# ---- Sheet REKAP tiruan: 19.220 baris, tab bentuk asli (RINGKASAN di F:G, nama campur angka & teks, tanggal dd/mm/yyyy)
lines = ['Nama Foto,Total Count,Tanggal Foto,Folder,,RINGKASAN,', ',,,,,Total Foto,"19.220"', ',,,,,Total Count,"3.622.429"', ',,,,,Foto GAGAL (OCR),98', ',,,,,Rata-rata Count/Foto,"189,4"']
def dt(n, hh=None, mm=None):
    d = 1 + (n - 4033968) // 285; h = (n % 24) if hh is None else hh; m = (n % 60) if mm is None else mm
    return f"{min(d,28):02d}/10/2026 {h:02d}:{m:02d}"
cnt = 0
for n in range(4033968, 4051603):
    if lo <= n <= hi:
        q = V[n]
        if n == inj["tanpa"]: continue                                          # tidak ada foto
        if n == inj["kurang"]: lines.append(f"{n},{q-10},19/10/2026 20:00,,"); cnt += 1; continue
        if n == inj["lebih"]: lines.append(f"{n},{q+5},19/10/2026 20:00,,"); cnt += 1; continue
        if n == inj["ocr"]: lines.append(f"{n},,19/10/2026 20:00,,"); cnt += 1; continue
        if n == inj["refoto"]:                                                   # foto lama salah, foto ulang (nama bercap waktu) benar & lebih baru
            lines.append(f"{n},{q+3},19/10/2026 20:00,,"); lines.append(f"{n}_2026-10-19-231500,{q},19/10/2026 23:15,,"); cnt += 2; continue
        if n == inj["gagal_baru"]:                                               # foto lama benar, foto terbaru gagal OCR
            lines.append(f"{n},{q},19/10/2026 21:00,,"); lines.append(f"{n}(1),,19/10/2026 22:00,,"); cnt += 2; continue
        lines.append(f"{n},{q},19/10/2026 {(n%7)+17:02d}:{n%60:02d},,"); cnt += 1
    else:
        lines.append(f"{n},{150+(n%700)},{dt(n)},,"); cnt += 1
        if n % 9 == 0: lines.append(f"{n}(1),{150+(n%700)},{dt(n,23,59)},,"); cnt += 1
csv = "\n".join(lines).encode(); print(f"Sheet tiruan: {cnt:,} foto, {len(csv)/1e6:.1f} MB | voucher {len(V)} ({lo}-{hi}) | disuntik: {inj}")

LBL = {"kurang": "Counthings kurang", "lebih": "Counthings lebih", "tanpa": "Tidak ada foto", "ocr": "OCR gagal", "refoto": "Sesuai", "gagal_baru": "OCR gagal"}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1366, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.route(re.compile(r"https://docs\.google\.com/spreadsheets/.*"), lambda r: r.fulfill(status=200, content_type="text/csv", body=csv, headers={"access-control-allow-origin": "*"}))
    pg.goto(U + "#/data"); pg.wait_for_selector("#fv", state="attached")
    pg.set_input_files("#fv", files=[{"name": "voucher.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "buffer": open(path, "rb").read()}])
    pg.wait_for_selector(f"text={len(V)} voucher dimuat")
    pg.fill("#sheet-url", f"https://docs.google.com/spreadsheets/d/{ID}/edit?usp=drivesdk"); t0 = time.time()
    pg.click("[data-act=sync-save]"); pg.wait_for_selector("text=baris terbaca", timeout=60000); dt_ms = (time.time() - t0) * 1000
    print(f"Simpan & tarik -> hasil tampil: {dt_ms:.0f} ms")
    check("19.220 foto terbaca (19.2xx)", pg.locator("text=/1[89]\\.\\d{3} baris terbaca/").count() > 0, pg.locator("text=baris terbaca").first.inner_text())
    pg.goto(U + "#/"); pg.wait_for_selector("tr[data-act=open], [role=tab][data-k=all]"); pg.click("[role=tab][data-k=all]:visible")
    def status_of(n):
        pg.fill("#q", str(n)); pg.wait_for_timeout(250)
        r = pg.locator("tr[data-act=open]", has_text=str(n)).first
        return r.inner_text().replace("\n", " ") if r.count() else ""
    for k, n in inj.items():
        s = status_of(n); check(f"{k:<10} {n}: {LBL[k]}", LBL[k] in s, "| " + s[:90])
    # semua voucher lain harus Sesuai
    pg.fill("#q", ""); pg.click("[role=tab][data-k=ok]:visible"); pg.wait_for_timeout(300)
    oktab = pg.locator("[role=tab][data-k=ok]:visible").first.inner_text().replace("\n", " ")
    nok = int(re.sub(r"[^0-9]", "", re.findall(r"[\d\.]+\s*$", oktab)[0])); print("tab Sesuai:", oktab)
    expect_ok = len(V) - 4 + 0   # 6 disuntik: refoto = Sesuai (ikut hitung), jadi tidak-sesuai = 5 (kurang, lebih, tanpa, ocr, gagal_baru)
    check(f"Sesuai = {len(V)-5} (semua selain 5 yang disuntik)", nok == len(V) - 5, f"(dapat {nok})")
    check("tanpa galat JS", not errs, str(errs[:1]))
    b.close()
sys.exit(1 if fails else 0)
