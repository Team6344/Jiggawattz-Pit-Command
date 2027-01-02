// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const root="https://appassets.androidplatform.net",dist=resolve("dist");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],executablePath:process.env.CHROMIUM_PATH});
const out=process.env.SCREENSHOT_DIR||"/tmp/grid-inventory";await mkdir(out,{recursive:true});
const csv="Part Name,Part Number,Category,Location,Quantity,Minimum Stock\nTest bearing,TB-1,Mechanical,A-2,2,1\nSpare fuse,F-1,Electrical,B-2,1,0";
const xlsx=await readFile("tests/fixtures/inventory-inline.xlsx");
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
   if(localStorage.getItem("inv-fixture"))return;
   localStorage.setItem("inv-fixture","1");localStorage.setItem("pitCrewRole","all");localStorage.setItem("pitNotesSection","tasks");
   localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"Practice",matches:[{id:"q1",label:"Q1"}]}));
   localStorage.setItem("pitNotes",JSON.stringify({version:2,tasks:[],batteries:[],parts:[{id:"old",name:"Legacy stock",quantity:"1"}],checkins:[]}));
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(root+"/app/index.html");await page.locator(".pit-notes-tab").first().waitFor();
  await page.evaluate(p=>window.PitCommandNativeLayout({portrait:p,keyboard:false}),height>width);
  assert.equal(await page.locator("html").evaluate(e=>e.classList.contains("portrait-layout")),height>width);
  assert.equal(await page.getByRole("button",{name:"＋ Task",exact:true}).count(),0);
  assert.equal(await page.getByRole("button",{name:"Pit Inventory",exact:true}).isVisible(),true);
  const launch=()=>page.getByRole("button",{name:"Pit Inventory",exact:true}).click();
  await launch();
  const panel=page.getByRole("dialog",{name:"Pit Inventory",exact:true}),file=panel.locator('input[type="file"]');
  await panel.waitFor();
  const getBackup=()=>page.evaluate(()=>window.PitCommandBackup());
  assert.equal(await panel.getByText("Legacy stock",{exact:true}).count(),0);
  await file.setInputFiles({name:"parts.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
  const review=page.getByRole("dialog",{name:"Review inventory import"});
  await review.waitFor();assert.match(await review.innerText(),/2 new parts/);
  assert.equal((await getBackup()).notes.inventory.length,0);
  await review.getByRole("button",{name:"Add 2 parts",exact:true}).click();
  await review.waitFor({state:"hidden"});
  const card=name=>panel.locator(".inventory-card").filter({has:page.getByRole("heading",{name,exact:true})});
  assert.equal(await card("Test bearing").locator(".inventory-count strong").innerText(),"2");
  await card("Test bearing").getByRole("button",{name:"Used 1",exact:true}).click();
  assert.equal(await card("Test bearing").locator(".inventory-count strong").innerText(),"1");
  assert.match(await card("Test bearing").innerText(),/Low stock/);
  await card("Test bearing").getByRole("button",{name:"Restock",exact:true}).click();
  const restock=page.getByRole("dialog",{name:"Restock · Test bearing"});
  await restock.getByLabel("Quantity",{exact:true}).fill("3");await restock.getByRole("button",{name:"Restock",exact:true}).click();
  assert.equal(await card("Test bearing").locator(".inventory-count strong").innerText(),"4");
  await file.setInputFiles({name:"parts.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
  await review.waitFor();assert.match(await review.innerText(),/0 new parts · 2 existing parts skipped/);
  await review.getByRole("button",{name:"Close",exact:true}).click();
  assert.equal(await card("Test bearing").locator(".inventory-count strong").innerText(),"4");
  // Exercise the native bounded transfer entry point with genuine Excel bytes.
  const base64=xlsx.toString("base64");
  assert.equal(await page.evaluate(({base64,length})=>{
   const f=window.PitCommandInventoryFileTransfer;
   return f("start","test-xlsx","parts.xlsx",length)&&f("chunk","test-xlsx",base64,0)&&f("finish","test-xlsx");
  },{base64,length:xlsx.length}),true);
  await review.waitFor();assert.match(await review.innerText(),/3 new parts/);
  await review.getByRole("button",{name:"Add 3 parts",exact:true}).click();
  assert.equal((await getBackup()).notes.inventory.length,5);
  assert.match(await card("WAGO 221").innerText(),/Out of stock/);
  assert.equal(await card("WAGO 221").getByRole("button",{name:"Used 1",exact:true}).isDisabled(),true);
  await panel.getByLabel("Inventory category",{exact:true}).selectOption("Electrical");
  assert.equal(await card("Test bearing").count(),0);assert.equal(await card("WAGO 221").count(),1);
  await panel.getByLabel("Inventory category",{exact:true}).selectOption("");
  await panel.getByLabel("Search inventory").fill("A-2");
  assert.equal(await page.evaluate(()=>window.PitCommandPeerInfo().value.editing),false);
  assert.equal(await panel.locator(".inventory-card").count(),1);
  await panel.getByLabel("Search inventory").fill("");
  await card("Test bearing").getByRole("button",{name:"Correct count",exact:true}).click();
  const adjust=page.getByRole("dialog",{name:"Correct count · Test bearing"});
  await adjust.getByLabel("Actual physical count").fill("3");await adjust.getByLabel("Reason for correction").fill("Counted bin");await adjust.getByRole("button",{name:"Confirm count"}).click();
  assert.equal(await card("Test bearing").locator(".inventory-count strong").innerText(),"3");
  await panel.getByRole("button",{name:"Movement history",exact:true}).click();
  assert.match(await panel.innerText(),/Counted bin/);
  assert.match(await page.evaluate(()=>window.PitCommandInventoryCsv("history")),/Counted bin/);
  await panel.getByRole("button",{name:"Back to stock",exact:true}).click();
  await page.screenshot({path:out+"/admin-"+width+".png"});
  await panel.getByRole("button",{name:"Back",exact:true}).click();
  async function role(value){await page.locator("#settingsBtn").click();await page.locator("#pitCrewRole").selectOption(value);await page.locator("#closeSettingsBtn").click();}
  await role("mechanical");await launch();await panel.waitFor();
  assert.equal(await panel.getByRole("button",{name:"Import CSV / Excel",exact:true}).isVisible(),false);
  assert.equal(await panel.getByRole("button",{name:"Correct count",exact:true}).count(),0);
  await card("Test bearing").getByRole("button",{name:"Used 1",exact:true}).click();
  assert.equal(await card("Test bearing").locator(".inventory-count strong").innerText(),"2");
  await page.screenshot({path:out+"/mechanical-"+width+".png"});
  await panel.getByRole("button",{name:"Back",exact:true}).click();
  await role("electrical");await launch();assert.equal(await panel.isVisible(),true);
  await panel.getByRole("button",{name:"Back",exact:true}).click();
  await role("controls");
  assert.equal(await page.getByRole("button",{name:"Pit Inventory",exact:true}).isVisible(),false);
  assert.equal(await page.locator("#pitCrewRoleBadge").innerText(),"Programming");
  const lower=page.locator("[data-match-tasks]");
  await lower.getByLabel("Drive test",{exact:true}).check();
  await lower.getByLabel("Programming changes",{exact:true}).check();
  const sign=page.getByRole("dialog",{name:"Sign off Programming",exact:true});await sign.waitFor();
  await sign.getByLabel("Sign-off initials").fill("PG");await sign.getByRole("button",{name:"Confirm sign-off"}).click();
  assert.equal((await getBackup()).event.matches[0].crew.controls.by,"PG");
  assert.equal((await getBackup()).notes.parts[0].name,"Legacy stock");
  assert.deepEqual(errors,[]);
  console.log("PASS "+width+"x"+height+": native orientation, CSV and XLSX, preview, transactions, filter, role access, Programming sign-off");
  await ctx.close();
 }
}finally{await browser.close();}
