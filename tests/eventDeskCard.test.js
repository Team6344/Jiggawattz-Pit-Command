import { describe, it, expect, vi } from "vitest";
import { normalizeDesk, isReady, installBackupApi, matchesFromTba, createEventDeskCard, getEventName, setEventName, setCurrentMatchTask } from "../src/cards/builtin/eventDeskCard.js";
describe("offline event desk",()=>{
 it("starts each match unready and requires every check plus sign-off",()=>{
   const m=normalizeDesk({matches:[{label:"Q1"}]}).matches[0];
   expect(isReady(m)).toBe(false);
   m.checks=m.checks.map(()=>true); expect(isReady(m)).toBe(false);
   m.signedBy="A";expect(isReady(m)).toBe(true);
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
   [...el.querySelectorAll('input[type="checkbox"]')].forEach(box=>{box.checked=true;box.dispatchEvent(new Event("change",{bubbles:true}));});
   installBackupApi();const matchId=window.PitCommandBackup().event.matches[0].id;
   for(let i=5;i<11;i++)expect(setCurrentMatchTask(matchId,i,true)).toBe(true);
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
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({matches:[{id:"demo",label:"Q3"},{id:"next",label:"Q12"}]}));
  createEventDeskCard().render(el);
  const checks=()=>[...el.querySelectorAll(".desk-checks input.desk-checkbox")];
  const change=(input,on)=>{input.checked=on;input.dispatchEvent(new Event("change",{bubbles:true}));};
  expect(checks()).toHaveLength(5);
  expect(el.querySelector(".desk-check-count").textContent).toBe("0 / 7 complete");
  expect(el.querySelector("progress").value).toBe(0);
  expect(checks().filter(box=>!box.disabled)).toHaveLength(1);
  checks().filter(box=>!box.disabled).forEach(box=>change(box,true));
  expect(el.querySelector("progress").value).toBe(1);
  for(let i=5;i<11;i++)expect(setCurrentMatchTask("demo",i,true)).toBe(true);
  expect(el.querySelector("progress").value).toBe(7);
  expect(el.querySelector(".desk-check-count").textContent).toBe("7 / 7 complete");
  expect(el.querySelector(".desk-status").textContent).toBe("ROBOT NOT READY");
  el.querySelector(".desk-sign input").value="MR";
  el.querySelector(".desk-sign button").click();
  expect(el.querySelector(".desk-status").textContent).toBe("SIGNED OFF · ROBOT READY");
  expect(setCurrentMatchTask("demo",8,false)).toBe(true);
  expect(el.querySelector(".desk-status").textContent).toBe("ROBOT NOT READY");
  expect(el.querySelector(".desk-check-count").textContent).toBe("6 / 7 complete");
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
