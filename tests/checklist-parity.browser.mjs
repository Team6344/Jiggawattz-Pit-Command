// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Exercise the shipped web surface and the same role picker the tablets use.
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve("dist");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try{
 const out=process.env.SCREENSHOT_DIR||"/tmp/jg5-parity";
 await mkdir(out,{recursive:true});
 for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true});
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin||!url.pathname.startsWith("/app/"))return route.abort();
   const file=resolve(dist,"."+url.pathname.slice(4));
   if(!file.startsWith(dist+sep))return route.abort();
   try{await route.fulfill({body:await readFile(file),contentType:mime[extname(file)]||"application/octet-stream"});}catch{await route.fulfill({status:404,body:""});}
  });
  await ctx.addInitScript(()=>{
   if(window.top!==window)return;
   window.PitCommandNativeClockSample={source:"junction",epoch:Date.now(),age:0};
   if(localStorage.getItem("parity-fixture"))return;
   localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"Practice",matches:[{id:"q1",label:"Q1"},{id:"q2",label:"Q2"}]}));
   localStorage.setItem("pitNotes",JSON.stringify({version:2,tasks:[],batteries:[{id:"doc",label:"Doc",status:"ready"}],parts:[],checkins:[]}));
   localStorage.setItem("pitCrewRole","all");localStorage.setItem("pitNotesSection","tasks");localStorage.setItem("parity-fixture","1");
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/app/index.html");
  await page.locator(".pit-notes-tab").first().waitFor();
  await page.evaluate(p=>window.PitCommandNativeLayout({portrait:p,keyboard:false}),height>width);
  assert.equal(await page.locator("html").evaluate(e=>e.classList.contains("portrait-layout")),height>width);
  const upper=r=>page.locator('[data-match-task-role="'+r+'"]');
  const lower=page.locator("[data-match-tasks]");
  const labels=async loc=>loc.locator("label span").allTextContents();
  assert.deepEqual(await labels(upper("mechanical")),await labels(lower));
  assert.deepEqual(await labels(upper("drive")),["Starting position","Auton Selected"]);
  assert.deepEqual(await labels(upper("controls")),["Drive test","Programming changes"]);
  assert.deepEqual(await labels(upper("electrical")),["Electrical / battery","Battery assigned + start voltage"]);
  assert.equal(await page.locator(".desk-checkbox").count(),8);
  // Coach edits the real checklist editor: remove, rename, add and save.
  await page.evaluate(()=>{window.PitCommandClock({source:"junction",epoch:Date.now(),age:0});window.JiggaGridOpenSettings("event");});
  await page.locator("#openRoleChecklists").click();
  const panel=page.locator("#roleChecklistSettings");
  await panel.getByRole("button",{name:"Remove",exact:true}).first().click();
  await panel.getByLabel("Check 1",{exact:true}).fill("Inspect intake guards");
  await panel.getByRole("button",{name:"Add check",exact:true}).click();
  await panel.getByLabel("Check 2",{exact:true}).fill("Check wheel fasteners");
  await panel.getByLabel("Checklist role").selectOption("electrical");
  await panel.getByRole("button",{name:"Add check",exact:true}).click();
  await panel.getByLabel("Check 2",{exact:true}).fill("Inspect battery strap");
  await panel.getByRole("button",{name:"Review changes",exact:true}).click();
  await panel.getByRole("button",{name:"Save checklist for future matches",exact:true}).click();
  await panel.waitFor({state:"hidden"});
  const event=await page.evaluate(()=>window.PitCommandBackup().event);
  assert.equal(event.matches[0].checklist,undefined);
  assert.deepEqual(event.matches[1].checklist.roles.mechanical.map(c=>c.label),["Inspect intake guards","Check wheel fasteners"]);
  await page.evaluate(()=>{const b=window.PitCommandBackup();b.event.matches[0].finished=true;window.PitCommandRestore(b);});
  await page.reload();await page.locator(".desk-checkbox").first().waitFor();
  await page.evaluate(p=>window.PitCommandNativeLayout({portrait:p,keyboard:false}),height>width);
  async function role(value){
   await page.locator("#settingsBtn").click();await page.locator("#pitCrewRole").selectOption(value);await page.locator("#closeSettingsBtn").click();
  }
  await role("mechanical");
  assert.deepEqual(await labels(upper("mechanical")),["Inspect intake guards","Check wheel fasteners"]);
  assert.deepEqual(await labels(lower),await labels(upper("mechanical")));
  assert.equal(await page.locator(".event-desk").getByText("Bumper Color Checked",{exact:true}).count(),0);
  await upper("mechanical").getByLabel("Inspect intake guards",{exact:true}).check();
  assert.equal(await lower.getByLabel("Inspect intake guards",{exact:true}).isChecked(),true);
  await lower.getByLabel("Check wheel fasteners",{exact:true}).check();
  const mech=page.getByRole("dialog",{name:"Sign off Mechanical"});await mech.waitFor();
  await mech.getByRole("button",{name:"Cancel",exact:true}).click();
  assert.equal(await upper("mechanical").getByLabel("Check wheel fasteners",{exact:true}).isChecked(),true);
  assert.equal(await upper("controls").getByLabel("Drive test",{exact:true}).isDisabled(),true);
  if(height>width)assert.ok(await lower.locator("label").first().evaluate(e=>e.getBoundingClientRect().width)>=120);
  await page.screenshot({path:out+"/mechanical-"+width+".png"});
  await role("electrical");
  assert.deepEqual(await labels(upper("electrical")),["Electrical / battery","Inspect battery strap","Battery assigned + start voltage"]);
  assert.deepEqual(await labels(lower),await labels(upper("electrical")));
  const measured=upper("electrical").getByLabel("Battery assigned + start voltage",{exact:true});
  const sign=page.getByRole("dialog",{name:"Sign off Electrical"});
  assert.equal(await measured.isDisabled(),true);
  assert.equal(await measured.isChecked(),false);
  await upper("electrical").getByLabel("Electrical / battery",{exact:true}).check();
  await lower.getByLabel("Inspect battery strap",{exact:true}).check();
  assert.equal(await sign.isVisible(),false);
  assert.equal(await page.getByRole("button",{name:"Sign off Electrical",exact:true}).count(),0);
  await page.getByLabel("Battery starting voltage (V)",{exact:true}).fill("12.8");
  await page.getByRole("button",{name:"Assign to Q2",exact:true}).click();
  await sign.waitFor({state:"visible"});
  assert.equal(await measured.isChecked(),true);
  assert.equal(await lower.getByLabel("Battery assigned + start voltage",{exact:true}).isChecked(),true);
  assert.equal(await upper("electrical").getByLabel("Inspect battery strap",{exact:true}).isChecked(),true);
  await sign.getByLabel("Sign-off initials").fill("EL");
  await sign.getByRole("button",{name:"Confirm sign-off"}).click();
  assert.match(await page.locator(".desk-status").innerText(),/ELECTRICAL SIGNED OFF/);
  await page.screenshot({path:out+"/electrical-"+width+".png"});
  const saved=await page.evaluate(()=>window.PitCommandBackup().event.matches[1]);
  assert.equal(saved.crew.electrical.by,"EL");
  assert.equal(saved.battery.startVoltage,"12.8");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  // A coach can choose a battery-only template without removing the
  // non-editable measured-battery prerequisite or changing an active match.
  if(width===1280){
   await role("all");
   await page.evaluate(()=>{window.PitCommandClock({source:"junction",epoch:Date.now(),age:0});window.JiggaGridOpenSettings("event");});
   await page.locator("#openRoleChecklists").click();
   await panel.getByLabel("Checklist role").selectOption("electrical");
   await panel.getByRole("button",{name:"Remove",exact:true}).first().click();
   await panel.getByRole("button",{name:"Remove",exact:true}).first().click();
   await panel.getByRole("button",{name:"Review changes",exact:true}).click();
   assert.match(await panel.innerText(),/Battery assigned \+ start voltage \(required automatically\)/);
   await panel.getByRole("button",{name:"Save checklist for future matches",exact:true}).click();
   const latest=await page.evaluate(()=>window.PitCommandBackup().event);
   assert.deepEqual(latest.roleChecklist.roles.electrical,[]);
   assert.equal(latest.matches[1].checklist.roles.electrical.length,2);
  }
  assert.deepEqual(errors,[]);
  console.log("PASS "+width+"x"+height+": exact dynamic checklist parity, role permissions, measured battery, last-condition sign-off");
  await ctx.close();
 }
}finally{await browser.close();}
