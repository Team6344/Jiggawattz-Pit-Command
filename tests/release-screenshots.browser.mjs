// SPDX-License-Identifier: GPL-3.0-only. Team 6344. Fictional practice data;
// native connections are simulated. Use exact APK-extracted assets or dist
// after a byte-for-byte comparison with the signed APK.
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve(process.env.GRID_SCREENSHOT_ASSETS||"dist");
const out=resolve(process.env.SCREENSHOT_DIR||"docs/screenshots");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".svg":"image/svg+xml",".json":"application/json",".wasm":"application/wasm"};
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],executablePath:process.env.CHROMIUM_PATH});
try{
 for(const [width,height] of [[1280,800],[600,960]]){
  for(const role of ["mechanical","electrical","controls","drive"]){
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:true});
   await ctx.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin||!u.pathname.startsWith("/app/"))return route.abort();
    const path=resolve(dist,"."+u.pathname.slice(4));
    if(!path.startsWith(dist+sep))return route.abort();
    try{return route.fulfill({body:await readFile(path),contentType:types[extname(path)]||"application/octet-stream"});}catch{return route.fulfill({status:404,body:""});}
   });
   await ctx.addInitScript(({role})=>{
    if(window.top!==window)return;
    localStorage.setItem("pitCrewRole",role);
    const checks=Array(11).fill(false);
    localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"PRACTICE · REBUILT",matches:[
      {id:"practice-q1",label:"Q1",time:"10:45 AM",alliance:"red",partners:"4391, 6120",opponents:"4395, 11505, 3098",stations:{red:["6344","4391","6120"],blue:["4395","11505","3098"]},checks},
      {id:"practice-q2",label:"Q2",time:"11:30 AM",alliance:"blue",partners:"4391, 6120",opponents:"4395, 11505, 3098",checks}]}));
    localStorage.setItem("pitNotes",JSON.stringify({version:2,tasks:[],batteries:[{id:"doc",label:"Doc Brown",voltage:"12.8",status:"ready"},{id:"marty",label:"Marty McFly",voltage:"12.7",status:"ready"}],parts:[],checkins:[]}));
    window.PitCommandNativeClockSample={source:role==="drive"?"junction":"conduit",epoch:new Date("2026-03-20T10:35:00").getTime(),age:0};
   },{role});
   const page=await ctx.newPage(); const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(origin+"/app/index.html");await page.waitForFunction(()=>window.PitCommandPeerCapture&&window.PitCommandNativeLayout);
   await page.evaluate(portrait=>window.PitCommandNativeLayout({portrait,keyboard:false}),height>width);
   await page.evaluate(role=>{
    const hub=role==="drive",channel=new MessageChannel();
    const state={kind:"settings-state",labResetAvailable:true,name:"GRID-"+role.toUpperCase(),id:"A001",role:hub?"CENTRAL JUNCTION TABLET":"ENERGY CONDUIT TABLET",mode:hub?"hub":"spoke",permitted:true,radioReady:true,selected:hub?"":"00:11:22:33:44:55",auto:true,peers:[],running:hub,syncState:"synced",syncLabel:hub?"3/3 Connected":"Synced",setupReady:true,setupPreviouslyConfirmed:true,setupAssigned:hub?"":role,dimEnabled:true,dimDelay:60,dimDrop:80};
    channel.port1.onmessage=e=>{try{const req=JSON.parse(e.data);if(req.kind==="settings")channel.port1.postMessage(JSON.stringify(state));}catch{/* Ignore non-JSON mock port messages. */}};
    channel.port1.start();window.postMessage("jiggagrid:touch-size",window.location.origin,[channel.port2]);
   },role);
   await page.waitForFunction(()=>document.getElementById("gridSyncNow").dataset.syncState==="synced");
   assert.equal(await page.locator("#labReleaseBadge").isVisible(),false);
   assert.ok(await page.locator("#header").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await page.screenshot({path:resolve(out,"role-"+role+"-"+width+"x"+height+".png")});
   if(role==="drive"){
    await page.locator(".crew-field-preview").click();
    await page.locator(".crew-fullscreen-field").waitFor();
    await page.screenshot({path:resolve(out,"field-plan-"+width+"x"+height+".png")});
   }
   assert.deepEqual(errors,[]);
   await ctx.close();
   console.log("Release screenshot",role,width+"x"+height);
  }
 }
}finally{await browser.close();}
