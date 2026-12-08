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
/// Cadangan untuk nama foto yang ditolak v4: satu-satunya deretan TEPAT 7 angka di mana pun dalam nama.
/// Dua nomor berbeda -> tidak terbaca (agar tidak salah cocok).
fn vkey_loose(raw: &str) -> Option<String> {
    let b = raw.as_bytes();
    let mut found: Option<&str> = None;
    let mut i = 0;
    while i < b.len() {
        if b[i].is_ascii_digit() {
            let mut j = i;
            while j < b.len() && b[j].is_ascii_digit() { j += 1; }
            if j - i == 7 {
                let r = &raw[i..j];
                if let Some(f) = found { if f != r { return None; } }
                found = Some(r);
            }
            i = j;
        } else {
            i += 1;
        }
    }
    found.map(|x| x.to_string())
}

/// Nomor voucher dari NAMA FOTO (dibuat manusia/kamera): v4 dulu, lalu pembaca toleran.
pub fn photo_key(raw: &str) -> Option<String> {
    vkey(raw).or_else(|| vkey_loose(raw))
}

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

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum DateOrder { Mdy, Dmy }

/// none: tak ada tanggal bergaris miring; clear: urutan terbukti dari data; ambiguous: semua <= 12 (ditebak); mixed: bukti bertentangan.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum OrderState { None, Clear, Ambiguous, Mixed }

fn re_iso() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?:^|[^0-9])([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:[T\s]+([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?)?").unwrap()
    })
}

fn re_slash() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"([0-9]+)[^0-9]([0-9]+)[^0-9]([0-9]{4})(?:[^0-9]+([0-9]{1,2})[:.]([0-9]{2})(?:[:.]([0-9]{2}))?\s*([AaPp][Mm])?)?").unwrap()
    })
}

/// Bulan berbentuk nama (Indonesia/Inggris): "7 Des 2026 08:05", "07-Okt-2026", "Rabu, 7 Desember 2026 8.05 PM".
fn re_text() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"([0-9]{1,2})[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+([0-9]{4})(?:[^0-9]+([0-9]{1,2})[:.]([0-9]{2})(?:[:.]([0-9]{2}))?\s*([AaPp][Mm])?)?").unwrap()
    })
}

fn month_num(name: &str) -> Option<i64> {
    let k: String = name.chars().take(3).collect::<String>().to_ascii_lowercase();
    Some(match k.as_str() {
        "jan" => 1, "feb" => 2, "mar" => 3, "apr" => 4, "mei" | "may" => 5, "jun" => 6, "jul" => 7,
        "agu" | "agt" | "aug" => 8, "sep" => 9, "okt" | "oct" => 10, "nov" => 11, "des" | "dec" => 12,
        _ => return None,
    })
}

fn is_serial_text(s: &str) -> bool {
    let mut parts = s.splitn(2, '.');
    let int = parts.next().unwrap_or("");
    let frac = parts.next();
    !int.is_empty()
        && int.bytes().all(|b| b.is_ascii_digit())
        && frac.map_or(true, |f| !f.is_empty() && f.bytes().all(|b| b.is_ascii_digit()))
}

struct Parts { y: i64, m: i64, d: i64, hh: i64, mi: i64, ss: i64 }

/// Nomor seri Excel (hari sejak 1899-12-30) -> tanggal-jam, aljabar bilangan bulat (bebas zona waktu).
fn from_serial(v: f64) -> Parts {
    let days = v.floor();
    let mut secs = ((v - days) * 86400.0).round() as i64;
    let mut z = days as i64 - 25569 + 719468;
    if secs >= 86400 { secs -= 86400; z += 1; }
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    Parts { y: yoe + era * 400 + if m <= 2 { 1 } else { 0 }, m, d, hh: secs / 3600, mi: (secs % 3600) / 60, ss: secs % 60 }
}

