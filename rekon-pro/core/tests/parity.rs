//! Tes paritas: hasil inti Rust harus identik dengan kode asli Rekon v4.
//! Fixture dibuat oleh `tools/gen-fixtures.mjs` dari fungsi asli di HTML.

use rekon_core::engine::*;
use serde_json::Value;

#[test]
fn identik_dengan_kode_asli_v4() {
    let cases: Vec<Value> =
        serde_json::from_str(include_str!("../../fixtures/parity.json")).expect("fixture rusak");
    assert!(cases.len() >= 30, "fixture terlalu sedikit");

    let ext: Value = serde_json::from_str(include_str!("../../fixtures/ext-issues.json")).expect("ext rusak");
    for c in &cases {
        let name = c["name"].as_str().unwrap();
        let exp = &c["expected"];

        let raw_v: Vec<RawVoucher> = serde_json::from_value(c["vouchers"].clone()).unwrap();
        let raw_p: Vec<RawPhoto> = serde_json::from_value(c["photos"].clone()).unwrap();
        let mode: DupMode = serde_json::from_value(c["mode"].clone()).unwrap();

        let pv = prepare_vouchers(&raw_v);
        assert_eq!(serde_json::to_value(&pv).unwrap(), exp["prepared"], "{name}: persiapan voucher");

        let pp = prepare_photos(&raw_p);
        assert_eq!(serde_json::to_value(&pp).unwrap(), exp["photos"], "{name}: persiapan foto");

        let out = reconcile(&ReconInput { vouchers: pv.vouchers, photos: pp.photos, mode, date_order: DateOrderOpt::Auto });
        let got = serde_json::to_value(&out).unwrap();

        assert_eq!(got["rows"], exp["rows"], "{name}: baris hasil");
        assert_eq!(got["bad"], exp["bad"], "{name}: nama foto tak terbaca");
        assert_eq!(got["out_of_range"], exp["out_of_range"], "{name}: di luar rentang");
        // Kontrak: peringatan v4 tidak berubah dan tetap berurutan; hanya peringatan waktu foto yang boleh ditambahkan di belakangnya.
        let (g, e) = (got["issues"].as_array().unwrap(), exp["issues"].as_array().unwrap());
        assert_eq!(&g[..e.len()], &e[..], "{name}: peringatan data v4");
        for extra in &g[e.len()..] {
            let title = extra["t"].as_str().unwrap();
            assert!(title.contains("berfoto ganda") || title.contains("Format tanggal foto"), "{name}: peringatan tak dikenal: {title}");
        }
        // Kunci: peringatan tambahan identik dengan yang dihasilkan mesin TypeScript.
        let want = ext.get(name).cloned().unwrap_or(Value::Array(vec![]));
        assert_eq!(Value::Array(g[e.len()..].to_vec()), want, "{name}: peringatan tambahan");
    }
}

#[test]
fn vektor_waktu_sama_dengan_typescript() {
    let vs: Vec<Value> = serde_json::from_str(include_str!("../../fixtures/time-vectors.json")).expect("vektor rusak");
    assert!(vs.len() > 30);
    for v in &vs {
        let t = v["t"].as_str().unwrap();
        let order = if v["order"] == "dmy" { DateOrder::Dmy } else { DateOrder::Mdy };
        assert_eq!(vtk_with(t, order), v["key"].as_f64().unwrap(), "vektor {t:?} [{}]", v["order"]);
    }
}

#[test]
fn kasus_v5_tulisan_tangan() {
    let cases: Vec<Value> = serde_json::from_str(include_str!("../../fixtures/v5-cases.json")).expect("v5 rusak");
    assert!(cases.len() >= 10);
    for c in &cases {
        let name = c["name"].as_str().unwrap();
        let input: ReconInput = serde_json::from_value(serde_json::json!({
            "vouchers": c["vouchers"], "photos": c["photos"], "mode": c["mode"]
        })).expect("input");
        let out = reconcile(&input);
        let rows: Vec<Value> = out.rows.iter().filter(|r| r.st != "or").map(|r| serde_json::json!({"no": r.no, "st": r.st, "cnt": r.cnt, "n": r.n})).collect();
        assert_eq!(Value::Array(rows), c["expect"], "{name}: baris");
        assert_eq!(serde_json::to_value(&out.bad).unwrap(), c["bad"], "{name}: nama tidak terbaca");
    }
}
