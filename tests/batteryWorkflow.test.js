import { expect, it, beforeEach, vi } from "vitest";
import { createEventDeskCard, installBackupApi, normalizeDesk, setCurrentMatchTask } from "../src/cards/builtin/eventDeskCard.js";
import { createPitNotesCard } from "../src/cards/builtin/pitNotesCard.js";
import { registerBatteries, markRosterCharged, loadNotes, availableBatteries, updateItem, saveBatteryReadings, assignBatteryToMatch, releaseUnusedBattery, returnMatchBattery } from "../src/data/pitNotes.js";
import { measuredVoltage, outstandingBatteryAssignments, prioritizeRotation } from "../src/data/batteryWorkflow.js";
import { emptyPeer, capturePeer, materializePeer, planPeer } from "../src/core/pitSync.js";

beforeEach(() => localStorage.clear());

it("runs a full battery cycle using the rendered Event Desk, stores real measurements, and rotates to the next pack", () => {
  registerBatteries("Doc Brown\nMarty McFly");
  markRosterCharged();
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({matches:[{id:"q1",label:"Q1"},{id:"q2",label:"Q2"}]}));
  const el=document.createElement("div");document.body.append(el);
  createEventDeskCard().render(el); installBackupApi();
  const click=name=>[...el.querySelectorAll("button")].find(b=>b.textContent===name).click();
  const field=(label,value)=>{const input=el.querySelector(`[aria-label="${label}"]`);input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));};
  const [doc,marty]=loadNotes().batteries;
  expect(el.querySelector('.desk-readiness select[aria-label="Match battery"]')).toBeNull();
  expect(el.querySelector(".desk-battery-summary").textContent).toContain("Assign in Electrical");
  const roster=document.createElement("div");document.body.append(roster);
  localStorage.setItem("pitNotesSection","batteries");
  createPitNotesCard().render(roster,{}, {getCardSettings:()=>({})});
  const row=()=>[...roster.querySelectorAll("[data-id]")].find(x=>x.dataset.id===doc.id);
  const assign=()=>row().querySelector('[data-action="assign-match-battery"]').click();
  assign(); // empty means no assignment
  expect(window.PitCommandBackup().event.matches[0].battery).toBeUndefined();
  expect(roster.querySelector(".pit-body > .desk-message").textContent).toContain("measured starting voltage");
  row().querySelector("[data-start-voltage]").value="12.80";
  expect(row().querySelector("[data-end-voltage]").disabled).toBe(true);
  assign();
  expect(el.querySelector(".desk-battery-summary").textContent).toContain("Doc Brown");
  expect(el.querySelector('[aria-label="Starting voltage (V)"]')).toBeNull();
  expect(el.querySelector('[aria-label="Ending voltage (V)"]')).toBeNull();
  expect(el.textContent).not.toContain("12.80");
  const confirmRelease=vi.spyOn(window,"confirm").mockReturnValue(false);
  try{
    row().querySelector('[data-action="release-match-battery"]').click();
    expect(outstandingBatteryAssignments().has(doc.id)).toBe(true);
    confirmRelease.mockReturnValue(true);
    row().querySelector('[data-action="release-match-battery"]').click();
    expect(outstandingBatteryAssignments().has(doc.id)).toBe(false);
    row().querySelector("[data-start-voltage]").value="12.80";assign();
  }finally{confirmRelease.mockRestore();}
  expect(outstandingBatteryAssignments().has(doc.id)).toBe(true);
  expect(availableBatteries().map(b=>b.id)).toEqual([marty.id]);
  for(const check of el.querySelectorAll(".desk-checkbox:not(:disabled)")){check.checked=true;check.dispatchEvent(new Event("change",{bubbles:true}));}
  for(let i=5;i<11;i++)expect(setCurrentMatchTask("q1",i,true)).toBe(true);
  field("Sign-off initials","MR");click("Sign off");expect(el.querySelector(".desk-status").textContent).toContain("SIGNED OFF");
  expect(row().querySelector("[data-start-voltage]").value).toBe("12.80");
  expect(row().querySelector("[data-end-voltage]").disabled).toBe(false);
  expect(row().querySelector("[data-start-voltage]").readOnly).toBe(true);
  row().querySelector("[data-end-voltage]").value="12.12";row().querySelector('[data-action="return-match-battery"]').click();
  expect(el.querySelector(".desk-battery-summary").textContent).toContain("Ending reading saved");
  expect(el.textContent).not.toContain("12.12");
  expect(row().querySelector(".battery-history").textContent).toContain("12.80 → 12.12 V");
  expect(loadNotes().batteries[0]).not.toHaveProperty("nextStartVoltage");
  const recorded=window.PitCommandBackup().event.matches[0].battery;
  expect(recorded).toMatchObject({id:doc.id,label:"Doc Brown",startVoltage:"12.80",endVoltage:"12.12"});
  expect(loadNotes().batteries[0]).toMatchObject({id:doc.id,voltage:"12.12",status:"charging"});
  expect(outstandingBatteryAssignments().size).toBe(0);
  updateItem("batteries",doc.id,{status:"ready"});
  expect(availableBatteries().map(b=>b.id)).toEqual([marty.id,doc.id]);
  expect(row().querySelector("[data-start-voltage]").value).toBe("");
  expect(row().querySelector("[data-end-voltage]").value).toBe("");
  expect(row().querySelector("[data-end-voltage]").disabled).toBe(true);
  expect(row().querySelector(".battery-history").textContent).toContain("12.80 → 12.12 V");
  const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
  try{click("Match complete → next");expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");expect(el.querySelector(".desk-end-dialog")).toBeNull();}
  finally{confirm.mockRestore();el.remove();roster.remove();}
  expect(window.PitCommandBackup().event.matches[0].battery).toEqual(recorded);
});