fn parse_time(t: &str, order: DateOrder) -> Option<Parts> {
    let s = t.trim();
    if s.is_empty() { return None; }
    let num = |c: &regex::Captures, i: usize| c.get(i).map_or(0_i64, |m| m.as_str().parse::<i64>().unwrap_or(0));
    let p = if is_serial_text(s) {
        let v: f64 = s.parse().ok()?;
        if (20000.0..80000.0).contains(&v) { from_serial(v) } else { return None; }
    } else if let Some(c) = re_iso().captures(s) {
        Parts { y: num(&c, 1), m: num(&c, 2), d: num(&c, 3), hh: num(&c, 4), mi: num(&c, 5), ss: num(&c, 6) }
    } else if let Some(c) = re_text().captures(s) {
        let mut hh = num(&c, 4);
        if let Some(ap) = c.get(7) {
            if hh < 1 || hh > 12 { return None; }
            let pm = ap.as_str().eq_ignore_ascii_case("pm");
            if pm && hh < 12 { hh += 12; }
            if !pm && hh == 12 { hh = 0; }
        }
        let mon = month_num(c.get(2).unwrap().as_str())?;
        Parts { y: num(&c, 3), m: mon, d: num(&c, 1), hh, mi: num(&c, 5), ss: num(&c, 6) }
    } else if let Some(c) = re_slash().captures(s) {
        let (a, b) = (num(&c, 1), num(&c, 2));
        let mut hh = num(&c, 4);
        if let Some(ap) = c.get(7) {
            if hh < 1 || hh > 12 { return None; }
            let pm = ap.as_str().eq_ignore_ascii_case("pm");
            if pm && hh < 12 { hh += 12; }
            if !pm && hh == 12 { hh = 0; }
        }
        let (m, d) = if order == DateOrder::Mdy { (a, b) } else { (b, a) };
        Parts { y: num(&c, 3), m, d, hh, mi: num(&c, 5), ss: num(&c, 6) }
    } else {
        return None;
    };
    if p.m < 1 || p.m > 12 || p.d < 1 || p.d > 31 || p.hh > 23 || p.mi > 59 || p.ss > 59 { return None; }
    Some(p)
}

/// Kunci urut waktu foto (tahun, bulan, hari, jam, menit, detik); 0 bila tak terbaca.
/// Mengenali ISO, tanggal bergaris miring (urutan menurut `order`), AM/PM, detik, dan nomor seri Excel.
pub fn vtk_with(t: &str, order: DateOrder) -> f64 {
    match parse_time(t, order) {
        None => 0.0,
        Some(p) => (((p.y * 100 + p.m) * 100 + p.d) * 1_000_000 + p.hh * 10_000 + p.mi * 100 + p.ss) as f64,
    }
}

/// Bulan/hari/tahun (bawaan).
pub fn vtk(t: &str) -> f64 { vtk_with(t, DateOrder::Mdy) }

/// Simpulkan urutan tanggal bergaris miring dari seluruh data.
pub fn infer_date_order<'a>(times: impl Iterator<Item = &'a str>) -> (DateOrder, OrderState) {
    let (mut seen, mut day_first, mut month_first) = (0, 0, 0);
    for t in times {
        let s = t.trim();
        if s.is_empty() || is_serial_text(s) || re_iso().is_match(s) { continue; }
        let Some(c) = re_slash().captures(s) else { continue };
        seen += 1;
        let a: i64 = c[1].parse().unwrap_or(0);
        let b: i64 = c[2].parse().unwrap_or(0);
        if a > 12 && b <= 12 { day_first += 1; } else if b > 12 && a <= 12 { month_first += 1; }
    }
    if seen == 0 { (DateOrder::Mdy, OrderState::None) }
    else if day_first > 0 && month_first > 0 { (DateOrder::Mdy, OrderState::Mixed) }
    else if day_first > 0 { (DateOrder::Dmy, OrderState::Clear) }
    else if month_first > 0 { (DateOrder::Mdy, OrderState::Clear) }
    else { (DateOrder::Mdy, OrderState::Ambiguous) }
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
    Newest,
    Last,
    Max,
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Default)]
#[serde(rename_all = "lowercase")]
pub enum DateOrderOpt {
    #[default]
    Auto,
    Mdy,
    Dmy,
}

