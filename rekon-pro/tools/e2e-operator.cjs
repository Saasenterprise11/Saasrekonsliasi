const {chromium}=require("playwright");const {spawn}=require("child_process");
(async()=>{const srv=spawn("npx",["vite","preview","--port","4180","--strictPort"],{cwd:"work/Saasrekonsliasi/rekon-pro",stdio:"ignore"});
await new Promise(r=>setTimeout(r,8000));const b=await chromium.launch();
const ck=(n,o)=>console.log(o?"PASS":"FAIL",n);
for(const [n,w,h] of [["portrait",390,844],["landscape",844,390]]){
const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true});const p=await c.newPage();
await p.goto("http://localhost:4180/");
await p.waitForSelector("#vList");await p.waitForTimeout(500);
ck(n+" no hscroll",await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
ck(n+" font>=15",await p.evaluate(()=>parseFloat(getComputedStyle(document.body).fontSize)>=16));
if(w<640)await p.click("details:has(summary:text('Filter')) summary");ck(n+" filter selects visible",await p.locator("select[data-chg=dt]:visible").count()===1);
await p.locator("#vList [data-act=open]:visible").first().click();await p.waitForTimeout(400);
await p.selectOption("select[data-chg=reason]","Foto diulang");
ck(n+" reason fills note",(await p.inputValue("#note")).includes("Foto diulang"));
await p.screenshot({path:`new-${n}.png`});
await p.click("[data-act=close]:visible").catch(()=>{});
await c.close();}
const c=await b.newContext({viewport:{width:1280,height:800}});const p=await c.newPage();
await p.goto("http://localhost:4180/");await p.waitForSelector("#vList");
await p.selectOption("#role-lg","admin");await p.waitForTimeout(300);
await p.click("[data-act=vtab][data-k=qad]",{timeout:5000});
await p.click("[data-act=qadfill]",{timeout:5000});await p.waitForTimeout(300);
ck("qadfill toast",(await p.textContent("#toast")).includes("QAD"));
await p.goto("http://localhost:4180/#/data");await p.waitForTimeout(500);
await p.click("[data-act=reset]:visible",{timeout:5000}).catch(()=>{});
ck("styled dialog",await p.locator("#dlg").count()===1);
await p.click("[data-act=dlg-ok]",{timeout:3000});ck("dialog closed",await p.locator("#dlg").count()===0);
await b.close();srv.kill();process.exit(0)})();