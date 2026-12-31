import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright";

// By default these are exact Scout model-generated fictional fixtures. Point
// SCOUT_FIXTURE_DIR at the other app's actual browser export directory to
// exercise the identical file path across both deployed web views.
const fixtureDir=process.env.SCOUT_FIXTURE_DIR;
const inputs=fixtureDir?[
  resolve(fixtureDir,"confirmed.json"), resolve(fixtureDir,"confirmed.json.rejected.json"), resolve(fixtureDir,"confirmed.json.corrected.json")
]:["confirmed","rejected","corrected"].map(name=>resolve("tests/fixtures/scout/synthetic-"+name+".json"));
const snapshots=await Promise.all(inputs.map(async path=>JSON.parse(await readFile(path,"utf8"))));
const [confirmed,,corrected]=snapshots;
assert.deepEqual(snapshots.map(x=>x.reports.length),[6,5,6]);
const lineup=Object.fromEntries(confirmed.reports.map(r=>[r.station,r.teamNumber]));
const own=lineup.B3;
const lineupMatch={id:"q2",label:"Q2",alliance:"blue",partners:[lineup.B1,lineup.B2].join(", "),opponents:[lineup.R1,lineup.R2,lineup.R3].join(", "),stations:{red:[lineup.R1,lineup.R2,lineup.R3],blue:[lineup.B1,lineup.B2,lineup.B3]}};
const origin="https://appassets.androidplatform.net",dist=resolve("dist");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try {
  for (const [width,height] of [[1280,800],[600,960]]) {
    const context=await browser.newContext({viewport:{width,height},hasTouch:true});
    let offlineTba=false,offlineEpa=false;
    const officialCode="2026test";
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.hostname==="api-statbotics.popcornpenguins.com"){
        assert.equal(url.pathname,"/v3/team_events");
        assert.equal(url.searchParams.get("event"),officialCode);
        assert.equal(route.request().headers()["x-tba-auth-key"],undefined);
        if(offlineEpa)return route.abort();
        return route.fulfill({json:[{team:own,event:officialCode,year:2026,epa:{total_points:{mean:39.5},breakdown:{auto_points:0,teleop_points:32,endgame_points:7.5}}}],headers:{"access-control-allow-origin":"*"}});
      }
      if(url.hostname==="frc.agameserver.org"){
        assert.equal(url.pathname,"/api/team/"+own+"/rating");assert.equal(url.search,"?year=2026");assert.equal(route.request().headers()["x-tba-auth-key"],undefined);
        return route.fulfill({json:{year:2026,rating:{rating:41.2,uncertainty:2,events:[{event_key:officialCode,rating:38.2}]}},headers:{"access-control-allow-origin":"*"}});
      }
      if(url.hostname==="www.thebluealliance.com"){
        assert.notEqual(route.request().headers()["x-tba-auth-key"],undefined);
        if(offlineTba)return route.abort();
        const allowed={"/api/v3/event/2026test/oprs":{oprs:{["frc"+own]:31.2},dprs:{["frc"+own]:-4.5},ccwms:{["frc"+own]:35.7}},"/api/v3/event/2026test/rankings":{rankings:[{team_key:"frc"+own,rank:1,record:{wins:2,losses:0,ties:0}}]},"/api/v3/event/2026test/matches/simple":[{key:"2026test_qm1",event_key:"2026test",alliances:{red:{team_keys:[lineup.R1,lineup.R2,lineup.R3].map(t=>"frc"+t),score:55},blue:{team_keys:[lineup.B1,lineup.B2,lineup.B3].map(t=>"frc"+t),score:31}}}]};
        if(Object.hasOwn(allowed,url.pathname))return route.fulfill({json:allowed[url.pathname],headers:{"access-control-allow-origin":"*"}});
        return route.fulfill({status:404,body:"Fixture route only",headers:{"access-control-allow-origin":"*"}});
      }
      if(url.origin!==origin||!url.pathname.startsWith("/app/"))return route.abort();
      const path=resolve(dist,"."+url.pathname.slice(4));if(!path.startsWith(dist+sep))return route.abort();
      try {return route.fulfill({body:await readFile(path),contentType:types[extname(path)]||"application/octet-stream"});}
      catch{return route.fulfill({status:404,body:""});}
    });
    await context.addInitScript(({eventCode,own,lineupMatch})=>{
      if(window.top!==window)return;
      window.PitCommandNativeClockSample={source:"junction",epoch:Date.now(),age:0};
      if(!localStorage.getItem("scoutFixture")){
        localStorage.setItem("scoutFixture","1");
        localStorage.setItem("teamNumber",String(own));
        localStorage.setItem("pitCrewRole","drive");
        localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:eventCode,matches:[lineupMatch]}));
        localStorage.setItem("pitNotes",JSON.stringify({version:2,tasks:[],batteries:[],parts:[],checkins:[]}));
      }
    },{eventCode:confirmed.eventCode,own,lineupMatch});
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.on("dialog",dialog=>dialog.accept());
    await page.goto(origin+"/app/index.html");
    await page.getByRole("button",{name:"Match scouting",exact:true}).click();
    const panel=page.locator(".crew-fullscreen-scouting");
    await panel.waitFor();
    assert.match(await panel.innerText(),/No scouting transfer loaded/);
    assert.equal(await panel.locator(".scout-team").count(),6);
    const pitBefore=await page.evaluate(()=>({event:window.PitCommandBackup().event,notes:window.PitCommandBackup().notes,revision:localStorage.getItem("pitCommand.localRevision.v1")}));
    const file=panel.getByLabel("Scout confirmed-report transfer");
    await file.setInputFiles(inputs[0]);
    await panel.getByText("Imported 6 confirmed reports from JiggaScout.",{exact:true}).waitFor();
    const team2=panel.locator('[data-team-number="'+lineup.R2+'"]');
    const team3=panel.locator('[data-team-number="'+lineup.R3+'"]');
    const auto=confirmed.reports.find(r=>r.station==="R2").answers["rb26-auto-fuel"];
    if(auto===0)assert.match(await team2.innerText(),/Avg 0/);
    if(confirmed.reports.find(r=>r.station==="R3").answers["rb26-auto-fuel"]===null)assert.match(await team3.innerText(),/AUTO fuel scored \(estimate\): Not observed/);
    if(process.env.SCOUT_OVERVIEW&&width===1280)await page.screenshot({path:process.env.SCOUT_OVERVIEW});
    await team2.click();
    await panel.getByText("Team "+lineup.R2+" • Scouting details",{exact:true}).waitFor();
    if(process.env.SCOUT_SCREENSHOT&&width===1280)await page.screenshot({path:process.env.SCOUT_SCREENSHOT});
    await panel.locator(".scout-report summary").first().click();
    await panel.locator(".scout-answer").first().waitFor();
    // Exact Scout candidate rejection snapshot must remove the due robot from
    // the aggregate, not leave an old report or invent a zero.
    await file.setInputFiles(inputs[1]);
    await panel.getByText("Imported 5 confirmed reports from JiggaScout.",{exact:true}).waitFor();
    assert.match(await team2.innerText(),/No confirmed Scout reports/);
    // Drive the same bounded native-picker chunk entry point as Android.
    const bytes=await readFile(inputs[2]);
    const transfer=await page.evaluate(({encoded,total})=>{
      const transfer=window.PitCommandScoutFileTransfer, raw=atob(encoded), id="test-native-chunk";
      if(!transfer("start",id,"corrected.json",total))return false;
      for(let offset=0;offset<raw.length;offset+=4096){
        if(!transfer("chunk",id,btoa(raw.slice(offset,offset+4096)),offset))return false;
      }
      return transfer("finish",id);
    },{encoded:Buffer.from(bytes).toString("base64"),total:bytes.length});
    assert.equal(transfer,true);
    await panel.getByText("Imported 6 confirmed reports from JiggaScout.",{exact:true}).waitFor();
    assert.match(await team2.innerText(),/1 confirmed Scout report/);
    assert.match(await team2.innerText(),new RegExp("Avg "+corrected.reports.find(r=>r.station==="R2").answers["rb26-auto-fuel"]));
    await file.setInputFiles(inputs[0]);
    await panel.getByText("Older Scout export. No data changed; export a fresh copy.",{exact:true}).waitFor();
    const wrong=Buffer.from(JSON.stringify({...corrected,eventCode:"OTHER EVENT"}));
    await file.setInputFiles({name:"wrong.json",mimeType:"application/json",buffer:wrong});
    await panel.getByText(/Event mismatch: Grid/).waitFor();
    assert.match(await team2.innerText(),/1 confirmed Scout report/);
    assert.deepEqual(await page.evaluate(()=>({event:window.PitCommandBackup().event,notes:window.PitCommandBackup().notes,revision:localStorage.getItem("pitCommand.localRevision.v1")})),pitBefore);
    assert.ok(await panel.locator(".scout-team-grid").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.ok(await panel.locator(".scout-panel-body").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.ok((await panel.getByRole("button",{name:"Import Scout JSON",exact:true}).boundingBox()).height>=47);
    await page.reload();
    await page.getByRole("button",{name:"Match scouting",exact:true}).click();
    await panel.getByText(/6 confirmed reports • Exported/).waitFor();
    // Move to a separate event, with no Scout cache. TBA results work alone
    // as a distinct source; fixture routing forbids all outside traffic.
    await panel.getByRole("button",{name:"Back",exact:true}).click();
    await page.locator("#settingsBtn").click();
    await page.locator("#eventName").fill(officialCode);
    await page.locator("#eventName").press("Tab");
    assert.match(await page.locator("#settingsFeedback").textContent(),/clear the previous event schedule/);
    assert.equal(await page.evaluate(()=>window.PitCommandBackup().event.name),pitBefore.event.name);
    await page.locator("#closeSettingsBtn").click();
    // Deliberate new-event setup: previous fictional backup retained in the
    // test's pitBefore fixture; remove its old schedule before changing name.
    await page.getByRole("button",{name:"Remove",exact:true}).click();
    await page.locator("#settingsBtn").click();
    await page.locator("#eventName").fill(officialCode);
    await page.locator("#eventName").press("Tab");
    assert.equal(await page.evaluate(()=>window.PitCommandBackup().event.name),officialCode);
    await page.locator("#tbaapikey").fill("test-fixture-not-a-real-key");
    await page.locator("#tbaapikey").press("Tab");
    await page.locator("#closeSettingsBtn").click();
    await page.getByRole("button",{name:"Schedule",exact:true}).click();
    await page.locator('.desk-schedule-panel input[type="file"]').setInputFiles({name:"new-event.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({matches:[lineupMatch]}))});
    await page.getByText("Imported 1 matches.",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Match scouting",exact:true}).click();
    await panel.getByText(/No scouting transfer loaded for 2026TEST/).waitFor();
    await panel.getByRole("button",{name:"Refresh TBA",exact:true}).click();
    await panel.getByText("Official TBA data refreshed.",{exact:true}).waitFor();
    const ownCard=panel.locator('[data-team-number="'+own+'"]');
    assert.match(await ownCard.innerText(),/TBA rank 1/);
    await ownCard.click();assert.match(await panel.locator(".scout-team-detail").innerText(),/Average alliance score 31/);
    assert.match(await ownCard.innerText(),/No confirmed Scout reports/);
    await panel.getByRole("button",{name:"Refresh Statbotics EPA",exact:true}).click();
    await panel.getByText("Statbotics estimates refreshed.",{exact:true}).waitFor();
    assert.match(await ownCard.innerText(),/Statbotics EPA 39.5/);
    await ownCard.click();assert.match(await panel.locator(".scout-team-detail").innerText(),/Total 39.5 • Auto 0 • Teleop 32 • Endgame 7.5/);
    await panel.getByRole("button",{name:"Refresh TBA OPR",exact:true}).click();await panel.getByText("TBA OPR refreshed.",{exact:true}).waitFor();assert.match(await ownCard.innerText(),/OPR 31.2/);
    await panel.getByRole("button",{name:"Refresh FRC Analytics EPA",exact:true}).click();await panel.getByText("FRC Analytics refreshed.",{exact:true}).waitFor();assert.match(await panel.locator(".scout-team-detail").innerText(),/Season 41.2 · Event-start 38.2/);
    offlineEpa=true;
    await panel.getByRole("button",{name:"Refresh Statbotics EPA",exact:true}).click();
    await panel.locator(".scout-epa-source").getByText(/STALE • Updated/).waitFor();
    assert.match(await ownCard.innerText(),/Statbotics EPA 39.5/);
    // Synthetic same-event data also renders alongside ranking without
    // confusing the official alliance score with robot-level observations.
    await file.setInputFiles({name:"same-event.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...corrected,eventCode:"2026TEST"}))});
    await panel.getByText("Imported 6 confirmed reports from JiggaScout.",{exact:true}).waitFor();
    assert.match(await ownCard.innerText(),/1 confirmed Scout report/);
    assert.match(await ownCard.innerText(),/TBA rank 1/);
    offlineTba=true;
    await panel.getByRole("button",{name:"Refresh TBA",exact:true}).click();
    await panel.locator(".scout-tba-source").getByText(/STALE • Updated/).waitFor();
    await ownCard.click();assert.match(await panel.locator(".scout-team-detail").innerText(),/Average alliance score 31/);
    const copyReset=panel.locator(".scout-copy-reset");
    await copyReset.locator("summary").click();
    const clear=copyReset.getByRole("button",{name:"Clear local Scout copy",exact:true});
    assert.equal(await clear.isDisabled(),true);
    const typed=copyReset.getByLabel("Type CLEAR to confirm",{exact:true});
    await typed.fill("clear");assert.equal(await clear.isDisabled(),true);
    await typed.fill("CLEAR");assert.equal(await clear.isEnabled(),true);
    await copyReset.locator("summary").click();assert.equal(await typed.inputValue(),"");
    assert.match(await ownCard.innerText(),/1 confirmed Scout report/);
    await copyReset.locator("summary").click();await typed.fill("CLEAR");await clear.click();
    await panel.getByText("Scout cache cleared. Import a fresh transfer when needed.",{exact:true}).waitFor();
    assert.match(await ownCard.innerText(),/No confirmed Scout reports/);
    assert.match(await ownCard.innerText(),/TBA rank 1/);
    await panel.getByRole("button",{name:"Back",exact:true}).click();
    await page.locator("#settingsBtn").click();
    await page.locator("#pitCrewRole").selectOption("mechanical");
    await page.locator("#closeSettingsBtn").click();
    assert.equal(await page.getByRole("button",{name:"Match scouting",exact:true}).count(),0);
    assert.deepEqual(errors,[]);
    console.log("Scout/Grid 6→5→6, file/native chunk, stale/wrong event, cache/reopen, TBA-only + offline retention, no pit changes, role and layout passed "+width+"x"+height);
    await context.close();
  }
}finally{await browser.close();}
