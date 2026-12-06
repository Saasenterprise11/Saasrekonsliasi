// Membuat fixtures/parity.json: kasus acak + hasil yang dihitung oleh kode ASLI
// dari "Rekon Enterprise v4.html" (fungsi di bawah disalin apa adanya).
// Fixture ini dipakai oleh tes Rust dan tes TypeScript supaya ketiganya identik.
//
// Jalankan ulang:  npm run fixtures
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/* ===================== KODE ASLI (v4) — jangan diubah ===================== */
const GROUPS = ["A", "B", "C", "D"];
const fmt = (n) => Number(n).toLocaleString("id-ID");
function vKey(n){let d="";for(const c of String(n==null?"":n).trim()){if(c>="0"&&c<="9"){d+=c;if(d.length===7)return d}else if(c!==" "&&c!==" ")break}return null}
function vTk(t){const m=String(t||"").match(/(\d+)\D(\d+)\D(\d{4})\D+(\d+):(\d+)/);return m?((((+m[3])*100+(+m[1]))*100+(+m[2]))*10000+(+m[4])*100+(+m[5])):0}
function vPc(x){if(typeof x==="number")return Math.round(x);if(x==null)return null;const s=String(x).replace(/[.,\s]/g,"");return /^\d+$/.test(s)?+s:null}
function origCalc(VS){
  const fm=new Map();VS.BAD=[];
  VS.f.forEach(r=>{const k=vKey(r.n);if(!k){VS.BAD.push(r.n);return}if(!fm.has(k))fm.set(k,[]);fm.get(k).push({n:r.n,c:r.c,t:r.t,tk:vTk(r.t)})});
  const pick=a=>{const w=a.filter(x=>x.c!=null);if(!w.length)return null;return VS.md==="max"?w.reduce((p,x)=>x.c>p.c?x:p):w.reduce((p,x)=>x.tk>=p.tk?x:p)};
  const dupT=a=>a.length>1?a.map(x=>x.c==null?"gagal":x.c).join(" / "):"";
  const vs=new Set(VS.v.map(v=>v.k));let lo=1e9,hi=0;VS.v.forEach(v=>{lo=Math.min(lo,+v.k);hi=Math.max(hi,+v.k)});
  const rows=VS.v.map(v=>{const a=fm.get(v.k)||[],p=a.length?pick(a):null,o={...v,no:v.k,n:a.length,cnt:p?p.c:null,ft:p?p.t:(a[0]?a[0].t:""),fn:a.map(x=>x.n).join(", "),dup:dupT(a)};
    o.d=p?p.c-v.qty:null;o.st=!a.length?"no":!p?"ocr":o.d>0?"cl":o.d<0?"wl":"ok";return o});
  const orph=[];VS.OUT=0;
  fm.forEach((a,k)=>{if(vs.has(k))return;if(+k<lo||+k>hi){VS.OUT++;return}const p=pick(a);
    orph.push({k,no:k,tgl:"",sh:"",gr:"",item:"",qty:null,n:a.length,cnt:p?p.c:null,ft:a[0].t,fn:a.map(x=>x.n).join(", "),d:null,st:"or",dup:dupT(a)})});
  VS.R=rows.concat(orph).sort((a,b)=>a.no<b.no?-1:1);
  VS.ci=origChk(VS);
}
function origChk(VS){const a=[],R=VS.R,V=VS.v;
  const noG=V.filter(v=>!GROUPS.includes(v.gr)).length;
  if(noG)a.push({lv:"warn",t:noG+" voucher tanpa Grup A–D yang valid",d:"Voucher ini tidak terlihat oleh Team Shift karena grupnya kosong atau tidak dikenali.",fx:"Periksa kolom Group di laporan WMS (A, B, C, atau D) lalu impor ulang."});
  const noD=V.filter(v=>!v.tgl).length;if(noD)a.push({lv:"warn",t:noD+" voucher tanpa tanggal",d:"Filter tanggal dan pengelompokan per shift tidak akurat untuk voucher ini.",fx:"Pastikan kolom Tgl Voucher terisi di laporan WMS."});
  const q0=V.filter(v=>!v.qty).length;if(q0)a.push({lv:"warn",t:q0+" voucher dengan Qty 0 atau bukan angka",d:"Perbandingan dengan count foto jadi tidak berarti.",fx:"Cek kolom Qty di laporan WMS."});
  const dv=V.length-new Set(V.map(v=>v.k)).size;if(dv)a.push({lv:"warn",t:dv+" nomor voucher muncul lebih dari sekali",d:"Qty tiap baris dihitung terpisah sehingga total bisa membengkak.",fx:"Hapus baris ganda di laporan WMS lalu impor ulang."});
  if(VS.BAD.length)a.push({lv:"warn",t:VS.BAD.length+" nama foto tidak terbaca 7 angka",d:"Contoh: "+VS.BAD.slice(0,3).join(", ")+". Foto ini diabaikan.",fx:"Perbaiki penamaan foto agar diawali 7 digit nomor voucher."});
  const o=R.filter(r=>r.st==="ocr").length;if(o)a.push({lv:"warn",t:o+" foto gagal dibaca (count kosong)",d:"Voucher terkait berstatus OCR gagal.",fx:"Foto ulang atau isi Total Count manual di rekap, lalu impor ulang."});
  const orp=R.filter(r=>r.st==="or").length;if(orp)a.push({lv:"info",t:orp+" foto tanpa voucher",d:"Nomor ada dalam rentang voucher tetapi tidak ada di laporan.",fx:"Cek salah ketik nomor, atau pastikan laporan WMS lengkap."});
  if(VS.OUT)a.push({lv:"info",t:fmt(VS.OUT)+" foto di luar rentang nomor voucher",d:"Tidak ditampilkan, biasanya dari periode lain.",fx:"Abaikan bila memang beda periode."});
  const vr=R.filter(r=>r.st!=="or"),nf=vr.filter(r=>r.st==="no").length;
  if(vr.length&&nf/vr.length>.3)a.push({lv:"warn",t:Math.round(nf/vr.length*100)+"% voucher belum ada foto",d:"Terlalu banyak untuk kondisi normal, rekap foto kemungkinan belum lengkap atau beda periode.",fx:"Pastikan rekap foto mencakup tanggal yang sama dengan laporan voucher."});
  return a}
