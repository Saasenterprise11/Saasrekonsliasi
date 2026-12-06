//! Inti rekonsiliasi Rekon. Porting setia dari logika `Rekon Enterprise v4.html`
//! (vKey, vPc, vTk, vCalc, vChk). Semua fungsi murni, tanpa I/O.

use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::OnceLock;

// ---------------------------------------------------------------- helper teks

/// Padanan `String(x)` di JavaScript untuk nilai JSON.
fn js_string(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                i.to_string()
            } else if let Some(f) = n.as_f64() {
                if f.fract() == 0.0 && f.abs() < 1e21 {
                    format!("{:.0}", f)
                } else {
                    f.to_string()
                }
            } else {
                n.to_string()
            }
        }
        other => other.to_string(),
    }
}

/// `\s` ala JavaScript (termasuk BOM U+FEFF).
fn is_js_space(c: char) -> bool {
    c.is_whitespace() || c == '\u{feff}'
}

fn js_trim(s: &str) -> &str {
    s.trim_matches(is_js_space)
}

/// 7 angka dari depan; spasi biasa dan NBSP diabaikan, karakter lain menghentikan.
/// "4033996(1)" -> 4033996, "23323 54" -> 2332354, "ABC123" -> None.
pub fn vkey(raw: &str) -> Option<String> {
    let mut d = String::with_capacity(7);
    for c in js_trim(raw).chars() {
        if c.is_ascii_digit() {
            d.push(c);
            if d.len() == 7 {
                return Some(d);
            }
        } else if c != ' ' && c != '\u{a0}' {
            break;
        }
    }
    None
}

/// Bersihkan titik, koma, spasi lalu baca bilangan bulat. Angka dibulatkan.
pub fn vpc(v: &Value) -> Option<i64> {
    match v {
        Value::Null => None,
        Value::Number(n) => {
            let f = n.as_f64()?;
            if !f.is_finite() {
                return None;
            }
            Some((f + 0.5).floor() as i64)
        }
        other => {
            let s: String = js_string(other)
                .chars()
                .filter(|c| !(*c == '.' || *c == ',' || is_js_space(*c)))
                .collect();
            if !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()) {
                s.parse::<i64>().ok()
            } else {
                None
            }
        }
    }
}

fn time_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"([0-9]+)[^0-9]([0-9]+)[^0-9]([0-9]{4})[^0-9]+([0-9]+):([0-9]+)").unwrap()
    })
}

/// Kunci urut waktu foto: format `bulan/hari/tahun jam:menit`. 0 bila tak terbaca.
pub fn vtk(t: &str) -> f64 {
    match time_re().captures(t) {
        None => 0.0,
        Some(c) => {
            let g = |i: usize| c[i].parse::<f64>().unwrap_or(0.0);
            (((g(3) * 100.0 + g(1)) * 100.0 + g(2)) * 10000.0) + g(4) * 100.0 + g(5)
        }
    }
}

/// Format angka ribuan gaya Indonesia: 12345 -> "12.345".
fn fmt_id(n: i64) -> String {
    let s = n.abs().to_string();
    let mut out = String::new();
    for (i, ch) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 {
            out.push('.');
        }
        out.push(ch);
    }
    if n < 0 {
        format!("-{out}")
    } else {
        out
    }
}

// --------------------------------------------------------------------- tipe

