// SPDX-License-Identifier: GPL-3.0-only. Native state is a mock; no RF tested.
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve(process.env.GRID_SCREENSHOT_ASSETS||"dist");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],executablePath:process.env.CHROMIUM_PATH});
const output=process.env.WIZARD_SCREENSHOTS||"docs/screenshots";
await mkdir(output,{recursive:true});
async function open(width,height,initial={}){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true});
 await ctx.route("**/*",async route=>{
   const u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith("/app/"))return route.abort();
   const path=resolve(dist,"."+u.pathname.slice(4));if(!path.startsWith(dist+sep))return route.abort();
   try{return route.fulfill({body:await readFile(path),contentType:types[extname(path)]||"application/octet-stream"});}catch{return route.fulfill({status:404,body:""});}
 });
 const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin+"/app/index.html");await page.waitForFunction(()=>window.PitCommandPeerCapture&&window.PitCommandNativeLayout);
 await page.evaluate(({portrait})=>window.PitCommandNativeLayout({portrait,keyboard:false}),{portrait:height>width});
 assert.equal(await page.locator("html").evaluate(el=>el.classList.contains("portrait-layout")),height>width);
 await page.evaluate(({initial})=>{
    let state={kind:"settings-state",name:"Tablet",id:"T001",role:"UNCONFIGURED",mode:"",permitted:true,radioReady:true,selected:"",auto:true,peers:[],running:false,syncState:"idle",syncLabel:"Sync",setupReady:false,setupAssigned:"",setupPreviouslyConfirmed:false,dimEnabled:true,dimDelay:60,dimDrop:80,...initial};
    const channel=new MessageChannel();window.mockSetupRequests=[];window.mockSetup=(patch)=>{state={...state,...patch};channel.port1.postMessage(JSON.stringify(state));};
    channel.port1.onmessage=e=>{if(!String(e.data).startsWith("{"))return;const req=JSON.parse(e.data);window.mockSetupRequests.push(req);
      const next={...state};delete next.requestId;delete next.saveOk;delete next.notice;
      if(req.action==="rename"){next.name=req.name;next.requestId=req.requestId;next.saveOk=true;next.notice="Tablet name saved.";}
      if(req.action==="mode"){next.mode=req.mode;next.selected=req.address;next.running=req.mode==="hub";next.role=req.mode==="hub"?"CENTRAL JUNCTION TABLET":"ENERGY CONDUIT TABLET";}
      if(req.action==="junction-start")next.running=true;
      if(req.action==="approval"){next.peers=next.peers.map(p=>p.address===req.address?{...p,approved:req.allow,assignedRole:req.role||""}:p);}
      state=next;channel.port1.postMessage(JSON.stringify(state));
    };
    channel.port1.start();window.postMessage("jiggagrid:touch-size",window.location.origin,[channel.port2]);
 },{initial});
 return {page,ctx,errors};
}