/* ========================================================================== */

// PRNG deterministik
let seed = 20261206;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[ri(0, arr.length - 1)];
const p2 = (n) => String(n).padStart(2, "0");

function genCase(i) {
  const nV = ri(4, 70);
  const base = 4000000 + ri(0, 90000) * 10;
  const used = new Set();
  const vouchers = [];
  const keys = [];
  let cur = base;
  for (let j = 0; j < nV; j++) {
    cur += rnd() < 0.15 ? ri(2, 4) : 1;
    if (used.has(cur)) continue;
    used.add(cur);
    keys.push(cur);
    const ks = String(cur);
    const noRaw = rnd() < 0.08 ? ks.slice(0, 5) + " " + ks.slice(5) : rnd() < 0.05 ? cur : ks;
    const qtyChoices = [ri(10, 900), String(ri(10, 900)), ri(1, 9) + "." + String(ri(100, 999)), "", "abc", 0];
    vouchers.push({
      no: noRaw,
      tgl: rnd() < 0.1 ? "" : "2026-11-" + p2(ri(1, 28)),
      sh: pick(["1", "2", "3"]),
      gr: rnd() < 0.1 ? pick(["", "X"]) : pick(GROUPS),
      item: pick(["PIPA A", "PIPA B", "PIPA C"]),
      mc: "MC-" + ri(1, 6),
      lo: "LR-" + ri(100, 999),
      pic: "WL" + ri(10, 40),
      qty: rnd() < 0.85 ? pick(qtyChoices.slice(0, 3)) : pick(qtyChoices),
    });
  }
  // baris voucher tidak valid
  const junk = ri(0, 3);
  for (let j = 0; j < junk; j++) vouchers.splice(ri(0, vouchers.length), 0, { no: pick(["TOTAL", "", "12AB", "123456", "-1234567"]), tgl: "", sh: "", gr: "", item: "", mc: "", lo: "", pic: "", qty: ri(1, 99) });

  const photos = [];
  const lo = Math.min(...keys), hi = Math.max(...keys);
  const time = () => (rnd() < 0.12 ? "" : p2(ri(1, 12)) + "/" + p2(ri(1, 28)) + "/2026 " + p2(ri(0, 23)) + ":" + p2(ri(0, 59)));
  const countV = () => rnd() < 0.1 ? null : pick([ri(10, 900), String(ri(10, 900)), ri(1, 9) + "," + String(ri(100, 999)), "", "abc"]);
  for (const k of keys) {
    const r = rnd();
    if (r < 0.12) continue; // tanpa foto
    const q = vouchers.find((v) => String(v.no).replace(/\s/g, "") === String(k));
    const base_c = q ? vPc(q.qty) : null;
    const mk = (suffix) => ({ n: String(k) + suffix, c: base_c != null && rnd() < 0.6 ? base_c + pick([0, 0, 0, 10, -5]) : countV(), t: time() });
    photos.push(mk(""));
    if (rnd() < 0.2) photos.push(mk("(1)"));
    if (rnd() < 0.07) photos.push(mk(" (2)"));
  }
  // foto tanpa voucher (dalam/ luar rentang)
  for (let j = 0; j < ri(0, 4); j++) photos.push({ n: String(ri(lo - 5, hi + 5)), c: ri(1, 99), t: time() });
  // nama foto bermasalah & baris kosong
  for (let j = 0; j < ri(0, 3); j++) photos.push({ n: pick(["IMG_0001", "foto", "123", "  ", ""]), c: ri(1, 9), t: time() });
  // acak urutan
  for (let j = photos.length - 1; j > 0; j--) { const x = ri(0, j); [photos[j], photos[x]] = [photos[x], photos[j]]; }
  return { name: "case-" + i, mode: rnd() < 0.5 ? "last" : "max", vouchers, photos };
}

