import {updateInternetStatus} from "../src/core/internetStatus.js";
import { describe, it, expect, vi } from "vitest";
import { config } from "../config.js";
import { normalizeDesk, isReady, installBackupApi, matchesFromTba, createEventDeskCard, getEventName, setEventName, setCurrentMatchTask } from "../src/cards/builtin/eventDeskCard.js";
describe("offline event desk",()=>{
 it("starts each match unready and requires every check plus sign-off",()=>{
   const m=normalizeDesk({matches:[{label:"Q1"}]}).matches[0];
   expect(isReady(m)).toBe(false);
   m.checks=m.checks.map(()=>true); expect(isReady(m)).toBe(false);
   m.signedBy="A";expect(isReady(m)).toBe(false);
   m.battery={id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};expect(isReady(m)).toBe(true);
   m.checks[0]=false;expect(isReady(m)).toBe(false);
 });
 it("limits and normalizes schedule fields",()=>{
   expect(normalizeDesk({name:" Event ",matches:[{label:"Q2",alliance:"invalid"},{label:""}]})).toEqual({name:"Event",matches:[{id:"0",label:"Q2",time:"",alliance:"",partners:"",opponents:"",checks:Array(11).fill(false),signedBy:"",finished:false,signedAt:""}]});
 });
 it("converts TBA schedules only for our team",()=>{
   const list=matchesFromTba([{key:"2027x_qm1",comp_level:"qm",match_number:1,alliances:{red:{team_keys:["frc6344","frc7250","frc254"]},blue:{team_keys:["frc1","frc2","frc3"]}}}]);
   expect(list[0]).toMatchObject({label:"Q1",alliance:"red",partners:"7250, 254"});
 });
 it("supports a complete offline match flow in the rendered card",()=>{
   localStorage.clear();
   const el=document.createElement("div");document.body.append(el);
   createEventDeskCard().render(el);
   const click=(label)=>[...el.querySelectorAll("button")].find(b=>b.textContent===label).click();
   const change=(input,value)=>{input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));};
   expect(el.querySelector(".desk-schedule-panel").hidden).toBe(true);
   click("Schedule ▾");expect(el.querySelector(".desk-schedule-panel").hidden).toBe(false);
   click("+ Add match");change(el.querySelector('[aria-label="Match number"]'),"Q9");click("Save");
   expect(el.textContent).toContain("ROBOT NOT READY");
   [...el.querySelectorAll('input[type="checkbox"]:not(:disabled)')].forEach(box=>{box.checked=true;box.dispatchEvent(new Event("change",{bubbles:true}));});
   installBackupApi();const matchId=window.PitCommandBackup().event.matches[0].id;
   for(let i=5;i<11;i++)expect(setCurrentMatchTask(matchId,i,true)).toBe(true);
   change(el.querySelector('[aria-label="Sign-off initials"]'),"MR");click("Sign off");
   expect(el.textContent).toContain("Assign a Ready battery");
   expect(window.PitCommandBackup().event.matches[0].signedBy).toBe("");
   const backup=window.PitCommandBackup();backup.event.matches[0].battery={id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};window.PitCommandRestore(backup);
   // Remount against the newly recorded assignment.
   el.replaceChildren();createEventDeskCard().render(el);
   change(el.querySelector('[aria-label="Sign-off initials"]'),"MR");click("Sign off");
   expect(el.textContent).toContain("SIGNED OFF · ROBOT READY");
   installBackupApi();expect(window.PitCommandBackup().event.matches[0].signedBy).toBe("MR");
   el.remove();
 });
 it("round trips an offline backup",()=>{
   installBackupApi();const data=window.PitCommandBackup();data.event={name:"Yale",matches:[{label:"Q3"}]};
   expect(window.PitCommandRestore(data)).toBe(true);expect(window.PitCommandBackup().event.name).toBe("Yale");
   expect(window.PitCommandRestore({format:"wrong"})).toBe(false);
 });
});

