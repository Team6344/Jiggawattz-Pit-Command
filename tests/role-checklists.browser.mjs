import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve("dist");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".woff2":"font/woff2",".json":"application/json",".svg":"image/svg+xml"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],executablePath:process.env.CHROMIUM_PATH});
const output=process.env.SCREENSHOT_DIR||"/tmp/grid-checklist-screens";await mkdir(output,{recursive:true});
try{
 for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true});
  await ctx.route("**/*",async route=>{const u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith("/app/"))return route.abort();const path=resolve(dist,"."+u.pathname.slice(4));if(!path.startsWith(dist+sep))return route.abort();try{return route.fulfill({body:await readFile(path),contentType:types[extname(path)]||"application/octet-stream"});}catch{return route.fulfill({status:404,body:""});}});
  const page=await ctx.newPage();let errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem("pitCrewRole","all"));
  await page.goto(origin+"/app/index.html");await page.waitForFunction(()=>window.PitCommandBackup&&window.PitCommandClock&&window.JiggaGridOpenSettings);
  await page.evaluate(p=>{window.PitCommandNativeLayout({portrait:p,keyboard:false});window.PitCommandClock({source:"junction"});const b=window.PitCommandBackup();b.event={name:"Practice",matches:[{id:"q1",label:"Q1"},{id:"q2",label:"Q2"}]};window.PitCommandRestore(b);},height>width);
  await page.evaluate(()=>window.JiggaGridOpenSettings("event"));
  await page.locator("#openRoleChecklists").click();
  const panel=page.locator("#roleChecklistSettings");
  await panel.getByLabel("Check 2",{exact:true}).fill("Check intake guards");
  await panel.getByRole("button",{name:"Add check",exact:true}).click();
  await panel.getByLabel("Check 3",{exact:true}).fill("Check wheel fasteners");
  await panel.getByRole("button",{name:"↑ Up",exact:true}).nth(2).click();
  await panel.getByRole("button",{name:"Review changes",exact:true}).click();
  assert.match(await panel.innerText(),/Check wheel fasteners/);
  await page.screenshot({path:output+"/review-"+width+".png"});
  await panel.getByRole("button",{name:"Save checklist for future matches",exact:true}).click();
  await panel.waitFor({state:"hidden"});
  const event=await page.evaluate(()=>window.PitCommandBackup().event);
  assert.equal(event.matches[0].checklist,undefined);assert.deepEqual(event.matches[1].checklist.roles.mechanical.map(x=>x.label),["Bumper Color Checked","Check wheel fasteners","Check intake guards"]);
  await page.evaluate(()=>{const b=window.PitCommandBackup();b.event.matches[0].finished=true;window.PitCommandRestore(b);});
  await page.reload();await page.waitForFunction(()=>window.PitCommandBackup&&window.PitCommandClock);
  await page.evaluate(()=>window.PitCommandClock({source:"junction"}));
  await page.getByText("Check wheel fasteners",{exact:true}).first().waitFor();
  await page.locator(".event-desk label").filter({hasText:"Check wheel fasteners"}).locator("input").check();
  assert.equal(await page.evaluate(()=>window.PitCommandBackup().event.matches[1].checklistState[window.PitCommandBackup().event.matches[1].checklist.roles.mechanical[1].id]),true);
  await page.screenshot({path:output+"/tasks-"+width+".png"});
  await page.evaluate(()=>{window.PitCommandClock({source:"local"});window.JiggaGridOpenSettings("event");});
  assert.equal(await page.locator("#openRoleChecklists").isVisible(),false);
  assert.deepEqual(errors,[]);console.log("Checklist editor, version persistence, rendered task, role guard passed",width,height);
  await ctx.close();
 }
}finally{await browser.close();}
