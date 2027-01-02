// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Generate documented steps using the exact signed production APK's web assets.
// Fixture match and teams are illustrative, not an official event.
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve(process.env.GRID_SCREENSHOT_ASSETS||"dist");
const out=resolve(process.env.SCREENSHOT_DIR||"docs/screenshots");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".json":"application/json",".svg":"image/svg+xml"};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],executablePath:process.env.CHROMIUM_PATH});
try{
 for(const [width,height] of [[1280,800],[600,960]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true});
  await ctx.route("**/*",async route=>{const u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith("/app/"))return route.abort();const f=resolve(dist,"."+u.pathname.slice(4));if(!f.startsWith(dist+sep))return route.abort();try{await route.fulfill({body:await readFile(f),contentType:types[extname(f)]||"application/octet-stream"});}catch{return route.fulfill({status:404,body:""});}});
  await ctx.addInitScript(()=>{
   if(window.top!==window)return;
   localStorage.setItem("pitCrewRole","drive");localStorage.setItem("teamNumber","6344");
   localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"PRACTICE · REBUILT",matches:[
   {id:"q1",label:"Q1",time:"10:45 AM",alliance:"red",partners:"4391, 6120",opponents:"4395, 11505, 3098"},
   {id:"q2",label:"Q2",time:"11:30 AM",alliance:"blue",partners:"4391, 6120",opponents:"4395, 11505, 3098"}]}));
   window.PitCommandNativeClockSample={source:"junction",epoch:new Date("2026-03-20T10:35:00").getTime(),age:0};
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/app/index.html");await page.waitForFunction(()=>window.PitCommandBackup&&window.PitCommandNativeLayout);
  await page.evaluate(p=>window.PitCommandNativeLayout({portrait:p,keyboard:false}),height>width);
  const shot=stem=>page.screenshot({path:resolve(out,stem+"-"+width+"x"+height+".png")});
  await page.getByRole("button",{name:"Open game field full screen"}).waitFor();
  await shot("field-guide-open");
  await page.getByRole("button",{name:"Open game field full screen"}).click();
  const sketch=page.locator(".field-plan-overlay.field-plan-editable");await sketch.waitFor();
  await page.getByRole("button",{name:"Assign driver stations"}).click();
  const station=page.getByRole("dialog",{name:"Assign driver stations"});
  for(const [label,team] of [["Red 1","4391"],["Red 2","6344"],["Red 3","6120"],["Blue 1","4395"],["Blue 2","11505"],["Blue 3","3098"]])await station.getByLabel(label,{exact:true}).selectOption(team);
  await shot("field-guide-stations");if(width===600)await station.screenshot({path:resolve(out,"field-guide-station-detail.png")});await station.getByRole("button",{name:"Save stations"}).click();
  await page.waitForFunction(()=>document.querySelector("[data-station=red2]")?.textContent.includes("6344"));
  const coords=await sketch.boundingBox();assert.ok(coords.width>100&&coords.height>50);
  const at=(x,y)=>({x:coords.x+coords.width*x,y:coords.y+coords.height*y});
  const tap=async(x,y)=>{const p=at(x,y);await page.touchscreen.tap(p.x,p.y);};
  const drag=async(points)=>{const p=at(...points[0]);await page.mouse.move(p.x,p.y);await page.mouse.down();for(const [x,y] of points.slice(1)){const q=at(x,y);await page.mouse.move(q.x,q.y,{steps:7});}await page.mouse.up();};
  await page.getByRole("button",{name:"Us · 6344",exact:true}).click();
  await page.getByRole("button",{name:"Set start",exact:true}).click();await tap(.72,.61);
  await page.getByRole("button",{name:"Rotate robot left 15 degrees"}).click();
  await page.getByRole("button",{name:"Rotate robot left 15 degrees"}).click();
  await page.locator('.field-robot-footprint[data-robot-slot="0"]').waitFor();
  await shot("field-guide-place");
  await page.getByRole("button",{name:"Draw path",exact:true}).click();await drag([[.72,.61],[.62,.52],[.53,.4],[.68,.38],[.84,.52]]);
  await page.waitForFunction(()=>window.PitCommandBackup().event.matches[0].fieldPlan?.robots[0].path.length>=2);
  for(const [name,x,y,points] of [["Partner 1 · 4391",.75,.26,[[.75,.26],[.62,.18],[.5,.22],[.62,.32]]],["Partner 2 · 6120",.74,.8,[[.74,.8],[.61,.83],[.48,.72],[.64,.68]]]]){
   await page.getByRole("button",{name,exact:true}).click();
   await page.getByRole("button",{name:"Set start",exact:true}).click();await tap(x,y);
   await page.getByRole("button",{name:"Draw path",exact:true}).click();await drag(points);
  }
  await page.waitForFunction(()=>window.PitCommandBackup().event.matches[0].fieldPlan?.robots.every(r=>r.start&&r.path.length>=2));
  await shot("field-guide-alliance");
  await page.getByRole("button",{name:"Opponents",exact:true}).click();
  await page.getByRole("button",{name:"Opponent 1 · 4395",exact:true}).click();
  await page.getByRole("button",{name:"Set start",exact:true}).click();await tap(.25,.6);
  await page.getByRole("button",{name:"Draw path",exact:true}).click();await drag([[.25,.6],[.36,.46],[.42,.52]]);
  await page.waitForFunction(()=>window.PitCommandBackup().event.matches[0].fieldPlan?.opponents?.[0].path.length>=2);
  await shot("field-guide-opponents");
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  await page.waitForFunction(()=>window.PitCommandBackup().event.matches[0].fieldPlan?.opponents?.[0].path.length===0);
  await page.getByRole("button",{name:"Redo",exact:true}).click();
  await page.waitForFunction(()=>window.PitCommandBackup().event.matches[0].fieldPlan?.opponents?.[0].path.length>=2);
  await page.getByRole("button",{name:"Back",exact:true}).click();
  await page.getByRole("button",{name:"Open game field full screen"}).click();
  await page.locator(".field-plan-overlay.field-plan-editable").waitFor();
  assert.equal(await page.locator(".field-robot-footprint").count(),4);
  // Simulate a completed practice match, solely to capture the history view.
  await page.evaluate(()=>{const b=window.PitCommandBackup();b.event.matches[0].finished=true;if(!window.PitCommandRestore(b))throw Error("Fixture history restore failed");});
  await page.getByLabel("Match plan history").selectOption("q1");
  await page.waitForFunction(()=>document.querySelector(".field-plan-status")?.textContent.includes("read-only"));
  assert.equal(await page.getByRole("button",{name:"Draw path",exact:true}).isDisabled(),true);
  await shot("field-guide-history");
  await page.getByRole("button",{name:"Back",exact:true}).click();
  await page.locator("#settingsBtn").click();await page.locator("#pitCrewRole").selectOption("all");await page.locator("#closeSettingsBtn").click();
  await page.locator('.pit-notes-tabs [data-section="field"]').click();
  await page.getByRole("button",{name:"Import field image",exact:true}).waitFor();await shot("field-guide-import");
  const fieldInput=page.locator('input[type=file][accept="image/png,image/jpeg,image/webp"]');
  await fieldInput.setInputFiles({name:"Practice-custom-field.webp",mimeType:"image/webp",buffer:await readFile(resolve(dist,"fields/2026-rebuilt.webp"))});
  await page.getByText("Field image saved locally.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Use bundled field",exact:true}).click();await page.getByText("Bundled field restored.",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);await ctx.close();console.log("Field guide verified",width+"x"+height);
 }
}finally{await browser.close();}
