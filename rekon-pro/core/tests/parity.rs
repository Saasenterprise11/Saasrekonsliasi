//! Tes paritas: hasil inti Rust harus identik dengan kode asli Rekon v4.
//! Fixture dibuat oleh `tools/gen-fixtures.mjs` dari fungsi asli di HTML.

use rekon_core::engine::*;
use serde_json::Value;

#[test]
fn identik_dengan_kode_asli_v4() {
    let cases: Vec<Value> =
        serde_json::from_str(include_str!("../../fixtures/parity.json")).expect("fixture rusak");
    assert!(cases.len() >= 30, "fixture terlalu sedikit");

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

        let out = reconcile(&ReconInput { vouchers: pv.vouchers, photos: pp.photos, mode });
        let got = serde_json::to_value(&out).unwrap();

        assert_eq!(got["rows"], exp["rows"], "{name}: baris hasil");
        assert_eq!(got["bad"], exp["bad"], "{name}: nama foto tak terbaca");
        assert_eq!(got["out_of_range"], exp["out_of_range"], "{name}: di luar rentang");
        assert_eq!(got["issues"], exp["issues"], "{name}: peringatan data");
    }
}
