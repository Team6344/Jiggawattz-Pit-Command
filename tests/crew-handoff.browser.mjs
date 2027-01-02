// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Exercise the shipped web surface and the same role picker the tablets use.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve("dist");
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try{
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
   if(localStorage.getItem("handoff-fixture"))return;
   const at="2026-12-27T10:00:00Z",s=role=>({by:role,token:role,at});
   const battery=(id,label)=>({id,label,startVoltage:"12.8",endVoltage:"",assignedAt:at,returnedAt:""});
   const q1={id:"q1",label:"Q1",checks:Array(11).fill(true),battery:battery("doc","Doc"),finished:false,crew:{mechanical:s("mechanical"),electrical:s("electrical"),controls:s("controls"),drive:{...s("drive"),basis:JSON.stringify(["mechanical","electrical","controls","doc","12.8"])}},signedBy:"drive",signedAt:at};
   const q2={id:"q2",label:"Q2",checks:Array(11).fill(true),battery:battery("marty","Marty"),finished:false,crew:{}};
   localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"Handoff fixture",matches:[q1,q2]}));
   localStorage.setItem("pitNotes",JSON.stringify({version:2,tasks:[],batteries:[{id:"doc",label:"Doc",status:"ready"},{id:"marty",label:"Marty",status:"ready"}],parts:[{id:"p1",name:"Spare motor"}],checkins:[]}));
   localStorage.setItem("pitCrewRole","all");localStorage.setItem("pitNotesSection","parts");localStorage.setItem("handoff-fixture","1");
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/app/index.html");
  await page.locator(".pit-notes-tab").first().waitFor();
  const tabs=page.locator(".pit-notes-tab");
  assert.deepEqual(await tabs.locator("span:first-of-type").allTextContents(),["Mechanical","Electrical","Programming","Drive Team"]);
  assert.equal(await page.getByText("Spare motor",{exact:true}).count(),0);
  assert.equal(await tabs.count(),4);
  async function role(value){
   await page.locator("#settingsBtn").click();await page.locator("#pitCrewRole").selectOption(value);await page.locator("#closeSettingsBtn").click();
  }
  await role("drive");
  assert.match(await page.locator(".desk-status").innerText(),/ROBOT READY/);
  await page.getByRole("button",{name:"Match complete → next",exact:true}).click();
  const d=page.getByRole("dialog",{name:"Complete match"});
  assert.match(await d.innerText(),/pack stays reserved/);
  await d.getByRole("button",{name:"Complete & next match",exact:true}).click();
  assert.equal(await page.locator(".desk-current h2").innerText(),"Q2");
  assert.equal(await page.evaluate(()=>window.PitCommandBackup().event.matches[0].battery.endVoltage),"");
  await role("electrical");
  const notice=page.locator(".desk-pending-returns");
  assert.match(await notice.innerText(),/Q1 · Doc/);
  assert.equal(await page.getByRole("button",{name:"Sign off Electrical",exact:true}).count(),0);
  await notice.getByRole("button",{name:"Record ending voltage · Q1"}).click();
  const ret=page.getByRole("dialog",{name:"Record ending voltage"});
  await ret.getByLabel("Ending voltage (V)").fill("21");
  await ret.getByRole("button",{name:"Save ending voltage"}).click();
  assert.match(await ret.innerText(),/0–20 V/);
  await ret.getByLabel("Ending voltage (V)").fill("12.1");
  await ret.getByRole("button",{name:"Save ending voltage"}).click();
  assert.equal(await notice.count(),0);
  const sign=page.getByRole("dialog",{name:"Sign off Electrical"});
  if(!await sign.isVisible())await page.getByRole("button",{name:"Sign off Electrical",exact:true}).click();
  await sign.getByLabel("Sign-off initials").fill("EL");
  await sign.getByRole("button",{name:"Confirm sign-off"}).click();
  const backup=await page.evaluate(()=>window.PitCommandBackup());
  assert.equal(backup.event.matches[0].battery.endVoltage,"12.1");
  assert.equal(backup.event.matches[1].battery.endVoltage,"");
  assert.equal(backup.event.matches[1].crew.electrical.by,"EL");
  assert.equal(backup.notes.batteries.find(b=>b.id==="doc").status,"charging");
  assert.equal(backup.notes.parts[0].name,"Spare motor");
  assert.deepEqual(errors,[]);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
  assert.equal(overflow,false);
  console.log("PASS "+width+"x"+height+": tabs, independent advancement, pending return, valid sign-off and historical inventory retention");
  await ctx.close();
 }
}finally{await browser.close();}