// Mock Android pairing and durable Bluetooth ACKs while exercising the real wizard UI.
// The APK is unchanged; these are visual guide fixtures, never actual RF evidence.
const schedule=await readFile("docs/examples/JiggaGrid-PRACTICE-6344.csv","utf8");
const peers=[["GRID-MECH","mechanical"],["GRID-ELEC","electrical"],["GRID-PROG","controls"]].map(([label,assigned],i)=>({address:"AB:CD:EF:12:34:5"+i,label,displayName:label,assigned,paired:true,approved:false,connected:false,configurationReady:false}));
try{
 for(const [width,height] of [[1280,800],[600,960]]){
  const {page,ctx,errors}=await open(width,height,{peers});
  const w=page.getByRole("dialog",{name:"Setup wizard"});await w.waitFor();
  const shot=async stem=>{
   if(!["cj-approve","cj-awaiting-sync","roster","cj-complete"].includes(stem))await w.locator(".wizard-content").evaluate(e=>{e.scrollTop=0;});
   await page.screenshot({path:output+"/setup-guide-"+stem+"-"+width+"x"+height+".png"});
   if(await w.isVisible()&&width===1280)await w.screenshot({path:output+"/setup-detail-"+stem+".png"});
  };
  await w.getByLabel("Tablet role").selectOption("hub");await w.getByLabel("Tablet name").fill("GRID-CJ");await shot("cj-identity");
  await w.getByRole("button",{name:"Next",exact:true}).click();
  await w.getByLabel("Team number").fill("6344");await w.getByLabel("Competition event name").fill("PRACTICE · REBUILT");await w.getByLabel("Junction pit role").selectOption("all");
  await w.getByRole("button",{name:"Save event",exact:true}).click();await shot("cj-event");
  await w.getByRole("button",{name:"Import match schedule (CSV/JSON)"}).click();
  page.once("dialog",d=>d.accept());
  const imported=await page.evaluate(csv=>window.PitCommandImportSchedule("JiggaGrid-PRACTICE-6344.csv",csv),schedule);assert.equal(imported,true);
  await w.getByText("3 matches · 0 batteries").waitFor();await shot("cj-schedule");
  await w.getByRole("button",{name:"Prepare battery roster"}).click();await w.waitFor({state:"hidden"});
  await page.locator(".pit-notes-tabs [data-section=batteries]").click();await page.getByRole("button",{name:"Manage roster",exact:true}).click();
  await page.getByLabel("Battery names").fill("Practice Doc Brown\nPractice Marty McFly\nPractice Biff");
  await shot("roster");await page.getByRole("button",{name:"Add to roster",exact:true}).click();
  assert.equal((await page.evaluate(()=>window.PitCommandBackup())).notes.batteries.length,3);
  await page.evaluate(()=>window.JiggaGridOpenSettings("identity"));await page.locator("#openSetupWizard").click();await w.waitFor();
  assert.match(await w.innerText(),/2 · Event configuration/);await w.getByText("3 matches · 3 batteries").waitFor();
  await w.getByLabel("Junction pit role").selectOption("drive");await w.getByRole("button",{name:"Save event",exact:true}).click();
  await w.getByRole("button",{name:"Start Junction",exact:true}).click();await w.getByText("3 · Ready for competition").waitFor();
  await w.getByText("Junction running",{exact:false}).waitFor();
  assert.equal(await w.getByRole("button",{name:"Finish setup",exact:true}).isEnabled(),false);
  await shot("cj-waiting");
  const clients=[];
  for(const [i,peer] of peers.entries()){
   const client=await open(width,height,{peers:[{address:"AB:CD:EF:12:34:57",label:"GRID-CJ",paired:true}]});
   clients.push(client);
   const cw=client.page.getByRole("dialog",{name:"Setup wizard"});await cw.waitFor();
   const cshot=async stem=>{
    await cw.locator(".wizard-content").evaluate(e=>{e.scrollTop=0;});
    await client.page.screenshot({path:output+"/setup-guide-"+stem+"-"+width+"x"+height+".png"});
    if(width===1280)await cw.screenshot({path:output+"/setup-detail-"+stem+".png"});
   };
   await cw.getByLabel("Tablet role").selectOption("spoke");await cw.getByLabel("Tablet name").fill(peer.label);if(i===0)await cshot("ec-identity");
   await cw.getByRole("button",{name:"Next",exact:true}).click();await cw.getByLabel("Paired Junction").selectOption("AB:CD:EF:12:34:57");
   if(i===0)await cshot("ec-connect");await cw.getByRole("button",{name:"Request approval"}).click();await cw.getByText("3 · Ready for competition").waitFor();
   assert.equal(await cw.getByRole("button",{name:"Finish setup"}).isEnabled(),false);if(i===0)await cshot("ec-waiting");
   const row=w.locator(".settings-peer").filter({hasText:peer.label});await row.locator("select").selectOption(peer.assigned);
   if(i===0)await shot("cj-approve");page.once("dialog",d=>d.accept());await row.getByRole("button",{name:"Approve",exact:true}).click();
   await row.getByText("Approved · awaiting sync").waitFor();if(i===0)await shot("cj-awaiting-sync");
   assert.equal(await w.getByRole("button",{name:"Finish setup"}).isEnabled(),false);
   const data=await page.evaluate(()=>window.PitCommandBackup());
   await client.page.evaluate(({data,role})=>{
    if(!window.PitCommandRestore(data))throw Error("Mock durable transfer failed");
    const applied=window.PitCommandSetupApply({version:1,role,team:"6344",event:"PRACTICE · REBUILT"});if(!applied.ok)throw Error(applied.error);
    window.mockSetup({mode:"spoke",setupReady:true,setupAssigned:role,setupPreviouslyConfirmed:true,selected:"AB:CD:EF:12:34:57",syncState:"synced",syncLabel:"Synced"});
   },{data,role:peer.assigned});
   await client.page.waitForFunction(()=>!document.querySelector(".wizard-actions .wizard-primary").disabled);
   if(i===0)await cshot("ec-ready");
   await cw.getByRole("button",{name:"Finish setup"}).click();await cw.waitFor({state:"hidden"});
   await page.evaluate(({peers,n})=>window.mockSetup({mode:"hub",running:true,peers:peers.map((p,j)=>({...p,approved:j<=n,connected:j<=n,configurationReady:j<=n,assignedRole:j<=n?p.assigned:""}))}),{peers,n:i});
   await w.getByText((i+1)+"/3 Conduits ready").waitFor();
   await shot("cj-"+(i+1)+"ready");assert.equal(await w.getByRole("button",{name:"Finish setup"}).isEnabled(),i===2);
   const own=await client.page.evaluate(()=>window.PitCommandBackup());assert.equal(own.event.name,"PRACTICE · REBUILT");assert.equal(own.event.matches.length,3);
   assert.deepEqual(client.errors,[]);
  }
  await w.getByRole("button",{name:"Finish setup",exact:true}).click();await w.waitFor({state:"hidden"});
  await page.evaluate(()=>window.mockSetup({mode:"hub",running:true,syncState:"synced",syncLabel:"3/3 Connected"}));
  await page.waitForFunction(()=>document.getElementById("gridSyncNow").dataset.syncState==="synced");await shot("cj-complete");
  assert.deepEqual(errors,[]);for(const client of clients)await client.ctx.close();await ctx.close();
  console.log("First-time setup exact wizard flow verified (native pairing/transport mocked) "+width+"x"+height);
 }
}finally{await browser.close();}
