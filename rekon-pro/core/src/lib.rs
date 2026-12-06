//! rekon-core: inti rekonsiliasi Rekon.
//!
//! Batas JS ⇄ WASM memakai string JSON supaya sederhana dan mudah diuji:
//! tiap fungsi menerima JSON dan mengembalikan JSON.

pub mod engine;

use engine::{RawPhoto, RawVoucher, ReconInput};
use wasm_bindgen::prelude::*;

fn to_json<T: serde::Serialize>(v: &T) -> String {
    serde_json::to_string(v).unwrap_or_else(|e| format!("{{\"error\":\"{e}\"}}"))
}

/// Versi inti (untuk ditampilkan di UI).
#[wasm_bindgen]
pub fn core_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Baris voucher mentah -> voucher valid + jumlah baris yang dilewati.
#[wasm_bindgen]
pub fn prepare_vouchers(json: &str) -> String {
    match serde_json::from_str::<Vec<RawVoucher>>(json) {
        Ok(raw) => to_json(&engine::prepare_vouchers(&raw)),
        Err(e) => format!("{{\"error\":\"{e}\"}}"),
    }
}

/// Baris foto mentah -> foto valid + jumlah foto tanpa count.
#[wasm_bindgen]
pub fn prepare_photos(json: &str) -> String {
    match serde_json::from_str::<Vec<RawPhoto>>(json) {
        Ok(raw) => to_json(&engine::prepare_photos(&raw)),
        Err(e) => format!("{{\"error\":\"{e}\"}}"),
    }
}

/// Rekonsiliasi lengkap: baris hasil, foto tak terbaca, di luar rentang, dan peringatan data.
#[wasm_bindgen]
pub fn reconcile(json: &str) -> String {
    match serde_json::from_str::<ReconInput>(json) {
        Ok(input) => to_json(&engine::reconcile(&input)),
        Err(e) => format!("{{\"error\":\"{e}\"}}"),
    }
}