it("keeps outstanding batteries reserved even when a match is advanced, and validates physical voltage entries",()=>{
  expect(measuredVoltage("")).toBeNull();expect(measuredVoltage("NaN")).toBeNull();expect(measuredVoltage("23")).toBeNull();
  expect(measuredVoltage("0.0")).toBe("0.0");expect(measuredVoltage("12.75")).toBe("12.75");
  registerBatteries("Doc");markRosterCharged();
  const id=loadNotes().batteries[0].id;
  const matches=normalizeDesk({matches:[{label:"Q1",finished:true,battery:{id,label:"Doc",startVoltage:"12.8"}}]}).matches;
  expect(outstandingBatteryAssignments(matches).has(id)).toBe(true);
  expect(availableBatteries(loadNotes(),matches)).toEqual([]);
  expect(prioritizeRotation([{id:"used",label:"A"},{id:"unused",label:"B"}],[{battery:{id:"used",label:"A",startVoltage:"12",endVoltage:"11",returnedAt:"2026-12-27T10:00:00Z"}}]).map(b=>b.id)).toEqual(["unused","used"]);
});

it("syncs match battery histories and rejects two outstanding allocations of one pack",()=>{
  const id="battery:doc",b={id,label:"Doc",startVoltage:"12.8",endVoltage:"",assignedAt:"2026-12-27T12:00:00Z",returnedAt:""};
  const backup=matches=>({format:"team6344-pitcommand-v1",event:normalizeDesk({matches}),notes:{version:2,tasks:[],batteries:[],parts:[],checkins:[]}});
  const a=capturePeer(emptyPeer("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),backup([{id:"q1",label:"Q1",battery:b}]));
  const c=capturePeer(emptyPeer("cccccccc-cccc-cccc-cccc-cccccccccccc"),backup([{id:"q2",label:"Q2",battery:b}]));
  expect(materializePeer(a).event.matches[0].battery).toEqual(b);
  expect(()=>planPeer(a,c)).toThrow(/assigned to multiple/);
  expect(normalizeDesk({matches:[{id:"old",label:"Q0"}]}).matches[0]).not.toHaveProperty("battery");
});


it("prompts only on completing a match missing ending voltage, validates and saves it atomically with advancement",()=>{
  registerBatteries("Doc Brown\nMarty");markRosterCharged();
  const [doc]=loadNotes().batteries;
  expect(saveBatteryReadings(doc.id,"","12.80","").ok).toBe(true);
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({matches:[{id:"q1",label:"Q1"},{id:"q2",label:"Q2"}]}));
  const el=document.createElement("div");document.body.append(el);createEventDeskCard().render(el);installBackupApi();
  const click=name=>[...el.querySelectorAll("button")].find(b=>b.textContent===name).click();
  expect(assignBatteryToMatch(doc.id,"q1","12.80").ok).toBe(true);
  expect(el.querySelector(".desk-end-dialog")).toBeNull();
  click("Match complete → next");expect(el.querySelector(".desk-end-dialog").open).toBe(true);
  click("Cancel");expect(el.querySelector(".desk-end-dialog")).toBeNull();
  expect(window.PitCommandBackup().event.matches[0].finished).toBe(false);
  expect(outstandingBatteryAssignments().has(doc.id)).toBe(true);
  click("Match complete → next");
  const end=el.querySelector("[data-end-match-voltage]");
  expect(end.type).toBe("number");expect(end.getAttribute("inputmode")).toBe("decimal");
  end.value="21";click("Save & next match");
  expect(el.querySelector(".desk-end-dialog").textContent).toContain("0–20 V");
  expect(outstandingBatteryAssignments().has(doc.id)).toBe(true);
  expect(window.PitCommandBackup().event.matches[0].finished).toBe(false);
  end.value="12.123";click("Save & next match");
  expect(el.querySelector(".desk-end-dialog")).toBeNull();
  expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");
  expect(window.PitCommandBackup().event.matches[0]).toMatchObject({finished:true,battery:{id:doc.id,startVoltage:"12.80",endVoltage:"12.123"}});
  expect(loadNotes().batteries[0]).toMatchObject({status:"charging",voltage:"12.123"});
  expect(outstandingBatteryAssignments().size).toBe(0);
  el.remove();
});
it("record later advances only with explicit confirmation and preserves reservation until a real reading",()=>{
  registerBatteries("Doc");markRosterCharged();const [doc]=loadNotes().batteries;
  saveBatteryReadings(doc.id,"","12.8","");
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({matches:[{id:"q1",label:"Q1"},{id:"q2",label:"Q2"}]}));
  const el=document.createElement("div");document.body.append(el);createEventDeskCard().render(el);installBackupApi();
  const click=name=>[...el.querySelectorAll("button")].find(b=>b.textContent===name).click();
  expect(assignBatteryToMatch(doc.id,"q1","12.8").ok).toBe(true);
  click("Match complete → next");
  const confirm=vi.spyOn(window,"confirm").mockReturnValue(false);
  try{
    click("Record later");expect(el.querySelector(".desk-end-dialog").open).toBe(true);
    confirm.mockReturnValue(true);click("Record later");
    expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");
    expect(outstandingBatteryAssignments().has(doc.id)).toBe(true);expect(availableBatteries()).toEqual([]);
    expect(saveBatteryReadings(doc.id,"q1","12.8","12.1").ok).toBe(true);
    expect(outstandingBatteryAssignments().size).toBe(0);
    expect(window.PitCommandBackup().event.matches[0].battery.endVoltage).toBe("12.1");
  }finally{confirm.mockRestore();el.remove();}
});


