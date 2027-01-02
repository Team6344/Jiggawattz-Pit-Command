import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const origin="https://appassets.androidplatform.net",dist=resolve("dist");
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json"};
const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try{
 for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true});
  await context.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||!url.pathname.startsWith("/app/"))return route.abort();
    const file=resolve(dist,"."+url.pathname.slice(4));if(!file.startsWith(dist+sep))return route.abort();
    try{return route.fulfill({body:await readFile(file),contentType:types[extname(file)]||"application/octet-stream"});}catch{return route.fulfill({status:404,body:""});}
  });
  await context.addInitScript(()=>{if(window.top===window){localStorage.setItem("pitCrewRole","electrical");localStorage.setItem("tbaapikey","fictional-prior-key");}});
  const page=await context.newPage(),errors=[]; let acceptDialogs=true; page.on("dialog",d=>acceptDialogs?d.accept():d.dismiss());
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/app/index.html");
  await page.evaluate(portrait=>window.PitCommandNativeLayout?.({portrait,keyboard:false}),height>width);
  await page.evaluate(()=>{
    const channel=new MessageChannel();
    window.suiteNativeTest=[];
    let reset=false,lab=true,name="Pit Junction",dimDelay=60,dimDrop=80,dimEnabled=true,mode="hub",peer="",stopped=false,auto=false;
    window.testUnavailableResetVisibility=()=>{lab=false;snapshot();};
    window.testToolbar=(syncState,syncLabel,running=true)=>channel.port1.postMessage(JSON.stringify({kind:"toolbar-status",syncState,syncLabel,mode,running}));
    function snapshot(extra={}){channel.port1.postMessage(JSON.stringify({kind:"settings-state",labResetAvailable:lab,name,id:"AB12",role:reset?"UNCONFIGURED":"CENTRAL JUNCTION TABLET",status:reset?"Unconfigured":"Pit Junction #AB12 · Drive Team · Junction ready · 1/3 approved",syncState:reset||stopped?"idle":"reconnecting",syncLabel:reset?"Sync":mode==="hub"?(stopped?"Start Junction":"1/3 Connected"):"Reconnecting",connectionStatus:reset?"Unconfigured":"Junction ready · 1/3 approved",mode:reset?"":mode,selected:reset?"":peer,permitted:true,dimEnabled,dimDelay,dimDrop,details:"Bluetooth: On\nLast sync: 10:00",running:!reset&&mode==="hub"&&!stopped,manuallyStopped:stopped,auto,peers:[{address:"00:11:22:33:44:55",label:"Mechanical #BC23 · Mechanical",displayName:"Mechanical #BC23",role:"Mechanical",approved:!reset,paired:true,connected:!reset,lastSync:"10:00"}],log:"Heartbeat: 7 s",...extra}));}
    channel.port1.onmessage=e=>{
      window.suiteNativeTest.push(e.data);
      let msg;try{msg=JSON.parse(e.data)}catch{return}
      if(msg.action==="reset-lab"&&msg.confirmation==="RESET")reset=true;
      if(msg.action==="mode"){mode=msg.mode;peer=msg.address||"";stopped=false;auto=mode==="spoke";snapshot();}
      if(msg.action==="junction-stop"){stopped=true;snapshot();}
      if(msg.action==="junction-start"){stopped=false;snapshot();}
      if(msg.action==="state"||msg.action==="toolbar-ready"||msg.action==="reset-lab")snapshot();
      if(msg.action==="rename"||msg.action==="dimming"){
        snapshot(); // a stale periodic snapshot arrives before the acknowledgement
        setTimeout(()=>{
          const failure=msg.name==="FAIL";
          if(!failure&&msg.action==="rename")name=msg.name;
          if(msg.action==="dimming"){dimDelay=msg.seconds;dimDrop=msg.drop;dimEnabled=msg.enabled;}
          snapshot({requestId:msg.requestId,saveOk:!failure,notice:failure?"Could not save tablet name.":"Saved."});
        },150);
      }

    };channel.port1.start();
    window.postMessage("jiggagrid:touch-size",window.location.origin,[channel.port2]);
  });
  await page.waitForFunction(()=>window.suiteNativeTest.includes("crew-role:electrical"));
  await page.locator("#gridSyncBar").waitFor({state:"visible"});
  await page.waitForFunction(()=>document.getElementById("gridSyncNow").textContent==="1/3 Connected");
  assert.equal(await page.locator("#gridSyncDetails").count(),0,"no verbose header status");
  if(await page.locator("#labReleaseBadge").isVisible())assert.ok(await page.locator("#labReleaseBadge").evaluate(e=>{
    const r=document.createRange();r.selectNodeContents(e);
    const text=r.getBoundingClientRect(),box=e.getBoundingClientRect(),owner=e.parentElement.getBoundingClientRect();
    return text.left>=box.left&&text.right<=box.right&&box.right<=owner.right+1;
  }),"Lab release badge text and background stay within brand column");
  assert.ok(await page.locator("#header").evaluate(e=>e.scrollWidth<=e.clientWidth+1),"integrated header fits viewport");

  for(const [status,label,color] of [["reconnecting","1/3 Connected","rgb(244, 119, 33)"],["syncing","2/3 Connected","rgb(37, 99, 235)"],["synced","3/3 Connected","rgb(46, 125, 50)"],["error","1/3 Connected","rgb(185, 28, 28)"],["idle","Start Junction","rgb(36, 43, 69)"]]){
    await page.evaluate(([st,txt])=>window.testToolbar(st,txt),[status,label]);
    await page.waitForFunction(st=>document.getElementById("gridSyncNow").dataset.syncState===st,status);
    assert.equal(await page.locator("#gridSyncNow").textContent(),label);
    assert.equal(await page.locator("#gridSyncNow").evaluate(e=>getComputedStyle(e).backgroundColor),color);
  }
  await page.evaluate(()=>window.testToolbar("reconnecting","1/3 Connected"));
  if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+"/grid-main-"+width+"x"+height+".png"});
  await page.locator("#gridSyncSettings").click();
  await page.locator("#tabletName").waitFor({state:"visible"});
  await page.waitForFunction(()=>document.getElementById("tabletName").value==="Pit Junction");
  assert.equal(await page.locator("#settingscontainer").isVisible(),true);
  assert.equal(await page.locator("#settingscontainer").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(35, 43, 70)");
  assert.equal(await page.locator(".settings-title").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(39, 51, 79)");
  assert.equal(await page.locator(".settingsdiv").first().evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(27, 34, 55)");
  assert.equal(await page.locator("#settingscontainer").evaluate(e=>getComputedStyle(e).borderTopColor),"rgb(82, 97, 127)");
  assert.equal(await page.locator("#closeSettingsBtn").isVisible(),true);
  if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+"/grid-settings-"+width+"x"+height+".png"});
  assert.equal(await page.locator("#connectionPeer").isDisabled(),true);
  assert.equal(await page.locator("#saveConnectionMode").isDisabled(),true);
  assert.deepEqual(await page.locator("#connectionMode option").evaluateAll(es=>es.map(e=>e.value)),["","hub","spoke"]);
  await page.locator("#junctionControl").click();await page.locator(".settings-confirm").getByRole("button",{name:"Cancel",exact:true}).click();
  assert.equal(await page.evaluate(()=>window.suiteNativeTest.some(v=>v.includes('"action":"junction-stop"'))),false);
  await page.locator("#junctionControl").click();await page.locator(".settings-confirm").getByRole("button",{name:"Confirm",exact:true}).click();
  await page.waitForFunction(()=>document.getElementById("gridSyncNow").textContent==="Start Junction");
  await page.locator("#refreshNativeSettings").click();
  assert.equal(await page.locator("#gridSyncNow").textContent(),"Start Junction");

  await page.locator("#connectionMode").selectOption("spoke");
  assert.equal(await page.locator("#connectionPeer").isEnabled(),true);
  assert.equal(await page.locator("#saveConnectionMode").isDisabled(),true);
  await page.locator("#connectionPeer").selectOption("00:11:22:33:44:55");
  assert.equal(await page.locator("#saveConnectionMode").isEnabled(),true);
  await page.locator("#saveConnectionMode").click();await page.locator(".settings-confirm").getByRole("button",{name:"Cancel",exact:true}).click();
  assert.equal(await page.evaluate(()=>window.suiteNativeTest.some(v=>v.includes('"action":"mode"'))),false);
  await page.locator("#connectionMode").selectOption("hub");
  assert.equal(await page.locator("#connectionPeer").isDisabled(),true);
  assert.equal(await page.locator("#saveConnectionMode").isDisabled(),true);
  await page.locator("#connectionMode").selectOption("spoke");
  await page.locator("#connectionPeer").selectOption("00:11:22:33:44:55");
  await page.locator("#saveConnectionMode").click();await page.locator(".settings-confirm").getByRole("button",{name:"Confirm",exact:true}).click();
  await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"mode"')&&v.includes('"mode":"spoke"')));
  await page.waitForFunction(()=>document.getElementById("connectionAuto").checked);
  await page.locator("#gridSyncNow").click();await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"sync-now"')));
  await page.waitForFunction(()=>document.getElementById("saveConnectionMode").disabled);
  await page.locator("#connectionMode").selectOption("hub");
  await page.locator("#saveConnectionMode").click();await page.locator(".settings-confirm").getByRole("button",{name:"Confirm",exact:true}).click();
  await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"mode"')&&v.includes('"mode":"hub"')));
  await page.waitForFunction(()=>document.getElementById("saveConnectionMode").disabled);
  await page.locator("#androidBluetoothSettings").click();await page.locator(".settings-confirm").getByRole("button",{name:"Confirm",exact:true}).click();
  await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"android-bluetooth"')));await page.locator("#gridSyncSettings").click();await page.waitForFunction(()=>document.getElementById("tabletName").value==="Pit Junction");
  await page.locator("#tabletName").fill("Drive Junction");
  await page.locator("#tabletName").press("Tab");
  await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"rename"')&&v.includes("Drive Junction")));
  await page.waitForFunction(()=>document.getElementById("settingsFeedback").textContent==="Saved.");
  assert.equal(await page.locator("#tabletName").inputValue(),"Drive Junction");
  await page.locator("#tabletName").fill("FAIL");await page.locator("#tabletName").press("Tab");
  await page.waitForFunction(()=>document.getElementById("settingsFeedback").textContent==="Could not save tablet name.");
  await page.locator("#idleDimDelay").fill("14");await page.locator("#idleDimDelay").press("Tab");
  assert.match(await page.locator("#settingsFeedback").textContent(),/15–600/);
  assert.equal(await page.evaluate(()=>window.suiteNativeTest.some(v=>v.includes('"seconds":14'))),false);
  await page.locator("#idleDimDelay").fill("120");await page.locator("#idleDimDelay").press("Tab");
  await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"dimming"')&&v.includes('"seconds":120')));
  await page.locator("#approvedTablets").getByRole("button",{name:"Remove approval",exact:true}).click();await page.locator(".settings-confirm").getByRole("button",{name:"Cancel",exact:true}).click();assert.equal(await page.evaluate(()=>window.suiteNativeTest.some(v=>v.includes('"action":"approval"'))),false);await page.locator("#approvedTablets").getByRole("button",{name:"Remove approval",exact:true}).click();await page.locator(".settings-confirm").getByRole("button",{name:"Confirm",exact:true}).click();
  await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"approval"')&&v.includes('"allow":false')));
  for(const group of ["identity","connections","display","event","files","advanced","about","alerts","offline"]){
    await page.evaluate(g=>window.JiggaGridOpenSettings(g),group);
    assert.equal(await page.locator("#settingscontainer").isVisible(),true);
    const section=page.locator('[data-settings-group="'+group+'"]');
    assert.equal(await section.count(),1);
    assert.ok(await section.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  // No footer or redundant Save actions. Invalid test-mode draft does not block a separate ordinary setting.
  assert.equal(await page.locator("#savebutton,#saveTabletName,#saveIdleDimming,#saveConnectionAuto").count(),0);
  await page.evaluate(()=>window.JiggaGridOpenSettings("event"));
  assert.equal(await page.locator("#tbaapikey").inputValue(),"");
  assert.match(await page.locator("#tbaKeyStatus").textContent(),/Key saved/);
  await page.locator("#tbaapikey").fill("fictional-replacement-key");await page.locator("#tbaapikey").press("Tab");
  assert.equal(await page.locator("#tbaapikey").inputValue(),"", "committed key never refilled into DOM");
  assert.equal(await page.evaluate(()=>localStorage.getItem("tbaapikey")),"fictional-replacement-key");
  await page.locator("#tbaapikey").fill(" ");await page.locator("#tbaapikey").press("Tab");
  assert.equal(await page.evaluate(()=>localStorage.getItem("tbaapikey")),"fictional-replacement-key");
  assert.equal(await page.evaluate(()=>JSON.stringify(window.PitCommandBackup()).includes("fictional-replacement-key")),false);
  await page.locator("#removeTbaKey").click();await page.locator(".settings-confirm").getByRole("button",{name:"Cancel",exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem("tbaapikey")),"fictional-replacement-key");
  await page.locator("#removeTbaKey").click();await page.locator(".settings-confirm").getByRole("button",{name:"Confirm",exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem("tbaapikey")),"");
  assert.equal(await page.locator("#removeTbaKey").isVisible(),false);
  await page.locator("#tbaKeyFile").setInputFiles({name:"key.txt",mimeType:"text/plain",buffer:Buffer.from("  fictional-file-key\n")});
  await page.waitForFunction(()=>localStorage.getItem("tbaapikey")==="fictional-file-key");
  assert.equal(await page.locator("#tbaapikey").inputValue(),"");
  await page.locator("#tbaKeyFile").setInputFiles({name:"key.txt",mimeType:"text/plain",buffer:Buffer.from("bad\nsecond")});
  await page.waitForFunction(()=>document.querySelector("#settingsFeedback").textContent.includes("valid TBA"));
  assert.equal(await page.evaluate(()=>localStorage.getItem("tbaapikey")),"fictional-file-key");


  await page.evaluate(()=>window.JiggaGridOpenSettings("advanced"));
  await page.locator("#testMode").check();
  assert.match(await page.locator("#settingsFeedback").textContent(),/valid test date/);
  await page.evaluate(()=>window.JiggaGridOpenSettings("display"));
  await page.locator("#touchSize").selectOption("large");
  assert.equal(await page.evaluate(()=>localStorage.getItem("pitCommand.touchSize.v1")),"large");
  await page.evaluate(()=>window.JiggaGridOpenSettings("identity"));
  await page.locator("#pitCrewRole").selectOption("controls");
  await page.locator("#closeSettingsBtn").click();
  await page.waitForFunction(()=>window.suiteNativeTest.includes("crew-role:controls"));
  assert.equal(await page.locator("#pitCrewRoleBadge").textContent(),"Programming");
  assert.equal(await page.locator("#layoutEditorBtn,#cardsBtn,#openAppearanceEditorBtn,#motionEffects").count(),0);
  await page.evaluate(()=>window.JiggaGridOpenSettings("identity"));
  await page.locator("#pitCrewRole").selectOption("drive");
  await page.locator("#closeSettingsBtn").click();
  await page.evaluate(()=>{
    const b=window.PitCommandBackup();
    const crew=Object.fromEntries(["mechanical","electrical","controls"].map(role=>[role,{by:role,at:"2026-12-27T11:00:00Z",token:role}]));
    b.event.matches=[{id:"blue-test",label:"Q1",checks:[true,true,true,true,false,false,false,true,true,true,true],crew,battery:{id:"doc",label:"Doc",startVoltage:"12.7",endVoltage:""}}];
    window.PitCommandRestore(b);window.PitCommandClock({source:"junction"});
  });
  await page.waitForFunction(()=>window.suiteNativeTest.includes("signoff:crew-ready"));
  assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"crew-ready");

  await page.evaluate(()=>window.JiggaGridOpenSettings("connections"));
  await page.locator("#resetBluetoothDetails summary").click();
  await page.locator("#cancelLabBluetooth").click();
  assert.equal(await page.evaluate(()=>window.suiteNativeTest.some(v=>v.includes('"action":"reset-lab"'))),false);
  await page.locator("#resetBluetoothDetails summary").click();
  const saved=await page.evaluate(()=>JSON.stringify(window.PitCommandBackup().event));
  assert.equal(await page.locator("#resetLabBluetooth").isDisabled(),true);
  await page.locator("#resetBluetoothConfirm").fill("reset");
  assert.equal(await page.locator("#resetLabBluetooth").isDisabled(),true);
  await page.locator("#resetBluetoothConfirm").fill("RESET");
  assert.equal(await page.locator("#resetLabBluetooth").isEnabled(),true);
  await page.locator("#resetLabBluetooth").click();
  await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"reset-lab"')&&v.includes('"confirmation":"RESET"')));
  await page.waitForFunction(()=>document.getElementById("connectionMode").value==="");
  assert.equal(await page.locator("#saveConnectionMode").isDisabled(),true);
  assert.equal(await page.locator("#approvalSection").isVisible(),false);
  assert.equal(await page.locator("#scoutLinkSection").count(),0);
  assert.equal(await page.locator("#tabletName").inputValue(),"Drive Junction");
  assert.equal(await page.evaluate(()=>JSON.stringify(window.PitCommandBackup().event)),saved);
  await page.evaluate(()=>window.testUnavailableResetVisibility());
  assert.equal(await page.locator("#resetLabBluetooth").isVisible(),false);
  await page.evaluate(()=>window.JiggaGridOpenSettings("advanced"));
  await page.locator("#resetAppDetails summary").click();
  assert.equal(await page.locator("#resetApplicationBtn").isDisabled(),true);
  await page.locator("#resetAppConfirm").fill("reset");assert.equal(await page.locator("#resetApplicationBtn").isDisabled(),true);
  await page.locator("#resetAppConfirm").fill("RESET");assert.equal(await page.locator("#resetApplicationBtn").isEnabled(),true);
  await page.locator("#resetAppDetails summary").click();assert.equal(await page.locator("#resetAppConfirm").inputValue(),"");
  assert.equal(await page.evaluate(()=>window.suiteNativeTest.some(v=>v.includes('"action":"reset-app"'))),false);
  await page.locator("#resetAppDetails summary").click();await page.locator("#resetAppConfirm").fill("RESET");
  await page.locator("#resetApplicationBtn").click();await page.waitForFunction(()=>window.suiteNativeTest.some(v=>v.includes('"action":"reset-app"')&&v.includes('"confirmation":"RESET"')));
  assert.equal(await page.evaluate(()=>window.suiteNativeTest.filter(v=>v.includes('"action":"reset-app"')).length),1);
  assert.equal(await page.evaluate(()=>JSON.stringify(window.PitCommandBackup().event)),saved,'mock native reset does not send or mutate pit journal');
  await page.evaluate(()=>window.JiggaGridOpenSettings("about"));
  assert.equal(await page.locator("#legalNotices details").count(),1);
  assert.equal(await page.locator("#legalNotices details pre").count(),3);assert.equal(await page.locator("#legalNotices details").getAttribute("open"),null);
  await page.locator("#legalNotices details summary").click();assert.match(await page.locator("#gplLicenseText").innerText(),/GNU GENERAL PUBLIC LICENSE/);
  assert.match(await page.locator("#projectNoticeText").innerText(),/NateRodAlv\/PitBeacon/);
  assert.ok((await page.locator("#gridSyncSettings").boundingBox()).height>=47);
  assert.deepEqual(errors,[]);
  console.log("Native settings dispatch and role labeling passed "+width+"x"+height);
  await context.close();
 }
}finally{await browser.close();}