it("renders dedicated readiness checkboxes and updates progress and sign-off",()=>{
  localStorage.clear();
  const el=document.createElement("div");document.body.append(el);
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({matches:[{id:"demo",label:"Q3",battery:{id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""}},{id:"next",label:"Q12"}]}));
  createEventDeskCard().render(el);
  const checks=()=>[...el.querySelectorAll(".desk-checks input.desk-checkbox")];
  const change=(input,on)=>{input.checked=on;input.dispatchEvent(new Event("change",{bubbles:true}));};
  expect(checks()).toHaveLength(8);
  expect(el.querySelector(".desk-check-count").textContent).toBe("1 / 8 complete");
  expect(el.querySelector("progress").value).toBe(1);
  expect(checks().filter(box=>!box.disabled)).toHaveLength(7);
  checks().filter(box=>!box.disabled).forEach(box=>change(box,true));
  expect(el.querySelector("progress").value).toBe(8);
  for(let i=5;i<11;i++)expect(setCurrentMatchTask("demo",i,true)).toBe(true);
  expect(el.querySelector("progress").value).toBe(8);
  expect(el.querySelector(".desk-check-count").textContent).toBe("8 / 8 complete");
  expect(el.querySelector(".desk-status").textContent).toBe("ROBOT NOT READY");
  el.querySelector(".desk-sign input").value="MR";
  el.querySelector(".desk-sign button").click();
  expect(el.querySelector(".desk-status").textContent).toBe("SIGNED OFF · ROBOT READY");
  expect(setCurrentMatchTask("demo",8,false)).toBe(true);
  expect(el.querySelector(".desk-status").textContent).toBe("ROBOT NOT READY");
  expect(el.querySelector(".desk-check-count").textContent).toBe("7 / 8 complete");
  expect(el.querySelector(".desk-sign input").value).toBe("");
  el.remove();
});


it("saves event name independently of schedule, refreshes display, preserves prior records",()=>{
  localStorage.clear();
  const original=normalizeDesk({name:"Initial Event",matches:[{id:"q1",label:"Q1",signedBy:"MR",checks:[true,true,true,true,true],battery:{id:"doc",label:"Doc",startVoltage:"12.8",endVoltage:"12.1"}}]});
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify(original));
  const el=document.createElement("div");document.body.append(el);
  createEventDeskCard().render(el);
  expect(el.querySelector('[aria-label="Event"]')).toBeNull();
  expect(getEventName()).toBe("Initial Event");
  expect(setEventName(" New Event ")).toBe(true);
  expect(el.querySelector(".desk-event-name").textContent).toBe("New Event");
  installBackupApi();
  expect(window.PitCommandBackup().event.matches).toEqual(original.matches);
  el.remove();
});


it("imports native-selected CSV/JSON through the same parser, rejects other types, preserves existing queue",()=>{
  localStorage.clear();
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"Event",matches:[{id:"q1",label:"Q1",signedBy:"MR",checks:[true,true,true,true,true]}]}));
  const el=document.createElement("div");document.body.append(el);
  createEventDeskCard().render(el);installBackupApi();
  const original=window.PitCommandBackup().event;
  expect(window.PitCommandImportSchedule("not-a-schedule.txt","match,time\nQ2,10:00 AM")).toBe(false);
  expect(window.PitCommandBackup().event).toEqual(original);
  expect(el.textContent).toContain("Choose a .csv or .json");
  const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
  try{
    expect(window.PitCommandImportSchedule("test.CSV","\ufeffmatch,time,alliance,partners,opponents\nQ2,10:00 AM,blue,254,118")).toBe(true);
    expect(window.PitCommandImportSchedule("test.json",'{"matches":[{"label":"Q3"}]}')).toBe(true);
    const saved=window.PitCommandBackup().event;
    expect(saved.matches.map(m=>m.label)).toEqual(["Q1","Q2","Q3"]);
    expect(saved.matches[0]).toEqual(original.matches[0]);
    confirm.mockReturnValue(false);
    expect(window.PitCommandImportSchedule("another.csv","match\nQ4")).toBe(false);
    expect(window.PitCommandBackup().event).toEqual(saved);
  }finally{confirm.mockRestore();el.remove();}
});