function expected(c) {
  // persiapan seperti vSetV / vSetF
  const keptRaw = c.vouchers.map((r) => ({ k: vKey(r.no), tgl: r.tgl, sh: r.sh, gr: r.gr, item: r.item, mc: r.mc, lo: r.lo, pic: r.pic, qty: vPc(r.qty) || 0 }));
  const kept = keptRaw.filter((r) => r.k);
  const photos = c.photos.filter((r) => String(r.n == null ? "" : r.n).trim() !== "").map((r) => ({ n: r.n, c: vPc(r.c), t: r.t }));
  const VS = { v: kept, f: photos, md: c.mode, R: [], BAD: [], OUT: 0, ci: [] };
  origCalc(VS);
  const rows = VS.R.map((r) => ({ no: r.no, tgl: r.tgl, sh: r.sh, gr: r.gr, item: r.item, mc: r.mc ?? "", lo: r.lo ?? "", pic: r.pic ?? "", qty: r.qty, n: r.n, cnt: r.cnt, ft: r.ft, fn: r.fn, dup: r.dup, d: r.d, st: r.st }));
  return {
    prepared: { vouchers: kept, skipped: keptRaw.length - kept.length },
    photos: { photos, no_count: photos.filter((p) => p.c == null).length },
    rows, bad: VS.BAD, out_of_range: VS.OUT, issues: VS.ci,
  };
}

const cases = [];
for (let i = 0; i < 60; i++) {
  const c = genCase(i);
  // hindari nomor voucher ganda: urutan hasil sort asli tidak terdefinisi untuk kunci sama
  const keys = c.vouchers.map((v) => vKey(v.no)).filter(Boolean);
  if (new Set(keys).size !== keys.length) continue;
  c.expected = expected(c);
  cases.push(c);
}
const out = join(here, "..", "fixtures", "parity.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(cases));
const stats = {};
for (const c of cases) for (const r of c.expected.rows) stats[r.st] = (stats[r.st] || 0) + 1;
console.log(`${cases.length} kasus ditulis ke fixtures/parity.json`, stats);