it("rejects stale match buttons, unavailable packs, unauthorized assignments and missing returns",()=>{
  registerBatteries("Doc\nMarty");markRosterCharged();
  const [doc,marty]=loadNotes().batteries;
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify(normalizeDesk({matches:[{id:"q1",label:"Q1"},{id:"q2",label:"Q2"}]})));
  localStorage.setItem("pitCrewRole","drive");
  expect(assignBatteryToMatch(doc.id,"q1","12.8").ok).toBe(false);
  localStorage.setItem("pitCrewRole","electrical");
  expect(assignBatteryToMatch(doc.id,"q2","12.8").ok).toBe(false);
  expect(assignBatteryToMatch(doc.id,"q1","").ok).toBe(false);
  updateItem("batteries",doc.id,{flagged:true});
  expect(assignBatteryToMatch(doc.id,"q1","12.8").ok).toBe(false);
  updateItem("batteries",doc.id,{flagged:false});
  expect(assignBatteryToMatch(doc.id,"q1","12.8").ok).toBe(true);
  expect(assignBatteryToMatch(marty.id,"q1","12.7").ok).toBe(false);
  expect(releaseUnusedBattery(marty.id,"q1").ok).toBe(false);
  expect(returnMatchBattery(doc.id,"q2","12.1").ok).toBe(false);
  expect(returnMatchBattery(doc.id,"q1","").ok).toBe(false);
  expect(outstandingBatteryAssignments().has(doc.id)).toBe(true);
  expect(returnMatchBattery(doc.id,"q1","12.1").ok).toBe(true);
  expect(releaseUnusedBattery(doc.id,"q1").ok).toBe(false);
  expect(outstandingBatteryAssignments().has(doc.id)).toBe(false);
  expect(loadNotes().batteries[0]).toMatchObject({status:"charging",voltage:"12.1"});
});