describe("release schedule preflight",()=>{
 const KEY="team6344-event-desk-v1";
 const mount=matches=>{
   localStorage.clear();
   localStorage.setItem(KEY,JSON.stringify({name:"Original event",matches}));
   const el=document.createElement("div");document.body.append(el);
   createEventDeskCard().render(el);installBackupApi();
   const click=name=>[...el.querySelectorAll("button")].find(b=>b.textContent===name).click();
   const label=value=>{const input=el.querySelector('[aria-label="Match number"]');input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));};
   const add=value=>{click("+ Add match");label(value);click("Save");};
   return {el,click,label,add,read:()=>window.PitCommandBackup().event,raw:()=>localStorage.getItem(KEY)};
 };
 const many=count=>Array.from({length:count},(_,i)=>({id:"q"+(i+1),label:"Q"+(i+1)}));
 it("rejects manual duplicate labels (including case/spacing/truncated labels) without mutating the queue and allows renaming the same match",()=>{
   const longLabel="123456789012345678901234567890";
   const {el,click,label,add,read,raw}=mount([...many(2),{id:"long",label:longLabel}]);
   try {
     const original=raw();
     add(" q1 ");expect(raw()).toBe(original);expect(el.textContent).toContain("Duplicate match");
     add(longLabel+"suffix");expect(raw()).toBe(original);expect(el.textContent).toContain("Duplicate match");
     click("Edit");label("q2");click("Save");expect(raw()).toBe(original);
     click("Edit");label(" q1 ");click("Save");expect(read().matches[0].id).toBe("q1");expect(read().matches[0].label).toBe("q1");
   }finally{el.remove();}
 });
 it("enforces the queue limit for add but still permits editing at capacity",()=>{
   const {el,add,click,label,read,raw}=mount(many(250));
   try {
     const original=raw();add("Q251");expect(raw()).toBe(original);expect(el.textContent).toContain("limit is 250");
     click("Edit");label("Practice");click("Save");expect(read().matches).toHaveLength(250);expect(read().matches[0].label).toBe("Practice");
   }finally{el.remove();}
 });
 it("rejects duplicate labels and invalid rows in CSV/JSON before any write or confirmation, including reimport",()=>{
   const {el,raw,read}=mount(many(1));
   const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
   try{
     const original=raw();
     for(const [filename,data] of [
       ["duplicate.csv","match,time\nQ2,10:00 AM\n q1 ,11:00 AM"],
       ["duplicate.json",JSON.stringify({matches:[{label:"Q2"},{label:" q2 "}]})],
       ["blank.csv","match,time\nQ2,10:00 AM\n,11:00 AM"],
       ["blank.json",JSON.stringify({matches:[{label:"Q2"},{label:""}]})],
       ["malformed.json","{}"]]) {
       expect(window.PitCommandImportSchedule(filename,data)).toBe(false);expect(raw()).toBe(original);
     }
     expect(confirm).not.toHaveBeenCalled();
     const csv="match,time\nQ2,10:00 AM";
     expect(window.PitCommandImportSchedule("practice.csv",csv)).toBe(true);
     const saved=raw();expect(window.PitCommandImportSchedule("practice.csv",csv)).toBe(false);expect(raw()).toBe(saved);
     expect(read().matches.map(m=>m.label)).toEqual(["Q1","Q2"]);
   }finally{confirm.mockRestore();el.remove();}
 });
 it("does not silently truncate oversized source files or an import exceeding remaining capacity",()=>{
   const {el,raw,read}=mount(many(249));
   const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
   try{
     const original=raw(),rows=Array.from({length:251},(_,i)=>"M"+(i+1));
     expect(window.PitCommandImportSchedule("big.csv","match\n"+rows.join("\n"))).toBe(false);expect(raw()).toBe(original);
     expect(window.PitCommandImportSchedule("big.json",JSON.stringify({matches:rows.map(label=>({label}))}))).toBe(false);expect(raw()).toBe(original);
     expect(window.PitCommandImportSchedule("overflow.csv","match\nQ250\nQ251")).toBe(false);expect(raw()).toBe(original);
     expect(confirm).not.toHaveBeenCalled();
     expect(window.PitCommandImportSchedule("fits.json",JSON.stringify({matches:[{label:"Q250"}]}))).toBe(true);
     expect(read().matches).toHaveLength(250);expect(read().matches.at(-1).label).toBe("Q250");
   }finally{confirm.mockRestore();el.remove();}
 });
 it("keeps persisted and displayed schedule unchanged when the storage write fails",()=>{
   const {el,click,label,read,raw}=mount(many(2));
   const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
   const original=raw();
   const storage=vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw Error("out of space");});
   try{
     click("Edit");label("Practice");click("Save");
     expect(raw()).toBe(original);expect(read().matches[0].label).toBe("Q1");expect(el.textContent).not.toContain("Practice");
     expect(window.PitCommandImportSchedule("fits.csv","match\nQ3")).toBe(false);expect(raw()).toBe(original);
     expect(el.textContent).not.toContain("Imported");
   }finally{storage.mockRestore();confirm.mockRestore();el.remove();}
 });
 const tbaMatch=(num,event="2027test")=>({key:event+"_qm"+num,comp_level:"qm",match_number:num,alliances:{red:{team_keys:["frc6344","frc7250","frc254"]},blue:{team_keys:["frc1","frc2","frc3"]}}});
 async function loadTba(click){
   click("Load TBA event");
   await vi.waitFor(()=>expect(document.querySelector(".event-desk")?.textContent).not.toContain("Downloading event schedule"));
 }
 it("reports offline, unverified network, authentication and network failure without changing records",async()=>{
   const {el,raw}=mount([]);
   const key=config.tbaapikey;config.tbaapikey="synthetic-key";
   localStorage.setItem(KEY,JSON.stringify({name:"2026mibel",matches:[]}));
   const fetchMock=vi.spyOn(globalThis,"fetch");
   const notify=vi.fn(),original=raw();
   try{
    updateInternetStatus("offline");
    await window.PitCommandImportTba(notify);
    expect(fetchMock).not.toHaveBeenCalled();expect(raw()).toBe(original);
    expect(el.querySelector(".desk-message[role=status]").textContent).toContain("No internet connection");
    expect(notify).toHaveBeenLastCalledWith(expect.stringContaining("No internet connection"),true);
    updateInternetStatus("unvalidated");fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));await window.PitCommandImportTba(notify);
    expect(notify).toHaveBeenLastCalledWith(expect.stringContaining("not verified internet access"),true);
    expect(fetchMock).toHaveBeenCalled();
    updateInternetStatus("online");fetchMock.mockResolvedValue({ok:false,status:403});
    await window.PitCommandImportTba(notify);expect(notify).toHaveBeenLastCalledWith(expect.stringContaining("HTTP 403"),true);
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));await window.PitCommandImportTba(notify);
    expect(notify).toHaveBeenLastCalledWith(expect.stringContaining("DNS"),true);expect(raw()).toBe(original);
   }finally{updateInternetStatus("unknown");fetchMock.mockRestore();config.tbaapikey=key;el.remove();}
 });
 it("preflights TBA collisions and capacity; repeated exact API match IDs are idempotent",async()=>{
   const {el,click,read,raw}=mount([{id:"2027test_qm1",label:"Q1"},...many(248).slice(1)]);
   const prompt=vi.spyOn(window,"prompt").mockReturnValue("2027test");
   const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
   const key=config.tbaapikey;config.tbaapikey="test-key";
   let matches=[tbaMatch(1,"2027other"),tbaMatch(250)];
   const fetchMock=vi.spyOn(globalThis,"fetch").mockImplementation(async url=>({ok:true,json:async()=>String(url).endsWith("/matches/simple")?matches:{name:"New event",key:"2027test"}}));
   try{
     const original=raw();
     await loadTba(click);expect(raw()).toBe(original);expect(el.textContent).toContain("different event");
     matches=[tbaMatch(249),tbaMatch(250),tbaMatch(251)];
     await loadTba(click);expect(raw()).toBe(original);expect(el.textContent).toContain("limit is 250");
     expect(confirm).not.toHaveBeenCalled();
     matches=[tbaMatch(1),tbaMatch(249),tbaMatch(250)];
     await loadTba(click);expect(read().matches).toHaveLength(250);expect(read().name).toBe("Original event");expect(prompt).not.toHaveBeenCalled();
     const saved=raw();
     await loadTba(click);expect(raw()).toBe(saved);expect(el.textContent).toContain("No new matches");
     expect(confirm).toHaveBeenCalledTimes(1);
   }finally{fetchMock.mockRestore();config.tbaapikey=key;confirm.mockRestore();prompt.mockRestore();el.remove();}
 });
});