#[derive(Deserialize, Clone, Debug)]
pub struct RawVoucher {
    #[serde(default)]
    pub no: Value,
    #[serde(default)]
    pub tgl: String,
    #[serde(default)]
    pub sh: String,
    #[serde(default)]
    pub gr: String,
    #[serde(default)]
    pub item: String,
    #[serde(default)]
    pub mc: String,
    #[serde(default)]
    pub lo: String,
    #[serde(default)]
    pub pic: String,
    #[serde(default)]
    pub qty: Value,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Voucher {
    pub k: String,
    pub tgl: String,
    pub sh: String,
    pub gr: String,
    pub item: String,
    pub mc: String,
    pub lo: String,
    pub pic: String,
    pub qty: i64,
}

#[derive(Deserialize, Clone, Debug)]
pub struct RawPhoto {
    #[serde(default)]
    pub n: Value,
    #[serde(default)]
    pub c: Value,
    #[serde(default)]
    pub t: Value,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Photo {
    pub n: String,
    pub c: Option<i64>,
    pub t: String,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct PreparedVouchers {
    pub vouchers: Vec<Voucher>,
    pub skipped: usize,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct PreparedPhotos {
    pub photos: Vec<Photo>,
    pub no_count: usize,
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum DupMode {
    Last,
    Max,
}

#[derive(Deserialize, Debug)]
pub struct ReconInput {
    pub vouchers: Vec<Voucher>,
    pub photos: Vec<Photo>,
    pub mode: DupMode,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
pub struct Row {
    pub no: String,
    pub tgl: String,
    pub sh: String,
    pub gr: String,
    pub item: String,
    pub mc: String,
    pub lo: String,
    pub pic: String,
    pub qty: Option<i64>,
    pub n: usize,
    pub cnt: Option<i64>,
    pub ft: String,
    #[serde(rename = "fn")]
    pub fname: String,
    pub dup: String,
    pub d: Option<i64>,
    pub st: &'static str,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
pub struct Issue {
    pub lv: &'static str,
    pub t: String,
    pub d: String,
    pub fx: String,
}

#[derive(Serialize, Debug)]
pub struct ReconOutput {
    pub rows: Vec<Row>,
    pub bad: Vec<String>,
    pub out_of_range: usize,
    pub issues: Vec<Issue>,
}

// ------------------------------------------------------------------ persiapan

/// Ubah baris mentah dari laporan voucher menjadi voucher valid.
/// Baris tanpa nomor voucher 7 angka dilewati dan dihitung.
pub fn prepare_vouchers(raw: &[RawVoucher]) -> PreparedVouchers {
    let mut vouchers = Vec::with_capacity(raw.len());
    for r in raw {
        if let Some(k) = vkey(&js_string(&r.no)) {
            vouchers.push(Voucher {
                k,
                tgl: r.tgl.clone(),
                sh: r.sh.clone(),
                gr: r.gr.clone(),
                item: r.item.clone(),
                mc: r.mc.clone(),
                lo: r.lo.clone(),
                pic: r.pic.clone(),
                qty: vpc(&r.qty).unwrap_or(0),
            });
        }
    }
    let skipped = raw.len() - vouchers.len();
    PreparedVouchers { vouchers, skipped }
}

/// Buang baris tanpa Nama Foto, baca count, hitung foto tanpa angka count.
pub fn prepare_photos(raw: &[RawPhoto]) -> PreparedPhotos {
    let mut photos = Vec::with_capacity(raw.len());
    for r in raw {
        let n = js_string(&r.n);
        if js_trim(&n).is_empty() {
            continue;
        }
        photos.push(Photo { n, c: vpc(&r.c), t: js_string(&r.t) });
    }
    let no_count = photos.iter().filter(|p| p.c.is_none()).count();
    PreparedPhotos { photos, no_count }
}

// ---------------------------------------------------------------- rekonsiliasi

struct Cand {
    n: String,
    c: Option<i64>,
    t: String,
    tk: f64,
}

fn pick(a: &[Cand], mode: DupMode) -> Option<&Cand> {
    let mut with = a.iter().filter(|x| x.c.is_some());
    let first = with.next()?;
    Some(match mode {
        // terbesar: seri -> yang lebih dulu bertahan
        DupMode::Max => with.fold(first, |p, x| if x.c > p.c { x } else { p }),
        // terakhir difoto: waktu sama -> yang di urutan belakang menang
        DupMode::Last => with.fold(first, |p, x| if x.tk >= p.tk { x } else { p }),
    })
}

fn dup_text(a: &[Cand]) -> String {
    if a.len() > 1 {
        a.iter()
            .map(|x| x.c.map_or("gagal".to_string(), |c| c.to_string()))
            .collect::<Vec<_>>()
            .join(" / ")
    } else {
        String::new()
    }
}

pub const GROUPS: [&str; 4] = ["A", "B", "C", "D"];

pub fn reconcile(input: &ReconInput) -> ReconOutput {
    let mut bad: Vec<String> = Vec::new();
    let mut fm: HashMap<String, Vec<Cand>> = HashMap::new();
    for p in &input.photos {
        match vkey(&p.n) {
            None => bad.push(p.n.clone()),
            Some(k) => fm.entry(k).or_default().push(Cand {
                n: p.n.clone(),
                c: p.c,
                t: p.t.clone(),
                tk: vtk(&p.t),
            }),
        }
    }

    let vset: std::collections::HashSet<&str> =
        input.vouchers.iter().map(|v| v.k.as_str()).collect();
    let (mut lo, mut hi) = (1_000_000_000_i64, 0_i64);
    for v in &input.vouchers {
        let k: i64 = v.k.parse().unwrap_or(0);
        lo = lo.min(k);
        hi = hi.max(k);
    }

    let empty: Vec<Cand> = Vec::new();
    let mut rows: Vec<Row> = input
        .vouchers
        .iter()
        .map(|v| {
            let a = fm.get(&v.k).unwrap_or(&empty);
            let p = if a.is_empty() { None } else { pick(a, input.mode) };
            let cnt = p.and_then(|x| x.c);
            let d = cnt.map(|c| c - v.qty);
            let st = if a.is_empty() {
                "no"
            } else if p.is_none() {
                "ocr"
            } else {
                match d {
                    Some(x) if x > 0 => "cl",
                    Some(x) if x < 0 => "wl",
                    _ => "ok",
                }
            };
            Row {
                no: v.k.clone(),
                tgl: v.tgl.clone(),
                sh: v.sh.clone(),
                gr: v.gr.clone(),
                item: v.item.clone(),
                mc: v.mc.clone(),
                lo: v.lo.clone(),
                pic: v.pic.clone(),
                qty: Some(v.qty),
                n: a.len(),
                cnt,
                ft: match p {
                    Some(x) => x.t.clone(),
                    None => a.first().map(|x| x.t.clone()).unwrap_or_default(),
                },
                fname: a.iter().map(|x| x.n.as_str()).collect::<Vec<_>>().join(", "),
                dup: dup_text(a),
                d,
                st,
            }
        })
        .collect();

    let mut out_of_range = 0usize;
    let mut orphans: Vec<Row> = Vec::new();
    for (k, a) in &fm {
        if vset.contains(k.as_str()) {
            continue;
        }
        let kn: i64 = k.parse().unwrap_or(0);
        if kn < lo || kn > hi {
            out_of_range += 1;
            continue;
        }
        let p = pick(a, input.mode);
        orphans.push(Row {
            no: k.clone(),
            tgl: String::new(),
            sh: String::new(),
            gr: String::new(),
            item: String::new(),
            mc: String::new(),
            lo: String::new(),
            pic: String::new(),
            qty: None,
            n: a.len(),
            cnt: p.and_then(|x| x.c),
            ft: a[0].t.clone(),
            fname: a.iter().map(|x| x.n.as_str()).collect::<Vec<_>>().join(", "),
            dup: dup_text(a),
            d: None,
            st: "or",
        });
    }
    rows.extend(orphans);
    rows.sort_by(|a, b| a.no.cmp(&b.no)); // stabil

    let issues = checks(&input.vouchers, &rows, &bad, out_of_range);
    ReconOutput { rows, bad, out_of_range, issues }
}

/// Pemeriksaan data otomatis (vChk).
pub fn checks(vouchers: &[Voucher], rows: &[Row], bad: &[String], out_of_range: usize) -> Vec<Issue> {
    let mut a: Vec<Issue> = Vec::new();
    let mut push = |lv: &'static str, t: String, d: String, fx: &str| {
        a.push(Issue { lv, t, d, fx: fx.to_string() });
    };

    let no_g = vouchers.iter().filter(|v| !GROUPS.contains(&v.gr.as_str())).count();
    if no_g > 0 {
        push("warn", format!("{no_g} voucher tanpa Grup A–D yang valid"),
            "Voucher ini tidak terlihat oleh Team Shift karena grupnya kosong atau tidak dikenali.".into(),
            "Periksa kolom Group di laporan WMS (A, B, C, atau D) lalu impor ulang.");
    }
    let no_d = vouchers.iter().filter(|v| v.tgl.is_empty()).count();
    if no_d > 0 {
        push("warn", format!("{no_d} voucher tanpa tanggal"),
            "Filter tanggal dan pengelompokan per shift tidak akurat untuk voucher ini.".into(),
            "Pastikan kolom Tgl Voucher terisi di laporan WMS.");
    }
    let q0 = vouchers.iter().filter(|v| v.qty == 0).count();
    if q0 > 0 {
        push("warn", format!("{q0} voucher dengan Qty 0 atau bukan angka"),
            "Perbandingan dengan count foto jadi tidak berarti.".into(),
            "Cek kolom Qty di laporan WMS.");
    }
    let uniq: std::collections::HashSet<&str> = vouchers.iter().map(|v| v.k.as_str()).collect();
    let dv = vouchers.len() - uniq.len();
    if dv > 0 {
        push("warn", format!("{dv} nomor voucher muncul lebih dari sekali"),
            "Qty tiap baris dihitung terpisah sehingga total bisa membengkak.".into(),
            "Hapus baris ganda di laporan WMS lalu impor ulang.");
    }
    if !bad.is_empty() {
        let sample = bad.iter().take(3).cloned().collect::<Vec<_>>().join(", ");
        push("warn", format!("{} nama foto tidak terbaca 7 angka", bad.len()),
            format!("Contoh: {sample}. Foto ini diabaikan."),
            "Perbaiki penamaan foto agar diawali 7 digit nomor voucher.");
    }
    let o = rows.iter().filter(|r| r.st == "ocr").count();
    if o > 0 {
        push("warn", format!("{o} foto gagal dibaca (count kosong)"),
            "Voucher terkait berstatus OCR gagal.".into(),
            "Foto ulang atau isi Total Count manual di rekap, lalu impor ulang.");
    }
    let orp = rows.iter().filter(|r| r.st == "or").count();
    if orp > 0 {
        push("info", format!("{orp} foto tanpa voucher"),
            "Nomor ada dalam rentang voucher tetapi tidak ada di laporan.".into(),
            "Cek salah ketik nomor, atau pastikan laporan WMS lengkap.");
    }
    if out_of_range > 0 {
        push("info", format!("{} foto di luar rentang nomor voucher", fmt_id(out_of_range as i64)),
            "Tidak ditampilkan, biasanya dari periode lain.".into(),
            "Abaikan bila memang beda periode.");
    }
    let vr: Vec<&Row> = rows.iter().filter(|r| r.st != "or").collect();
    let nf = vr.iter().filter(|r| r.st == "no").count();
    if !vr.is_empty() && (nf as f64) / (vr.len() as f64) > 0.3 {
        let pct = ((nf as f64) / (vr.len() as f64) * 100.0 + 0.5).floor() as i64;
        push("warn", format!("{pct}% voucher belum ada foto"),
            "Terlalu banyak untuk kondisi normal, rekap foto kemungkinan belum lengkap atau beda periode.".into(),
            "Pastikan rekap foto mencakup tanggal yang sama dengan laporan voucher.");
    }
    a
}

// ----------------------------------------------------------------------- tes

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn vkey_sesuai_dokumentasi() {
        assert_eq!(vkey("4033996").as_deref(), Some("4033996"));
        assert_eq!(vkey("4033996(1)").as_deref(), Some("4033996"));
        assert_eq!(vkey("23323 54").as_deref(), Some("2332354"));
        assert_eq!(vkey("23323\u{a0}54").as_deref(), Some("2332354"));
        assert_eq!(vkey("  4033996 ").as_deref(), Some("4033996"));
        assert_eq!(vkey("ABC123"), None);
        assert_eq!(vkey("12345"), None);
        assert_eq!(vkey("123-4567"), None);
        assert_eq!(vkey(""), None);
        // lebih dari 7 angka: ambil 7 pertama
        assert_eq!(vkey("40339961234").as_deref(), Some("4033996"));
    }

    #[test]
    fn vpc_membersihkan_pemisah() {
        assert_eq!(vpc(&json!("1.234")), Some(1234));
        assert_eq!(vpc(&json!("1,234")), Some(1234));
        assert_eq!(vpc(&json!(" 1 234 ")), Some(1234));
        assert_eq!(vpc(&json!(12.5)), Some(13));
        assert_eq!(vpc(&json!(-2.5)), Some(-2)); // Math.round JS
        assert_eq!(vpc(&json!("abc")), None);
        assert_eq!(vpc(&json!("")), None);
        assert_eq!(vpc(&json!("12a")), None);
        assert_eq!(vpc(&Value::Null), None);
    }

    #[test]
    fn vtk_bulan_hari_tahun() {
        assert_eq!(vtk("11/20/2026 08:05"), 20261120.0 * 10000.0 + 805.0);
        assert_eq!(vtk("tidak ada waktu"), 0.0);
        assert!(vtk("12/01/2026 10:00") > vtk("11/30/2026 23:59"));
    }

    fn v(k: &str, qty: i64) -> Voucher {
        Voucher { k: k.into(), tgl: "2026-11-20".into(), sh: "1".into(), gr: "A".into(),
            item: "PIPA".into(), mc: String::new(), lo: format!("L{k}"), pic: String::new(), qty }
    }
    fn p(n: &str, c: Option<i64>, t: &str) -> Photo { Photo { n: n.into(), c, t: t.into() } }

    fn run(vs: Vec<Voucher>, ps: Vec<Photo>, mode: DupMode) -> ReconOutput {
        reconcile(&ReconInput { vouchers: vs, photos: ps, mode })
    }

    #[test]
    fn semua_status() {
        let o = run(
            vec![v("1000001", 10), v("1000002", 10), v("1000003", 10), v("1000004", 10), v("1000005", 10)],
            vec![
                p("1000001", Some(10), ""), // ok
                p("1000002", Some(12), ""), // lebih
                p("1000003", Some(8), ""),  // kurang
                p("1000004", None, ""),     // ocr
                // 1000005 tanpa foto
                p("1000003x", Some(1), ""), // abaikan? "1000003x" -> kunci 1000003 (ganda)
                p("1000006", Some(5), ""),  // di dalam rentang? lo=1000001 hi=1000005 -> luar
            ],
            DupMode::Last,
        );
        let st = |no: &str| o.rows.iter().find(|r| r.no == no).unwrap().st;
        assert_eq!(st("1000001"), "ok");
        assert_eq!(st("1000002"), "cl");
        assert_eq!(st("1000004"), "ocr");
        assert_eq!(st("1000005"), "no");
        assert_eq!(o.out_of_range, 1);
    }

    #[test]
    fn foto_ganda_terakhir_dan_terbesar() {
        let ps = vec![
            p("2000001", Some(9), "11/20/2026 08:00"),
            p("2000001(1)", Some(10), "11/20/2026 09:00"),
            p("2000001(2)", None, "11/20/2026 10:00"), // tanpa count: tak boleh dipilih
        ];
        let last = run(vec![v("2000001", 10)], ps.clone(), DupMode::Last);
        assert_eq!(last.rows[0].cnt, Some(10));
        assert_eq!(last.rows[0].st, "ok");
        assert_eq!(last.rows[0].dup, "9 / 10 / gagal");
        assert_eq!(last.rows[0].n, 3);
        let max = run(vec![v("2000001", 10)], vec![p("2000001", Some(12), "11/20/2026 08:00"),
            p("2000001(1)", Some(9), "11/20/2026 09:00")], DupMode::Max);
        assert_eq!(max.rows[0].cnt, Some(12));
        assert_eq!(max.rows[0].st, "cl");
    }

    #[test]
    fn foto_tanpa_voucher_dalam_dan_luar_rentang() {
        let o = run(
            vec![v("3000001", 5), v("3000009", 5)],
            vec![p("3000005", Some(4), ""), p("2999999", Some(1), ""), p("3000010", Some(1), "")],
            DupMode::Last,
        );
        let orphan: Vec<_> = o.rows.iter().filter(|r| r.st == "or").collect();
        assert_eq!(orphan.len(), 1);
        assert_eq!(orphan[0].no, "3000005");
        assert_eq!(o.out_of_range, 2);
    }

    #[test]
    fn nama_foto_tak_terbaca_masuk_bad() {
        let o = run(vec![v("4000001", 1)], vec![p("IMG_01", Some(1), ""), p("4000001", Some(1), "")], DupMode::Last);
        assert_eq!(o.bad, vec!["IMG_01".to_string()]);
        assert!(o.issues.iter().any(|i| i.t.contains("tidak terbaca 7 angka")));
    }

    #[test]
    fn persiapan_voucher_dan_foto() {
        let raw: Vec<RawVoucher> = serde_json::from_value(json!([
            {"no": "4033996", "qty": "1.200", "gr": "A", "tgl": "2026-11-20"},
            {"no": "TOTAL", "qty": "9999"},
            {"no": 4033997, "qty": 5.0},
        ])).unwrap();
        let pv = prepare_vouchers(&raw);
        assert_eq!(pv.vouchers.len(), 2);
        assert_eq!(pv.skipped, 1);
        assert_eq!(pv.vouchers[0].qty, 1200);
        assert_eq!(pv.vouchers[1].k, "4033997");

        let rp: Vec<RawPhoto> = serde_json::from_value(json!([
            {"n": "4033996", "c": "10", "t": "11/20/2026 08:00"},
            {"n": "  ", "c": "10"},
            {"n": "4033997", "c": null},
        ])).unwrap();
        let pp = prepare_photos(&rp);
        assert_eq!(pp.photos.len(), 2);
        assert_eq!(pp.no_count, 1);
    }

    #[test]
    fn peringatan_lebih_dari_30_persen_tanpa_foto() {
        let o = run(vec![v("5000001", 1), v("5000002", 1), v("5000003", 1)], vec![p("5000001", Some(1), "")], DupMode::Last);
        assert!(o.issues.iter().any(|i| i.t == "67% voucher belum ada foto"));
    }

    #[test]
    fn format_ribuan() {
        assert_eq!(fmt_id(1234567), "1.234.567");
        assert_eq!(fmt_id(12), "12");
        assert_eq!(fmt_id(-1500), "-1.500");
    }
}
