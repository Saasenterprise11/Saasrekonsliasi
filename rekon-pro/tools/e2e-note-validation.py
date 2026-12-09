"""Validasi alasan clearing (catatan wajib): Simpan / Simpan & berikutnya / Sudah dicek. Butuh `vite --port 5199 --host 127.0.0.1` + Playwright."""
import sys
from playwright.sync_api import sync_playwright
U = "http://127.0.0.1:5199/"
fails = []
def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + (" " + extra if extra else ""))
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1300, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(U); pg.wait_for_selector("tr[data-act=open]")
    pg.click("[role=tab][data-k=no]:visible") if pg.locator("[role=tab][data-k=no]:visible").count() else None   # tab "Tidak ada foto"
    pg.wait_for_timeout(200)
    row = pg.locator("tr[data-act=open]").first; no = row.locator("td").first.inner_text().split("\n")[0].strip()
    row.click(); pg.wait_for_selector("#note")
    check("alasan ditandai wajib untuk voucher belum sesuai", pg.locator("label[for=note]:has-text('wajib')").count() == 1)
    def err(): return pg.locator("#note-err").inner_text() if pg.locator("#note-err:visible").count() else ""
    drawer_open = lambda: pg.locator("#note").count() == 1
    for act, label in (("save", "Simpan"), ("save-next", "Simpan & berikutnya"), ("done", "Sudah dicek")):
        pg.fill("#note", ""); pg.click(f"[data-act={act}]"); pg.wait_for_timeout(150)
        check(f"{label}: alasan kosong ditolak + pesan + detail tetap terbuka", "wajib" in err() and drawer_open(), err())
    pg.fill("#note", "ok"); pg.click("[data-act=save]"); pg.wait_for_timeout(150)
    check("alasan 'ok' terlalu singkat ditolak", "singkat" in err() and drawer_open(), err())
    pg.fill("#note", "aaaaaa"); pg.click("[data-act=done]"); pg.wait_for_timeout(150)
    check("alasan tak bermakna ditolak", "tidak bermakna" in err() and drawer_open(), err())
    check("aria-invalid=true saat galat", pg.get_attribute("#note", "aria-invalid") == "true")
    pg.fill("#note", "Foto diulang oleh PIC"); pg.wait_for_timeout(100)
    check("galat hilang begitu alasan sah (validasi langsung)", err() == "" and pg.get_attribute("#note", "aria-invalid") == "false")
    check("penghitung karakter tampil", pg.locator("#note-count").inner_text().endswith("/300"))
    pg.click("[data-act=save]"); pg.wait_for_timeout(300)
    check("alasan sah: tersimpan dan detail menutup", not drawer_open())
    # buka lagi: tersimpan; tandai sudah dicek dengan alasan sah
    pg.locator("tr[data-act=open]", has_text=no).first.click(); pg.wait_for_selector("#note")
    check("catatan yang tersimpan tampil lagi", pg.input_value("#note") == "Foto diulang oleh PIC")
    pg.click("[data-act=done]"); pg.wait_for_timeout(300)
    check("Sudah dicek dengan alasan sah berhasil", pg.locator("text=Ditandai sudah dicek").count() > 0 or not drawer_open())
    # isi cepat memenuhi syarat
    pg.goto(U); pg.wait_for_selector("tr[data-act=open]"); pg.locator("tr[data-act=open]", has_text="Tidak ada foto").nth(1).click(); pg.wait_for_selector("#note")
    pg.select_option("select[data-chg=quicknote]", "Lori tidak ditemukan"); pg.click("[data-act=save]"); pg.wait_for_timeout(300)
    check("isi cepat langsung sah", not drawer_open())
    # Sesuai: catatan opsional
    pg.goto(U); pg.wait_for_selector("tr[data-act=open]"); pg.click("[role=tab][data-k=ok]:visible"); pg.wait_for_timeout(200)
    pg.locator("tr[data-act=open]").first.click(); pg.wait_for_selector("#note")
    check("voucher Sesuai: catatan opsional (label)", pg.locator("label[for=note]:has-text('opsional')").count() == 1)
    pg.fill("#note", ""); pg.click("[data-act=save]"); pg.wait_for_timeout(250)
    check("voucher Sesuai: boleh disimpan tanpa catatan", not drawer_open())
    # batas panjang (maxlength mencegah mengetik lebih)
    pg.goto(U); pg.wait_for_selector("tr[data-act=open]"); pg.locator("tr[data-act=open]", has_text="OCR gagal").first.click(); pg.wait_for_selector("#note")
    pg.evaluate("document.querySelector('#note').value='x'.repeat(400)"); 
    check("batas 300 karakter di kolom", pg.get_attribute("#note", "maxlength") == "300")
    check("tanpa galat JS", not errs, str(errs[:1]))
    b.close()
sys.exit(1 if fails else 0)
