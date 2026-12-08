// Usage: npm run build && node tools/e2e-operator.cjs  (needs playwright)
const {chromium}=require("playwright");const {spawn}=require("child_process");
(async()=>{const srv=spawn("npx",["vite","preview","--port","4181","--strictPort"],{stdio:"ignore"});
await new Promise(r=>setTimeout(r,8000));const b=await chromium.launch();let bad=0;
const ck=(n,o)=>{if(!o)bad++;console.log(o?"PASS":"FAIL",n)};
for(const [n,w,h] of [["portrait",390,844],["landscape",844,390]]){
const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});const p=await c.newPage();
await p.goto("http://localhost:4181/");await p.waitForSelector("#vList");
ck(n+" no hscroll",await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
ck(n+" font>=16",await p.evaluate(()=>parseFloat(getComputedStyle(document.body).fontSize)>=16));
await p.goto("http://localhost:4181/#/data");await p.waitForTimeout(500);
await p.click("[data-act=reset]:visible",{timeout:5000});
ck(n+" styled dialog",await p.locator("#dlg").count()===1);
await p.click("[data-act=dlg-ok]");ck(n+" dialog closed",await p.locator("#dlg").count()===0);
await c.close();}
await b.close();srv.kill();process.exit(bad?1:0)})();