#[derive(Deserialize, Debug)]
pub struct ReconInput {
    pub vouchers: Vec<Voucher>,
    pub photos: Vec<Photo>,
    pub mode: DupMode,
    /// Urutan tanggal bergaris miring pada waktu foto. Bawaan "auto": disimpulkan dari data.
    #[serde(default)]
    pub date_order: DateOrderOpt,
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
    // "newest": foto paling baru menang, walau count-nya gagal terbaca (status OCR gagal).
    if mode == DupMode::Newest {
        let mut it = a.iter();
        let first = it.next()?;
        return Some(it.fold(first, |p, x| if x.tk >= p.tk { x } else { p }));
    }
    let mut with = a.iter().filter(|x| x.c.is_some());
    let first = with.next()?;
    Some(match mode {
        // terbesar: seri -> yang lebih dulu bertahan
        DupMode::Max => with.fold(first, |p, x| if x.c > p.c { x } else { p }),
        // terakhir difoto: waktu sama -> yang di urutan belakang menang
        DupMode::Last | DupMode::Newest => with.fold(first, |p, x| if x.tk >= p.tk { x } else { p }),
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
    let (order, state) = match input.date_order {
        DateOrderOpt::Mdy => (DateOrder::Mdy, OrderState::Clear),
        DateOrderOpt::Dmy => (DateOrder::Dmy, OrderState::Clear),
        DateOrderOpt::Auto => infer_date_order(input.photos.iter().map(|p| p.t.as_str())),
    };
    let mut bad: Vec<String> = Vec::new();
    let mut fm: HashMap<String, Vec<Cand>> = HashMap::new();
    for p in &input.photos {
        match photo_key(&p.n) {
            None => bad.push(p.n.clone()),
            Some(k) => fm.entry(k).or_default().push(Cand {
                n: p.n.clone(),
                c: p.c,
                t: p.t.clone(),
                tk: vtk_with(&p.t, order),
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
            } else if cnt.is_none() {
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

    let mut issues = checks(&input.vouchers, &rows, &bad, out_of_range);
    issues.extend(time_issues(&fm, &vset, input.mode, order, state));
    ReconOutput { rows, bad, out_of_range, issues }
}

/// Pemeriksaan data otomatis (vChk).
/// Peringatan jujur bila pilihan "foto terakhir" bergantung pada tebakan atau urutan baris.
fn time_issues(fm: &HashMap<String, Vec<Cand>>, vset: &std::collections::HashSet<&str>, mode: DupMode, order: DateOrder, state: OrderState) -> Vec<Issue> {
    let mut a: Vec<Issue> = Vec::new();
    let mk = |t: String, d: &str, fx: &str| Issue { lv: "warn", t, d: d.to_string(), fx: fx.to_string() };
    if state == OrderState::Mixed {
        a.push(mk("Format tanggal foto tidak konsisten".into(),
            "Ada tanggal yang jelas berformat hari/bulan dan ada yang jelas bulan/hari. Pemilihan foto terakhir bisa keliru.",
            "Samakan format kolom Tanggal Foto di rekap, lalu impor ulang."));
    }
    if mode == DupMode::Max { return a; }
    let other = if order == DateOrder::Mdy { DateOrder::Dmy } else { DateOrder::Mdy };
    let (mut unreadable, mut dependent) = (0, 0);
    for (k, cands) in fm {
        if !vset.contains(k.as_str()) { continue; }
        let w: Vec<&Cand> = cands.iter().filter(|x| mode == DupMode::Newest || x.c.is_some()).collect();
        if w.len() < 2 { continue; }
        if w.iter().any(|x| x.tk == 0.0) { unreadable += 1; continue; }
        if state != OrderState::Ambiguous { continue; }
        let last = |o: DateOrder| {
            let mut best = 0;
            for i in 1..w.len() { if vtk_with(&w[i].t, o) >= vtk_with(&w[best].t, o) { best = i; } }
            best
        };
        if last(order) != last(other) { dependent += 1; }
    }
    if unreadable > 0 {
        a.push(mk(format!("{unreadable} voucher berfoto ganda tanpa waktu foto yang terbaca"),
            "Foto terakhir dipilih berdasarkan urutan baris, bukan waktu foto.",
            "Pastikan kolom Tanggal Foto terisi dengan tanggal dan jam yang valid."));
    }
    if dependent > 0 {
        a.push(mk(format!("{dependent} voucher berfoto ganda bergantung pada format tanggal"),
            "Tanggal seperti 07/12/2026 bisa dibaca hari/bulan atau bulan/hari. Saat ini dibaca bulan/hari/tahun.",
            "Gunakan format tahun-bulan-hari (2026-12-07 15:00) di kolom Tanggal Foto agar pasti."));
    }
    a
}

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
        assert_eq!(vtk("11/20/2026 08:05"), 20261120.0 * 1_000_000.0 + 80500.0);
        assert_eq!(vtk("tidak ada waktu"), 0.0);
        assert!(vtk("12/01/2026 10:00") > vtk("11/30/2026 23:59"));
    }

    fn v(k: &str, qty: i64) -> Voucher {
        Voucher { k: k.into(), tgl: "2026-11-20".into(), sh: "1".into(), gr: "A".into(),
            item: "PIPA".into(), mc: String::new(), lo: format!("L{k}"), pic: String::new(), qty }
    }
    fn p(n: &str, c: Option<i64>, t: &str) -> Photo { Photo { n: n.into(), c, t: t.into() } }

    fn run(vs: Vec<Voucher>, ps: Vec<Photo>, mode: DupMode) -> ReconOutput {
        reconcile(&ReconInput { vouchers: vs, photos: ps, mode, date_order: DateOrderOpt::Auto })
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
