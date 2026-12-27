import { expect, it, beforeEach, vi } from "vitest";
import { createEventDeskCard, installBackupApi, normalizeDesk } from "../src/cards/builtin/eventDeskCard.js";
import { registerBatteries, markRosterCharged, loadNotes, availableBatteries, updateItem } from "../src/data/pitNotes.js";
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
  el.querySelector('[aria-label="Available battery"]').value=doc.id;
  click("Assign battery");expect(window.PitCommandBackup().event.matches[0].battery).toBeUndefined();
  field("Starting voltage (V)","12.80");click("Assign battery");
  expect(outstandingBatteryAssignments().has(doc.id)).toBe(true);
  expect(availableBatteries().map(b=>b.id)).toEqual([marty.id]);
  for(const check of el.querySelectorAll(".desk-checkbox")){check.checked=true;check.dispatchEvent(new Event("change",{bubbles:true}));}
  field("Sign-off initials","MR");click("Sign off");expect(el.querySelector(".desk-status").textContent).toContain("SIGNED OFF");
  field("Ending voltage (V)","12.12");click("Save readings & return to charger");
  const recorded=window.PitCommandBackup().event.matches[0].battery;
  expect(recorded).toMatchObject({id:doc.id,label:"Doc Brown",startVoltage:"12.80",endVoltage:"12.12"});
  expect(loadNotes().batteries[0]).toMatchObject({id:doc.id,voltage:"12.12",status:"charging"});
  expect(outstandingBatteryAssignments().size).toBe(0);
  updateItem("batteries",doc.id,{status:"ready"});
  expect(availableBatteries().map(b=>b.id)).toEqual([marty.id,doc.id]);
  const confirm=vi.spyOn(window,"confirm").mockReturnValue(true);
  try{click("Match complete → next");expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");}
  finally{confirm.mockRestore();el.remove();}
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
