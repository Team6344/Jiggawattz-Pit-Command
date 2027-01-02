// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const root="https://appassets.androidplatform.net",dist=resolve("dist");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],executablePath:process.env.CHROMIUM_PATH});
const out=process.env.SCREENSHOT_DIR||"/tmp/grid-health";await mkdir(out,{recursive:true});
try{
 for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true});
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());if(url.origin!==root||!url.pathname.startsWith("/app/"))return route.abort();
   const f=resolve(dist,"."+url.pathname.slice(4));if(!f.startsWith(dist+sep))return route.abort();
   try{await route.fulfill({body:await readFile(f),contentType:mime[extname(f)]||"application/octet-stream"});}catch{return route.fulfill({status:404,body:""});}
  });
  await ctx.addInitScript(()=>{
   if(window.top!==window)return;
   window.PitCommandNativeClockSample={source:"junction",epoch:Date.now(),age:0};
   if(localStorage.getItem("health-fixture"))return;
   localStorage.setItem("health-fixture","1");localStorage.setItem("pitCrewRole","all");localStorage.setItem("pitNotesSection","batteries");
   localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"Practice",matches:[{id:"q-old",label:"Q0",finished:true,battery:{id:"doc",label:"Doc Brown",startVoltage:"13.1",endVoltage:"12.3",assignedAt:"2026-12-31T10:00:00Z",returnedAt:"2026-12-31T10:03:00Z"}},{id:"q1",label:"Q1"}]}));
   localStorage.setItem("pitNotes",JSON.stringify({version:2,tasks:[],batteries:[{id:"doc",label:"Doc Brown",status:"ready"},{id:"marty",label:"Marty McFly",status:"ready"},{id:"biff",label:"Biff",status:"ready"}],parts:[],checkins:[],inventory:[],stockMoves:[]}));
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(root+"/app/index.html");await page.locator(".pit-notes-tab").first().waitFor();
  await page.evaluate(p=>window.PitCommandNativeLayout({portrait:p,keyboard:false}),height>width);
  assert.equal(await page.locator("html").evaluate(e=>e.classList.contains("portrait-layout")),height>width);
  const launch=()=>page.getByRole("button",{name:"Battery Health",exact:true}).click();
  await launch();const panel=page.getByRole("dialog",{name:"Battery Health",exact:true});await panel.waitFor();
  const card=name=>panel.locator(".health-card").filter({has:page.getByRole("heading",{name,exact:true})});
  const backup=()=>page.evaluate(()=>window.PitCommandBackup());
  async function test(name,resistance,result,unit="mΩ"){
   await card(name).getByRole("button",{name:"Record Beak test",exact:true}).click();
   const d=page.getByRole("dialog",{name:"Record Beak test · "+name,exact:true});
   if(name==="Doc Brown"&&unit==="Ω"){
    assert.equal(await d.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
    await d.screenshot({path:out+"/entry-"+width+".png"});
   }
   await d.getByLabel("Internal resistance",{exact:true}).fill(resistance);
   await d.getByLabel("Resistance unit").selectOption(unit);
   assert.match(await d.innerText(),/CTR Electronics Battery Beak/);assert.match(await d.innerText(),/fully charged and rested/);assert.equal(await d.getByLabel("Comparable charged and rested test").count(),0);await d.getByLabel("State of charge (%)").fill("125");await d.getByLabel("Unloaded voltage (V)").fill("12.8");
   await d.getByLabel("Load voltage at 1 A (V)").fill("12.7");await d.getByLabel("Load voltage at 18 A (V)").fill("12.5");
   await d.getByLabel("Beak result").selectOption(result);
   await d.getByRole("button",{name:"Save Beak test",exact:true}).click();await d.waitFor({state:"hidden"});
  }
  await test("Doc Brown","0.012","Good","Ω");
  assert.equal(await card("Doc Brown").locator(".health-chart svg").count(),3);
  assert.equal(await card("Doc Brown").locator(".health-chart svg").first().locator("circle").count(),1);
  assert.equal(await card("Doc Brown").locator('.health-match-chart [data-series="start"]').count(),1);
  assert.equal(await card("Doc Brown").locator('.health-match-chart [data-series="end"]').count(),1);
  await test("Doc Brown","18","Fair");
  assert.match(await card("Doc Brown").innerText(),/12 → 18 mΩ/);
  assert.match(await card("Doc Brown").innerText(),/125%/);
  const svg=card("Doc Brown").locator(".health-chart svg");
  if(!await card("Doc Brown").locator(".health-history").evaluate(e=>e.open))await card("Doc Brown").locator(".health-history summary").click();
  await svg.first().waitFor();assert.equal(await svg.count(),3);
  assert.equal(await svg.first().locator("circle").count(),2);
  assert.match(await svg.first().getAttribute("aria-label"),/first 12, latest 18/);
  assert.equal(await card("Doc Brown").evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  await card("Doc Brown").locator(".health-history").screenshot({path:out+"/trends-"+width+".png"});
  await card("Doc Brown").getByRole("button",{name:"Details",exact:true}).click();
  const details=page.getByRole("dialog",{name:"Battery details · Doc Brown"});
  await details.getByLabel("First-use year").fill("2026");await details.getByLabel("Rated capacity (Ah, optional)").fill("18");
  await details.getByRole("button",{name:"Save details"}).click();assert.match(await card("Doc Brown").innerText(),/First used 2026/);
  await card("Doc Brown").getByRole("button",{name:"Classify",exact:true}).click();
  const docClass=page.getByRole("dialog",{name:"Classify battery · Doc Brown"});await docClass.getByLabel("Designation").selectOption("competition");await docClass.getByRole("button",{name:"Save designation"}).click();
  await test("Marty McFly","25","Bad");
  assert.match(await card("Marty McFly").innerText(),/Needs testing/);
  await card("Marty McFly").getByRole("button",{name:"Classify",exact:true}).click();
  const mClass=page.getByRole("dialog",{name:"Classify battery · Marty McFly"});
  await mClass.getByLabel("Designation").selectOption("competition");await mClass.getByRole("button",{name:"Save designation"}).click();
  assert.match(await mClass.innerText(),/Retest/);await mClass.getByRole("button",{name:"Cancel"}).click();
  await test("Marty McFly","14","Good");assert.match(await card("Marty McFly").innerText(),/Needs testing/);
  await card("Marty McFly").getByRole("button",{name:"Classify",exact:true}).click();
  await mClass.getByLabel("Designation").selectOption("practice");
  await mClass.getByLabel("Reviewed earlier Bad results and new retest").check();await mClass.getByRole("button",{name:"Save designation"}).click();
  assert.match(await card("Marty McFly").innerText(),/Practice only/);
  await card("Biff").getByRole("button",{name:"Retire",exact:true}).click();
  const retire=page.getByRole("dialog",{name:"Permanently retire · Biff"});
  await retire.getByLabel("Retirement reason").fill("Training retirement example");
  await retire.getByRole("button",{name:"Retire battery"}).click();assert.match(await retire.innerText(),/Type RETIRE/);
  await retire.getByLabel("Type RETIRE to confirm").fill("RETIRE");await retire.getByRole("button",{name:"Retire battery"}).click();
  assert.equal(await card("Biff").count(),0);
  await panel.getByLabel("Health designation filter").selectOption("all");
  assert.match(await card("Biff").innerText(),/Retired/);assert.equal(await card("Biff").getByRole("button",{name:"Classify",exact:true}).count(),0);
  assert.match(await page.evaluate(()=>window.PitCommandBatteryHealthCsv()),/Training retirement example/);
  await page.screenshot({path:out+"/admin-"+width+".png"});
  await panel.getByRole("button",{name:"Back",exact:true}).click();
  const picker=page.getByLabel("Select battery",{exact:true});
  assert.equal(await picker.locator('optgroup[label="Available — Ready"] option').count(),1);
  assert.match(await picker.locator('optgroup[label="Available — Ready"] option').first().innerText(),/Doc Brown/);
  assert.equal(await picker.locator('option').filter({hasText:"Biff"}).count(),0);
  const docRow=page.locator('.pit-card[data-id="doc"]');
  await docRow.getByLabel("Battery starting voltage (V)").fill("12.8");await docRow.getByRole("button",{name:"Assign to Q1",exact:true}).click();
  await launch();assert.equal(await card("Doc Brown").getByRole("button",{name:"Record Beak test"}).isDisabled(),true);
  assert.equal(await card("Doc Brown").getByRole("button",{name:"Retire",exact:true}).isDisabled(),true);
  await card("Doc Brown").locator(".health-history summary").click();
  await card("Doc Brown").locator(".health-match-chart svg").waitFor();
  assert.equal(await card("Doc Brown").locator('.health-match-chart [data-series="start"]').count(),2);
  assert.equal(await card("Doc Brown").locator('.health-match-chart [data-series="end"]').count(),1);
  assert.match(await card("Doc Brown").locator(".health-match-chart").innerText(),/1 pending/);
  assert.match(await card("Doc Brown").locator(".health-history").innerText(),/Ending Pending/);
  await panel.getByRole("button",{name:"Back",exact:true}).click();
  await page.locator("#settingsBtn").click();await page.locator("#pitCrewRole").selectOption("electrical");await page.locator("#closeSettingsBtn").click();
  await launch();assert.equal(await card("Doc Brown").getByRole("button",{name:"Classify",exact:true}).count(),0);
  assert.equal(await panel.getByRole("button",{name:"Export health CSV",exact:true}).isVisible(),false);
  await page.screenshot({path:out+"/electrical-"+width+".png"});
  await panel.getByRole("button",{name:"Back",exact:true}).click();
  assert.equal((await backup()).event.matches.find(m=>m.id==="q1").battery.id,"doc");
  assert.equal((await backup()).notes.batteryTests.length,4);
  assert.deepEqual(errors,[]);
  console.log("PASS "+width+"x"+height+": Beak entry, reference trend, Bad hold, retest review, permanent retirement, roster gate, role access");
  await ctx.close();
 }
}finally{await browser.close();}
