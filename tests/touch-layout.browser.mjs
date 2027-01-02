// SPDX-License-Identifier: GPL-3.0-only
// Real-browser layout check for the Android-bundled web surface. Native
// toolbar, Android keyboard and radio still require a physical Lab tablet.
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright";
import { releaseBadgeText } from "../src/app/releaseChannel.js";

const origin = "https://appassets.androidplatform.net";
const dist = resolve("dist");
const expectedBadge=releaseBadgeText(JSON.parse(await readFile("package.json","utf8")).version);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".webp":"image/webp", ".wasm":"application/wasm", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json" };
const browser = await chromium.launch({ headless: true, args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"], ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH}: {}) });
try {
  for (const [width, height, scale] of [[1280,800,1], [800,1280,1], [960,600,2], [600,960,2]]) {
    const context = await browser.newContext({ viewport: {width,height}, deviceScaleFactor: scale, hasTouch: true });
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || !url.pathname.startsWith("/app/")) return route.abort();
      const file = resolve(dist, "." + url.pathname.slice(4));
      if (!file.startsWith(dist + sep)) return route.abort();
      try { await route.fulfill({ body: await readFile(file), contentType: types[extname(file)] || "application/octet-stream" }); }
      catch { await route.fulfill({ status: 404, body: "" }); }
    });
    // The native URL never registers a service worker. Seed only its top page;
    // the intentional sandboxed custom-card iframe has no storage access.
    await context.addInitScript(() => {
      if (window.top !== window) return;
      if(sessionStorage.getItem("testNativeJunction"))window.PitCommandNativeClockSample={source:"junction",epoch:Date.now(),age:0};
      if (!localStorage.getItem("testFixture")) {
        localStorage.setItem("testFixture", "true");
        localStorage.setItem("team6344-event-desk-v1", JSON.stringify({ name: "Lab", matches: [{id:"q1",label:"Q1",time:"10:45 AM",alliance:"red",partners:"254, 1678",opponents:"118, 2056, 1323",checks:[false,false,false,false,false]}] }));
        localStorage.setItem("pitNotes", JSON.stringify({version:2,tasks:[],batteries:[{id:"doc",label:"Emmett Brown",voltage:"12.8",cycles:"2",status:"ready"}],parts:[],checkins:[]}));
        localStorage.setItem("pitNotesSection","batteries");
      }
    });
    const page = await context.newPage();
    const startupErrors = [];
    page.on("pageerror", error => { startupErrors.push(error.message); console.error("App error:",error.message); });
    await page.goto(origin + "/app/index.html");
    assert.equal(await page.locator("#container").count(),1,"Required app mount");
    assert.equal(await page.locator(".grid-wordmark").innerText(),"JiggaGrid");
    assert.equal(await page.locator(".brand-eyebrow").innerText(),"YALE JIGGAWATTZ • FRC 6344");
    assert.equal(await page.locator(".grid-wordmark span").evaluate(el=>el.ownerDocument.defaultView.getComputedStyle(el).color),"rgb(244, 119, 33)");
    assert.equal(await page.locator("#errorcontainer").count(),1,"Required notification mount");
    await page.waitForSelector(".desk-checkbox");
    await page.waitForSelector(".batt-id");
    assert.equal(await page.locator("#labReleaseBadge").textContent(),expectedBadge);
    assert.equal(await page.locator("#labReleaseBadge").isVisible(),Boolean(expectedBadge));
    const header = page.locator(".desk-match-header");
    assert.match(await header.innerText(),/NEXT MATCH/);
    assert.match(await header.innerText(),/RED ALLIANCE/);
    assert.match(await header.innerText(),/10:45 AM/);
    assert.match(await header.innerText(),/254, 1678/);
    assert.match(await header.innerText(),/118, 2056, 1323/);
    const compactBox=await header.boundingBox();
    assert.ok(compactBox&&compactBox.height<125,`Match header too tall: ${JSON.stringify(compactBox)}`);
    assert.ok(await header.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Match header must not overflow horizontally");
    console.log(`Match header: ${width}×${height}: ${compactBox.height}px`);
    assert.equal(await page.locator(".desk-schedule-panel").isVisible(),false);
    assert.equal(await page.locator(".event-desk").getByLabel("Event",{exact:true}).count(),0);
    await page.getByRole("button",{name:"Schedule",exact:true}).click();
    for(const label of ["+ Add match","Import CSV/JSON","Load TBA event"]){
      assert.equal(await page.getByRole("button",{name:label,exact:true}).isVisible(),true);
    }
    await page.getByRole("button",{name:"+ Add match",exact:true}).click();
    await page.getByLabel("Match number",{exact:true}).fill("Temporary");
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    assert.equal(await page.locator(".desk-schedule-panel").isVisible(),false);
    await page.locator("#settingsBtn").click();
    assert.equal(await page.locator("#eventName").inputValue(),"Lab");
    await page.locator("#eventName").fill("Yale practice");
    await page.locator("#closeSettingsBtn").click();
    assert.equal(await page.locator(".desk-event-name").innerText(),"Lab","Prior event remains unchanged");
    assert.match(await page.locator(".desk-current h2").innerText(),/Q1/);
    async function minimum(locator, target, checkWidth = true) {
      const box = await locator.boundingBox();
      assert.ok(box && box.height >= target - 1 && (!checkWidth || box.width >= target - 1),
        `${width}x${height}: target ${target}; actual ${JSON.stringify(box)}`);
    }
    for (const [size,target] of [["standard",48],["large",56],["extra-large",64]]) {
      await page.locator("#settingsBtn").click();
      await page.locator("#touchSize").selectOption(size);
      await page.locator("#closeSettingsBtn").click();
      assert.equal(await page.locator("html").getAttribute("data-touch-size"),size);
      for (const selector of [".desk-checks label",".desk-current .desk-button.primary",".pit-del-btn",".flag-toggle","#settingsBtn"]) {
        await minimum(page.locator(selector).first(), target);
      }
      await minimum(page.locator(".batt-id"),target,false);
      await minimum(page.getByRole("button",{name:"Schedule",exact:true}),target);
      assert.equal(await page.locator("#labReleaseBadge").isVisible(),Boolean(expectedBadge));
      await minimum(page.getByLabel("Select battery"),target,false);
    }
    await page.reload();
    await page.waitForSelector(".batt-id");
    assert.equal(await page.locator("html").getAttribute("data-touch-size"),"extra-large");
    assert.equal(await page.locator(".batt-id").innerText(),"Emmett Brown");
    // Simulate the native clock message: this tablet's wall clock is 60s fast.
    await page.evaluate(()=>window.PitCommandClock({epoch:Date.now()-60000,source:"conduit",age:0}));
    assert.match(await page.locator("#time-display").innerText(),/ · CJ$/);
    assert.ok(await page.locator("#header").evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Synchronized header fits");

    await page.locator(".batt-id").click();
    await page.getByLabel("Battery names").fill("Dr. Emmett Brown");
    await page.getByRole("button",{name:"Save name",exact:true}).click();
    assert.equal(await page.locator(".batt-id").innerText(),"Dr. Emmett Brown");
    assert.equal(await page.getByLabel("Select battery").locator("option").count(),3);
    assert.equal(await page.locator(".pit-card input[inputmode=decimal]").count(),2);
    assert.equal(await page.locator(".pit-card [data-field=cycles]").count(),0);
    assert.equal(await page.locator(".battery-flag").innerText(),"Flag");
    await page.locator(".battery-flag input").check();
    assert.equal(await page.getByRole("button",{name:"Assign to Q1",exact:true}).count(),0);
    await page.locator(".battery-flag input").uncheck();
    assert.equal(await page.getByRole("button",{name:"Assign to Q1",exact:true}).isEnabled(),true);
    const startVoltage=page.getByLabel("Battery starting voltage (V)",{exact:true});
    assert.equal(await startVoltage.getAttribute("type"),"number");
    assert.equal(await startVoltage.getAttribute("inputmode"),"decimal");
    await startVoltage.pressSequentially("abc-e+12.8");
    assert.equal(await startVoltage.inputValue(),"12.8");
    assert.equal(await page.getByLabel("Battery ending voltage (V)",{exact:true}).isDisabled(),true);
    await page.getByRole("button",{name:"Assign to Q1",exact:true}).click();
    assert.equal(await page.locator(".desk-readiness").getByLabel("Match battery").count(),0);
    assert.match(await page.locator(".desk-battery-summary").innerText(),/Dr. Emmett Brown/);
    assert.equal(await page.locator(".event-desk").getByLabel(/voltage/i).count(),0);
    assert.equal(await page.locator(".event-desk").getByRole("button",{name:"Assign battery",exact:true}).count(),0);
    page.once("dialog",dialog=>dialog.dismiss());
    await page.getByRole("button",{name:"Release unused battery",exact:true}).click();
    assert.match(await page.locator(".desk-battery-summary").innerText(),/Dr. Emmett Brown/);
    await page.locator(".event-desk").getByLabel("Electrical / battery",{exact:true}).check();
    assert.equal(await page.locator(".desk-checkbox").count(),8);
    for(const [section,labels] of [["tasks",["Bumper Color Checked","Guarding Checked"]],["checkins",["Drive test","Programming changes"]],["field",["Starting position","Auton Selected"]]]){
      await page.locator(`.pit-notes-tab[data-section=${section}]`).click();
      for(const label of labels){
        const task=page.locator("[data-match-tasks]").getByLabel(label,{exact:true});
        assert.ok(await task.isVisible(),label+" in lower workspace");
        assert.equal(await page.locator(".event-desk").getByLabel(label,{exact:true}).count(),0);
        await task.check();
      }
    }
    await page.locator(".pit-notes-tab[data-section=batteries]").click();
    await page.getByLabel("Sign-off initials").fill("LAB");
    await page.getByRole("button",{name:"Sign off",exact:true}).click();
    assert.match(await page.locator(".desk-status").innerText(),/SIGNED OFF/);
    const completeButton=page.getByRole("button",{name:"Match complete → next",exact:true});
    const completeBox=await completeButton.boundingBox(), deskBox=await page.locator(".desk-current").boundingBox();
    assert.ok(completeBox&&deskBox&&completeBox.width<=Math.max(167,deskBox.width*.36),"Match completion button is compact");
    assert.ok(completeBox.x-deskBox.x<20,"Match completion remains left-aligned");
    assert.ok(completeBox.height>=48,"Match completion retains usable touch height");
    await completeButton.click();
    const prompt=page.getByRole("dialog",{name:"Record ending voltage"});
    assert.equal(await prompt.isVisible(),true);
    assert.equal(await prompt.getByLabel("Ending voltage (V)").getAttribute("inputmode"),"decimal");
    await prompt.getByRole("button",{name:"Cancel",exact:true}).click();
    assert.equal(await prompt.count(),0);
    const endVoltage=page.getByLabel("Battery ending voltage (V)",{exact:true});
    assert.equal(await endVoltage.getAttribute("type"),"number");
    assert.equal(await endVoltage.getAttribute("inputmode"),"decimal");
    await endVoltage.pressSequentially("abc+e-12.1");
    assert.equal(await endVoltage.inputValue(),"12.1");
    await page.getByRole("button",{name:"Return to charger",exact:true}).click();
    assert.match(await page.locator(".desk-battery-summary").innerText(),/Ending reading saved/);
    assert.ok(!(await page.locator(".event-desk").innerText()).includes("12.1"));
    await page.locator(".battery-history summary").click();
    assert.match(await page.locator(".battery-history").innerText(),/12.8 → 12.1 V/);
    const batteryCsv=await page.evaluate(()=>window.PitCommandBatteryCsv());
    assert.match(batteryCsv,/starting_voltage_v","ending_voltage_v","voltage_drop_v"/);
    assert.match(batteryCsv,/"Lab","match","doc","Dr. Emmett Brown"/);
    assert.match(batteryCsv,/,12.8,12.1,0.7,1,1,"charging",/);
    page.once("dialog", dialog => dialog.dismiss());
    await page.getByRole("button",{name:"Remove",exact:true}).click();
    assert.match(await page.locator(".desk-current h2").innerText(),/Q1/);
    // Exercise both offline imports through the actual menu.
    await page.getByRole("button",{name:"Schedule",exact:true}).click();
    page.once("dialog",dialog=>dialog.accept());
    await page.locator(".desk-schedule-panel input[type=file]").setInputFiles({name:"matches.csv",mimeType:"text/csv",buffer:Buffer.from("match,time,alliance,partners,opponents\nQ2,11:00 AM,blue,254,118")});
    await page.locator(".desk-row").filter({hasText:"Q2"}).waitFor();
    if(!await page.locator(".desk-schedule-panel").isVisible())await page.getByRole("button",{name:"Schedule",exact:true}).click();
    page.once("dialog",dialog=>dialog.accept());
    await page.locator(".desk-schedule-panel input[type=file]").setInputFiles({name:"matches.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({matches:[{label:"Q3",partners:"254, 1678",opponents:"118, 2056, 1323",alliance:"blue",stations:{blue:["254","6344","1678"],red:["118","2056","1323"]}}]}))});
    await page.locator(".desk-row").filter({hasText:"Q3"}).waitFor();
    if(!await page.locator(".desk-schedule-panel").isVisible())await page.getByRole("button",{name:"Schedule",exact:true}).click();
    page.once("dialog",dialog=>dialog.dismiss());
    await page.getByRole("button",{name:"Load TBA event",exact:true}).click();
    // The native document picker passes selected, bounded file bytes to
    // exactly the same importer. A wildcard picker must never accept .txt.
    assert.equal(await page.evaluate(()=>window.PitCommandImportSchedule("sample.txt","match\nQ4")),false);
    assert.equal(await page.locator(".desk-row").filter({hasText:"Q4"}).count(),0);
    page.once("dialog",dialog=>dialog.accept());
    assert.equal(await page.evaluate(()=>window.PitCommandImportSchedule("sample.CSV","\ufeffmatch,time,alliance\nQ4,12:00 PM,red")),true);
    await page.locator(".desk-row").filter({hasText:"Q4"}).waitFor();
    // Finish the first recorded match, prepare the same pack for a test
    // next match, and exercise the ending-voltage prompt through save/advance.
    page.once("dialog",dialog=>dialog.accept());
    await page.getByRole("button",{name:"Match complete → next",exact:true}).click();
    assert.match(await page.locator(".desk-current h2").innerText(),/Q2/);
    await page.getByRole("button",{name:"Ready",exact:true}).click();
    await page.getByLabel("Battery starting voltage (V)",{exact:true}).fill("12.7");
    await page.getByRole("button",{name:"Assign to Q2",exact:true}).click();
    await page.getByRole("button",{name:"Match complete → next",exact:true}).click();
    const endPrompt=page.getByRole("dialog",{name:"Record ending voltage"});
    const promptField=endPrompt.getByLabel("Ending voltage (V)",{exact:true});
    await promptField.fill("21");
    await endPrompt.getByRole("button",{name:"Save & next match",exact:true}).click();
    assert.equal(await endPrompt.isVisible(),true);
    await promptField.fill("");
    await promptField.pressSequentially("e-12.13");
    assert.equal(await promptField.inputValue(),"12.13");
    await endPrompt.getByRole("button",{name:"Save & next match",exact:true}).click();
    assert.equal(await endPrompt.count(),0);
    assert.match(await page.locator(".desk-current h2").innerText(),/Q3/);
    const resultingCsv=await page.evaluate(()=>window.PitCommandBatteryCsv());
    assert.match(resultingCsv,/,12.7,12.13,0.57,2,2,"charging",/);
    const corrected=await page.evaluate(()=>{
      const q=window.PitCommandBackup().event.matches.find(m=>m.label==="Q1");
      const now=Date.now();
      return [q.battery.assignedAt,q.battery.returnedAt,q.signedAt].map(t=>now-Date.parse(t));
    });
    for(const elapsed of corrected)assert.ok(elapsed>=59000&&elapsed<90000,"Audit timestamp uses Junction time: "+elapsed);
    const q2Offset=await page.evaluate(()=>Date.now()-Date.parse(window.PitCommandBackup().event.matches.find(m=>m.label==="Q2").battery.returnedAt));
    assert.ok(q2Offset>=59000&&q2Offset<90000,"Completion prompt records Junction time");
    await page.evaluate(()=>window.PitCommandClock({epoch:Date.now()-60000,source:"conduit",age:121000}));
    assert.match(await page.locator("#time-display").innerText(),/CJ hold$/);
    await page.evaluate(()=>window.PitCommandClock({epoch:Date.now(),source:"waiting",age:0}));
    assert.match(await page.locator("#time-display").innerText(),/Local$/);

    async function role(value){
      await page.locator("#settingsBtn").click();
      await page.locator("#pitCrewRole").selectOption(value);
      await page.locator("#closeSettingsBtn").click();
      assert.equal(await page.evaluate(()=>localStorage.getItem("pitCrewRole")),value);
    }
    async function signRole(label,initials,{auto=false,cancelFirst=false}={}){
      const drive=label==="Drive Team",name=drive?"Final sign-off · Drive Team":"Sign off "+label;
      const dialog=page.getByRole("dialog",{name,exact:true});
      if(auto)await dialog.waitFor({state:"visible"});
      else if(!await dialog.isVisible())await page.getByRole("button",{name,exact:true}).click();
      if(cancelFirst){
        await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
        assert.equal(await dialog.count(),0);
        assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"pending");
        await page.getByRole("button",{name,exact:true}).click();
      }
      await dialog.getByLabel("Sign-off initials").fill(initials);
      await dialog.getByRole("button",{name:drive?"Confirm final approval":"Confirm sign-off",exact:true}).click();
      assert.equal(await dialog.count(),0);
      assert.equal(await page.getByLabel("Sign-off initials").count(),0,"No persistent initials box in role workflow");
    }
    // Q3 is a clean match. Exercise every device role in the actual app
    // (the simultaneous four-peer convergence test runs separately).
    await role("mechanical");
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"pending");
    assert.match(await page.locator("#pitCrewRoleBadge").innerText(),/Mechanical/);
    assert.equal(await page.locator(".desk-checkbox:not(:disabled)").count(),2);
    assert.equal(await page.getByRole("button",{name:"Schedule",exact:true}).count(),0);
    await page.locator("#settingsBtn").click();
    assert.equal(await page.locator("#eventName").isEnabled(),false);
    await page.locator("#closeSettingsBtn").click();
    assert.equal(await page.locator("#settingscontainer").isVisible(),false);
    assert.equal(await page.getByLabel("Match battery",{exact:true}).count(),0);
    assert.deepEqual(await page.locator(".pit-notes-tabs [data-section]").evaluateAll(nodes=>nodes.map(n=>n.dataset.section)),["tasks"]);
    assert.equal(await page.getByRole("button",{name:"3D model",exact:true}).isVisible(),true);
    if(width===1280){
      await page.getByRole("button",{name:"3D model",exact:true}).click();
      const viewer=page.frameLocator(".crew-robot-container iframe");
      await viewer.getByText(/robot-viewer-demo.urdf ·/).waitFor({timeout:25000});
      await viewer.locator("#rbvFile").setInputFiles({name:"JiggaGrid-Test-Robot.glb",mimeType:"model/gltf-binary",buffer:await readFile("tests/fixtures/JiggaGrid-Test-Robot.glb")});
      await viewer.getByText(/JiggaGrid-Test-Robot.glb ·/).waitFor({timeout:25000});
      // Wait for the exact selected model bytes to be committed to IndexedDB.
      await page.waitForFunction(async()=>await new Promise(resolve=>{
        const req=indexedDB.open("pitbeacon-robot-viewer-v2",1);
        req.onerror=()=>resolve(false);req.onsuccess=()=>{const db=req.result;const get=db.transaction("models","readonly").objectStore("models").get("last");get.onsuccess=()=>{resolve(get.result?.files?.[0]?.name==="JiggaGrid-Test-Robot.glb");db.close();};get.onerror=()=>{db.close();resolve(false);};};
      }),{},{timeout:15000});
      await page.getByRole("button",{name:"Back",exact:true}).click();
      await page.getByRole("button",{name:"3D model",exact:true}).click();
      await page.frameLocator(".crew-robot-container iframe").getByText(/JiggaGrid-Test-Robot.glb ·/).waitFor({timeout:25000});
      await page.getByRole("button",{name:"Back",exact:true}).click();
      console.log("PASS real GLB import and reopen");
    }
    assert.equal(await page.locator(".event-desk").getByLabel("Guarding Checked",{exact:true}).isDisabled(),true);
    assert.equal(await page.locator(".event-desk").getByLabel("Bumper Color Checked",{exact:true}).isDisabled(),true);
    await page.locator("[data-match-tasks]").getByLabel("Bumper Color Checked",{exact:true}).check();
    assert.equal(await page.locator(".event-desk").getByLabel("Bumper Color Checked",{exact:true}).isChecked(),true);
    assert.equal(await page.locator(".event-desk").getByLabel("Guarding Checked",{exact:true}).isChecked(),false);
    await page.locator("[data-match-tasks]").getByLabel("Guarding Checked",{exact:true}).check();
    assert.equal(await page.locator(".event-desk").getByLabel("Guarding Checked",{exact:true}).isChecked(),true);
    await signRole("Mechanical","ME",{auto:true,cancelFirst:true});
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"signed");
    assert.match(await page.locator("html").evaluate(el=>window.getComputedStyle(el,"::after").boxShadow),/rgb\(54, 212, 106\)/);
    assert.match(await page.locator('[data-crew-role="mechanical"]').innerText(),/✓ ME/);
    assert.match(await page.locator(".desk-status").innerText(),/MECHANICAL SIGNED OFF/);
    await role("electrical");
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"pending");
    assert.deepEqual(await page.locator(".pit-notes-tabs [data-section]").evaluateAll(nodes=>nodes.map(n=>n.dataset.section)),["batteries"]);
    assert.equal(await page.locator(".desk-checkbox:not(:disabled)").count(),1);
    await page.getByRole("button",{name:"Ready",exact:true}).click();
    await page.getByLabel("Battery starting voltage (V)",{exact:true}).fill("12.8");
    await page.getByRole("button",{name:"Assign to Q3",exact:true}).click();
    await page.locator(".event-desk").getByLabel("Electrical / battery",{exact:true}).check();
    await signRole("Electrical","EL",{auto:true});
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"signed");
    assert.match(await page.locator('[data-crew-role="electrical"]').innerText(),/✓ EL/);
    await role("drive");
    assert.match(await page.locator(".crew-final-detail").innerText(),/Awaiting sign-off: Programming/);
    assert.equal(await page.getByRole("button",{name:"Final sign-off · Drive Team",exact:true}).isEnabled(),false);
    await role("controls");
    assert.deepEqual(await page.locator(".pit-notes-tabs [data-section]").evaluateAll(nodes=>nodes.map(n=>n.dataset.section)),["checkins"]);
    assert.match(await page.locator(".pit-title").innerText(),/Programming Changes/);
    await page.getByRole("button",{name:"＋ Change",exact:true}).click();
    await page.getByPlaceholder("Programming change…").fill("Test autonomous path");
    assert.equal(await page.getByPlaceholder("Programming change…").inputValue(),"Test autonomous path");
    assert.equal(await page.locator(".desk-checkbox:not(:disabled)").count(),2);
    await page.locator("[data-match-tasks]").getByLabel("Drive test",{exact:true}).check();
    assert.equal(await page.locator(".event-desk").getByLabel("Programming changes",{exact:true}).isChecked(),false);
    await page.locator("[data-match-tasks]").getByLabel("Programming changes",{exact:true}).check();
    assert.equal(await page.locator(".event-desk").getByLabel("Programming changes",{exact:true}).isChecked(),true);
    await signRole("Programming","CO",{auto:true});
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"signed");
    assert.match(await page.locator('[data-crew-role="controls"]').innerText(),/✓ CO/);
    await role("drive");
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"pending");
    assert.deepEqual(await page.locator(".pit-notes-tabs [data-section]").evaluateAll(nodes=>nodes.map(n=>n.dataset.section)),["field"]);
    assert.equal(await page.getByLabel("Match battery",{exact:true}).count(),0);
    assert.ok(await page.locator(".desk-battery-summary").isVisible());
    const field=page.getByRole("button",{name:"Open game field full screen"});
    await field.click();
    await page.locator(".crew-fullscreen-field img").waitFor();
    await page.waitForFunction(()=>document.querySelector(".crew-fullscreen-image")?.naturalWidth>0);
    const box=await page.locator(".crew-fullscreen-field").boundingBox();
    assert.ok(box&&box.width>=width-2&&box.height>=height-2,"Field overlay covers viewport");
    const sketch=page.locator(".field-plan-overlay.field-plan-editable");
    await sketch.waitFor({state:"visible"});
    assert.equal(await page.locator("[data-station=blue2] text").allTextContents().then(a=>a.join(" ")), "B2 6344");
    assert.equal(await page.locator("[data-station=red3] text").allTextContents().then(a=>a.join(" ")), "R3 1323");
    await page.getByRole("button",{name:"Assign driver stations"}).click();
    const stations=page.getByRole("dialog",{name:"Assign driver stations"});
    await stations.getByLabel("Blue 1",{exact:true}).selectOption("6344");
    await stations.getByRole("button",{name:"Save stations"}).click();
    await stations.getByText("Each team can occupy only one driver station.").waitFor();
    await stations.getByLabel("Blue 2",{exact:true}).selectOption("254");
    await stations.getByRole("button",{name:"Save stations"}).click();
    await page.waitForFunction(()=>document.querySelector("[data-station=blue1]")?.textContent.includes("6344"));
    const fieldBounds=await sketch.boundingBox();
    assert.ok(fieldBounds&&fieldBounds.width>100&&fieldBounds.height>50,"Field annotation surface visible");
    const at=(x,y)=>({x:fieldBounds.x+fieldBounds.width*x,y:fieldBounds.y+fieldBounds.height*y});
    const start=at(.18,.64);
    await page.touchscreen.tap(start.x,start.y);
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[0].start);
    await page.getByRole("button",{name:"Rotate robot right 15 degrees"}).click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[0].heading===15);
    await page.getByRole("button",{name:"Rotate robot left 15 degrees"}).click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[0].heading===undefined);
    await page.getByRole("button",{name:"Rotate robot right 15 degrees"}).click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[0].heading===15);

    await page.getByRole("button",{name:"Draw path",exact:true}).click();
    await page.mouse.move(start.x,start.y);await page.mouse.down();
    for(const [x,y] of [[.3,.5],[.45,.4],[.64,.25]]){const p=at(x,y);await page.mouse.move(p.x,p.y,{steps:5});}
    await page.mouse.up();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[0].path.length>=2);
    await page.getByRole("button",{name:"Partner 1 · 254",exact:true}).click();
    await page.getByRole("button",{name:"Set start",exact:true}).click();
    const partner=at(.26,.8);await page.touchscreen.tap(partner.x,partner.y);
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[1].start);
    const savedPlan=await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan);
    assert.equal(savedPlan.robots[0].team,"6344");
    assert.equal(savedPlan.robots[1].team,"254");
    assert.equal(savedPlan.robots[2].team,"1678");
    assert.ok(Math.abs(savedPlan.robots[0].start[0]-180)<12);
    assert.equal(savedPlan.alliance,"blue");
    const footprint=page.locator('.field-robot-footprint[data-robot-slot="0"]');
    const fw=Number(await footprint.getAttribute("width")),fh=Number(await footprint.getAttribute("height"));
    assert.ok(Math.abs(fw/fieldBounds.width-(3697/4196*2/54.269))<.002,"24-inch footprint width is field-scaled");
    assert.ok(Math.abs(fh/fieldBounds.height-(1796/2035*2/26.474))<.002,"24-inch footprint height is field-scaled");
    assert.equal(savedPlan.robots[0].heading,15);
    assert.match(await footprint.locator("xpath=..").getAttribute("transform"),/^rotate\(15 /);
    if(width===1280){
      await page.screenshot({path:"/tmp/JiggaGrid-Beta11-field-preview.png"});
      await page.setViewportSize({width:800,height:1280});
      await page.waitForFunction(()=>document.querySelector(".field-plan-overlay")?.getBoundingClientRect().width>100);
      assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan),savedPlan);
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>document.querySelector(".field-plan-overlay")?.getBoundingClientRect().width>100);
    }
    await page.getByRole("button",{name:"Undo",exact:true}).click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[1].start===null);
    await page.getByRole("button",{name:"Redo",exact:true}).click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[1].start);
    assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan),savedPlan);
    await page.getByRole("button",{name:"Undo",exact:true}).click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[1].start===null);
    await page.getByRole("button",{name:"Partner 1 · 254",exact:true}).click();
    await page.touchscreen.tap(partner.x,partner.y);
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.robots[1].start);
    assert.equal(await page.getByRole("button",{name:"Redo",exact:true}).isDisabled(),true,"A new edit discards the old redo branch");

    await page.getByRole("button",{name:"Opponents",exact:true}).click();
    await page.getByRole("button",{name:"Opponent 1 · 118",exact:true}).click();
    const oppBounds=await sketch.boundingBox();
    const pos={x:oppBounds.x+oppBounds.width*.82,y:oppBounds.y+oppBounds.height*.55};
    await page.touchscreen.tap(pos.x,pos.y);
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].start);
    await page.getByRole("button",{name:"Rotate robot right 15 degrees"}).click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].heading===15);
    await page.getByRole("button",{name:"Draw path",exact:true}).click();
    await page.mouse.move(pos.x,pos.y);await page.mouse.down();await page.mouse.move(pos.x-oppBounds.width*.2,pos.y-oppBounds.height*.1,{steps:6});await page.mouse.up();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].path.length>1);
    await page.getByRole("button",{name:"Alliance",exact:true}).click();
    assert.equal(await page.locator('[data-robot-side="opposing"]').count(),1);
    const fullPlan=await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan);
    const undo=page.getByRole("button",{name:"Undo",exact:true}),redo=page.getByRole("button",{name:"Redo",exact:true});
    await undo.click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].path.length===0);
    await undo.click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].heading===undefined);
    await redo.click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].heading===15);
    await redo.click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].path.length>1);
    assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan),fullPlan);
    await page.getByRole("button",{name:"Opponents",exact:true}).click();
    await page.getByRole("button",{name:"Clear robot",exact:true}).click();
    await page.waitForFunction(()=>!window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents);
    await undo.click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].start);
    await page.getByRole("button",{name:"Alliance",exact:true}).click();
    page.once("dialog",dialog=>dialog.dismiss());
    await page.getByRole("button",{name:"Clear plan",exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan),fullPlan);
    page.once("dialog",dialog=>dialog.accept());
    await page.getByRole("button",{name:"Clear plan",exact:true}).click();
    await page.waitForFunction(()=>!window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan);
    // History persists if Drive goes back to the main workspace.
    await page.getByRole("button",{name:"Back",exact:true}).click();
    await page.getByRole("button",{name:"Open game field full screen"}).click();
    await page.locator(".field-plan-overlay.field-plan-editable").waitFor();
    await undo.click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].start);
    assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan),fullPlan);
    await redo.click();
    await page.waitForFunction(()=>!window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan);
    await undo.click();
    await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].start);
    if(width===1280){
      await page.screenshot({path:"/tmp/JiggaGrid-Beta16-field-preview.png"});
      await page.reload();await page.locator(".crew-fullscreen-field").waitFor();
      await page.locator(".field-robot-footprint").first().waitFor();
      assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan.robots[0]),savedPlan.robots[0]);
      await page.waitForFunction(()=>document.querySelector(".crew-fullscreen-image")?.naturalWidth>0);
      await redo.click();
      await page.waitForFunction(()=>!window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan);
      await undo.click();
      await page.waitForFunction(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan?.opponents?.[0].start);
      assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan),fullPlan);
    }
    assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan),fullPlan);
    await page.getByRole("button",{name:"Back",exact:true}).click();
    assert.equal(await page.locator(".crew-fullscreen").count(),0);
    await page.locator("[data-match-tasks]").getByLabel("Starting position",{exact:true}).check();
    assert.equal(await page.locator(".event-desk").getByLabel("Auton Selected",{exact:true}).isChecked(),false);
    await page.locator("[data-match-tasks]").getByLabel("Auton Selected",{exact:true}).check();
    assert.equal(await page.locator(".event-desk").getByLabel("Auton Selected",{exact:true}).isChecked(),true);
    const finalButton=page.getByRole("button",{name:"Final sign-off · Drive Team",exact:true});
    assert.equal(await finalButton.isEnabled(),false);
    assert.match(await page.locator(".crew-final-detail").innerText(),/Central Junction/);
    await page.evaluate(()=>window.PitCommandClock({epoch:Date.now(),source:"junction",age:0}));
    assert.equal(await finalButton.isEnabled(),true);
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"crew-ready");
    assert.match(await page.locator("html").evaluate(el=>window.getComputedStyle(el,"::after").boxShadow),/rgb\(66, 165, 255\)/);
    assert.match(await page.locator(".crew-final-detail").innerText(),/All prerequisites met/);
    await signRole("Drive Team","DR",{auto:true});
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"signed");
    assert.match(await page.locator(".desk-status").innerText(),/ROBOT READY/);
    await role("mechanical");
    await page.locator("[data-match-tasks]").getByLabel("Guarding Checked",{exact:true}).uncheck();
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"pending");
    assert.match(await page.locator(".desk-status").innerText(),/MECHANICAL SIGN-OFF PENDING/);
    await page.locator("[data-match-tasks]").getByLabel("Guarding Checked",{exact:true}).check();
    await signRole("Mechanical","M2",{auto:true});
    assert.match(await page.locator('[data-crew-role="drive"]').innerText(),/Re-sign required/);
    await role("drive");
    assert.match(await page.locator(".crew-final-detail").innerText(),/Re-sign required/);
    await signRole("Drive Team","D2");
    assert.match(await page.locator(".desk-status").innerText(),/ROBOT READY/);
    await page.reload();await page.waitForSelector(".desk-checkbox");
    assert.equal(await page.locator("#pitCrewRoleBadge").innerText(),"Drive Team");
    assert.match(await page.locator(".desk-status").innerText(),/ROBOT READY/);
    await role("all");
    assert.equal(await page.locator("#pitCrewRoleBadge").innerText(),"Admin");
    assert.deepEqual(await page.locator(".pit-notes-tabs [data-section]").evaluateAll(nodes=>nodes.map(n=>n.dataset.section)),["tasks","batteries","checkins","field"]);
    await page.locator(".pit-notes-tab[data-section=field]").click();
    if(width===1280){
      await page.locator('.pit-body input[type=file]').setInputFiles({name:"Practice field.webp",mimeType:"image/webp",buffer:await readFile("dist/fields/2026-rebuilt.webp")});
      await page.getByText("Field image saved locally.").waitFor();
      assert.match(await page.locator(".crew-field-title").innerText(),/Practice field/);
      await page.getByRole("button",{name:"Use bundled field",exact:true}).click();
      await page.getByText("Bundled field restored.").waitFor();
    }
    assert.equal(await page.locator(".desk-checkbox:not(:disabled)").count(),7);
    assert.equal(await page.locator(".crew-sign-actions button").count(),4);
    assert.equal(await page.getByRole("button",{name:"Schedule",exact:true}).isVisible(),true);
    await signRole("Drive Team","ADMIN");
    assert.match(await page.locator('[data-crew-role="drive"]').innerText(),/✓ ADMIN/);
    await role("drive");
    await page.evaluate(()=>window.PitCommandClock({epoch:Date.now(),source:"junction",age:0}));
    await page.getByRole("button",{name:"Match complete → next",exact:true}).click();
    assert.match(await page.getByRole("dialog",{name:"Complete match"}).innerText(),/pack stays reserved/);
    await page.getByRole("dialog",{name:"Complete match"}).getByRole("button",{name:"Cancel",exact:true}).click();
    assert.match(await page.locator(".desk-current h2").innerText(),/Q3/);
    if(width===1280){
      // Reproduce Mike's physical scenario: Electrical saves a voltage while
      // Drive is viewing the field, using the real live peer merge entrypoint.
      await page.getByRole("button",{name:"Open game field full screen"}).click();
      const result=await page.evaluate(()=>{
        const panel=document.querySelector(".crew-fullscreen-field"),image=panel.querySelector("img");
        const header=document.getElementById("header"),desk=document.querySelector(".event-desk");
        const fieldPreview=document.querySelector(".crew-field-preview");
        const local=window.PitCommandPeerCapture().value,remote=window.structuredClone(local);
        remote.deviceId="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
        const entry=Object.values(remote.records).find(r=>r.parts&&r.value?.label==="Q3");
        entry.value.battery.endVoltage="12.2";entry.value.battery.returnedAt=new Date().toISOString();
        entry.clock[remote.deviceId]=1;entry.parts.electrical[remote.deviceId]=1;
        const plan=window.PitCommandPeerPlan(local,remote,{},local.deviceId);
        if(!plan.ok||plan.value.conflicts.length)throw Error(JSON.stringify(plan));
        const applied=window.PitCommandPeerApplyLive(local,plan.value.state,true);
        return {applied,kept:panel===document.querySelector(".crew-fullscreen-field")&&image===panel.querySelector("img")&&header===document.getElementById("header")&&desk===document.querySelector(".event-desk")&&fieldPreview===document.querySelector(".crew-field-preview"),status:document.documentElement.dataset.roleSignoff,pointer:document.body.style.pointerEvents};
      });
      assert.equal(result.applied.ok,true,JSON.stringify(result));
      assert.equal(result.applied.value.dataChanged,true);
      assert.equal(result.applied.value.reloadRequired,false);
      assert.equal(result.kept,true,"Sync must not replace the field, header or card mount");
      assert.equal(result.status,"signed");
      assert.equal(result.pointer,"");
      await page.getByRole("button",{name:"Back",exact:true}).click();
      assert.match(await page.locator(".desk-battery-summary").innerText(),/Ending reading saved/);
      console.log("PASS live Electrical-to-Drive voltage refresh without reload");
    }else{
      await role("electrical");
      await page.getByLabel("Battery ending voltage (V)",{exact:true}).fill("12.2");
      await page.getByRole("button",{name:"Return to charger",exact:true}).click();
      await role("drive");
    }
    await page.evaluate(()=>sessionStorage.setItem("testNativeJunction","1"));
    await page.reload();await page.waitForSelector(".desk-checkbox");
    assert.match(await page.locator("#time-display").innerText(),/ · CJ$/);
    assert.match(await page.locator(".desk-battery-summary").innerText(),/Ending reading saved/);
    await page.getByRole("button",{name:"Match complete → next",exact:true}).click();
    const completion=page.getByRole("dialog",{name:"Complete match"});
    assert.equal(await completion.isVisible(),true);
    await completion.getByRole("button",{name:"Cancel",exact:true}).click();
    assert.match(await page.locator(".desk-current h2").innerText(),/Q3/);
    await page.getByRole("button",{name:"Match complete → next",exact:true}).click();
    await completion.getByRole("button",{name:"Complete & next match",exact:true}).click();
    assert.match(await page.locator(".desk-current h2").innerText(),/Q4/);
    await page.getByRole("button",{name:"Open game field full screen"}).click();
    await page.locator(".field-plan-overlay.field-plan-editable").waitFor();
    assert.equal(await page.locator(".field-robot-footprint,.field-plan-overlay circle,.field-plan-overlay polyline").count(),0,"The next match starts with an empty plan");
    assert.equal(await undo.isDisabled(),true);assert.equal(await redo.isDisabled(),true);
    const savedOption=page.getByLabel("Match plan history").locator("option").filter({hasText:"Saved · Q3"});
    const previousId=await savedOption.getAttribute("value");
    await page.getByLabel("Match plan history").selectOption(previousId);
    await page.locator(".field-plan-overlay polyline").first().waitFor();
    assert.equal(await page.locator('[data-robot-side="opposing"]').count(),1,"Opponent sketch survives history");
    assert.equal(await page.getByRole("button",{name:"Draw path",exact:true}).isDisabled(),true);
    assert.equal(await undo.isDisabled(),true);assert.equal(await redo.isDisabled(),true);
    assert.deepEqual(await page.evaluate(()=>window.PitCommandBackup().event.matches.find(m=>m.label==="Q3").fieldPlan.robots[0]),savedPlan.robots[0]);
    await page.getByLabel("Match plan history").selectOption("");
    await page.locator(".field-plan-overlay.field-plan-editable").waitFor();
    assert.equal(await page.locator(".field-plan-overlay polyline").count(),0);
    await page.getByRole("button",{name:"Back",exact:true}).click();
    console.log("PASS per-match alliance markers and route persistence/history");

    assert.equal(await page.locator("[data-match-tasks]").getByLabel("Starting position",{exact:true}).isChecked(),false);
    assert.equal(await page.locator("[data-match-tasks]").getByLabel("Auton Selected",{exact:true}).isChecked(),false);
    assert.equal(await page.locator("html").getAttribute("data-role-signoff"),"pending");
    assert.deepEqual(startupErrors, [], "No uncaught app errors");
    console.log(`PASS ${width}×${height}, DPR ${scale}, all presets, sign-off and cancellation`);
    await context.close();
  }
} finally { await browser.close(); }
