// SPDX-License-Identifier: GPL-3.0-only. Native state is a mock; no RF tested.
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve("dist");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],executablePath:process.env.CHROMIUM_PATH});
const output=process.env.WIZARD_SCREENSHOTS||"/tmp/grid-wizard-screens";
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
try{
 for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960]]){
   const {page,ctx,errors}=await open(width,height);
   const w=page.getByRole("dialog",{name:"Setup wizard"});await w.waitFor();
   assert.match(await w.innerText(),/1 · Tablet identity/);
   await w.getByLabel("Tablet role").selectOption("hub");await w.getByLabel("Tablet name").fill("GRID-CJ");
   await page.screenshot({path:output+"/hub-identity-"+width+".png"});
   await w.getByRole("button",{name:"Next",exact:true}).click();await w.getByLabel("Competition event name").fill("Belleville");
   await w.getByLabel("TBA event code (optional)").fill("2026MIBEL");
   await w.locator('input[type=file]').setInputFiles({name:"tba.txt",mimeType:"text/plain",buffer:Buffer.from("  WIZARD-FAKE-KEY\n")});
   await page.waitForFunction(()=>localStorage.getItem("tbaapikey")==="WIZARD-FAKE-KEY");
   assert.equal(await page.evaluate(()=>JSON.stringify(window.PitCommandBackup()).includes("WIZARD-FAKE-KEY")),false);
   await w.getByRole("button",{name:"Save event",exact:true}).click();
   assert.equal(await page.evaluate(()=>window.PitCommandSetupMeta().value.event),"Belleville");
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("jiggagrid.tbaSelection.v1")).code),"2026mibel");
   await page.evaluate(()=>window.JiggaInternetStatus("offline"));
   assert.match(await w.locator("[data-internet-status]").textContent(),/offline/);
   await w.getByRole("button",{name:"Load TBA event (optional)",exact:true}).click();
   assert.match(await w.locator(".wizard-status").textContent(),/No internet connection/);
   await page.evaluate(()=>window.JiggaInternetStatus("unvalidated"));
   assert.match(await w.locator("[data-internet-status]").textContent(),/no internet verified/);
   await page.evaluate(()=>window.JiggaInternetStatus("online"));
   assert.match(await w.locator("[data-internet-status]").textContent(),/connected/);

   await page.screenshot({path:output+"/hub-event-"+width+".png"});
   await w.getByRole("button",{name:"Start Junction",exact:true}).click();await w.getByText("3 · Ready for competition").waitFor();
   assert.equal(await w.getByRole("button",{name:"Finish setup",exact:true}).isEnabled(),false);
   await page.evaluate(()=>window.mockSetup({mode:"hub",running:true,peers:[{address:"AB:CD:EF:12:34:56",label:"Mechanical tablet",displayName:"MECH-01",paired:true,approved:false,connected:false}]}));
   await w.getByText("MECH-01").waitFor();await w.locator(".settings-peer select").selectOption("mechanical");
   page.once("dialog",d=>d.accept());await w.getByRole("button",{name:"Approve",exact:true}).click();
   await page.waitForFunction(()=>window.mockSetupRequests.some(r=>r.action==="approval"&&r.role==="mechanical"));
   await page.screenshot({path:output+"/hub-ready-"+width+".png"});
   assert.ok(await w.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.evaluate(()=>{
     const backup=window.PitCommandBackup();backup.event={name:"Belleville",matches:[{id:"q1",label:"Q1",checks:[]}]};backup.notes.batteries=[{id:"marty",label:"Marty",voltage:"12.7",status:"ready"}];window.PitCommandRestore(backup);
     window.mockSetup({mode:"hub",running:true,peers:["mechanical","electrical","controls"].map((assignedRole,i)=>({address:"AB:CD:EF:12:34:5"+i,label:"EC-"+i,displayName:"EC-"+i,paired:true,approved:true,connected:true,configurationReady:true,assignedRole}))});
   });
   await page.waitForFunction(()=>!document.querySelector(".wizard-actions .wizard-primary").disabled);
   assert.equal(await w.locator(".settings-peer").count(),3,"Ready registry agrees with count");
   await page.screenshot({path:output+"/hub-all-ready-"+width+".png"});
   await w.getByRole("button",{name:"Finish later",exact:true}).click();await page.evaluate(()=>window.JiggaGridOpenSettings("identity"));
   await page.locator("#openSetupWizard").click();await w.waitFor();assert.match(await w.innerText(),/3 · Ready for competition/);
   assert.deepEqual(errors,[]);await ctx.close();
   const client=await open(width,height,{peers:[{address:"AB:CD:EF:12:34:57",label:"GRID-CJ",paired:true}]});
   const cw=client.page.getByRole("dialog",{name:"Setup wizard"});await cw.waitFor();
   await cw.getByLabel("Tablet role").selectOption("spoke");await cw.getByLabel("Tablet name").fill("EC-01");await cw.getByRole("button",{name:"Next",exact:true}).click();
   await cw.getByLabel("Paired Junction").selectOption("AB:CD:EF:12:34:57");
   assert.equal(await cw.getByLabel("Competition event name").count(),0);
   await client.page.screenshot({path:output+"/client-connect-"+width+".png"});
   await cw.getByRole("button",{name:"Request approval"}).click();await cw.getByText("3 · Ready for competition").waitFor();
   assert.equal(await cw.getByRole("button",{name:"Finish setup"}).isEnabled(),false);
   await client.page.evaluate(()=>{
      const data=window.PitCommandBackup();data.event={name:"Belleville",matches:[{id:"q1",label:"Q1",checks:[]}]};window.PitCommandRestore(data);
      const applied=window.PitCommandSetupApply({version:1,role:"mechanical",team:"6344",event:"Belleville"});if(!applied.ok)throw Error(applied.error);
      window.mockSetup({mode:"spoke",setupReady:true,setupAssigned:"mechanical",setupPreviouslyConfirmed:true,selected:"AB:CD:EF:12:34:57"});
   });
   await client.page.waitForFunction(()=>!document.querySelector(".wizard-actions .wizard-primary").disabled);
   await client.page.screenshot({path:output+"/client-ready-"+width+".png"});
   await cw.getByRole("button",{name:"Finish setup"}).click();
   await client.page.evaluate(()=>window.JiggaGridOpenSettings("identity"));
   assert.equal(await client.page.locator("#eventName").isDisabled(),true);assert.equal(await client.page.locator("#pitCrewRole").isDisabled(),true);assert.equal(await client.page.locator("#teamNumber").isDisabled(),true);assert.equal(await client.page.locator("#tbaapikey").isDisabled(),true);
   assert.deepEqual(client.errors,[]);await client.ctx.close();console.log("Wizard hub/client and durable-config mock: "+width+"x"+height+" PASS");
 }
 const migrated=await open(800,1280,{mode:"hub",running:true});await migrated.page.waitForTimeout(450);assert.equal(await migrated.page.locator(".setup-wizard").count(),0);await migrated.ctx.close();
}finally{await browser.close();}
