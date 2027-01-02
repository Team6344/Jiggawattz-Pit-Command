// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {createEventDeskCard,installBackupApi,normalizeDesk} from "../src/cards/builtin/eventDeskCard.js";
import {signCrew,crewRoleSigned,ROLE_IDS} from "../src/core/pitRoles.js";
import {pendingBatteryReturns,outstandingBatteryAssignments} from "../src/data/batteryWorkflow.js";
import {availableBatteries,loadNotes} from "../src/data/pitNotes.js";
import {capturePeer,emptyPeer,planPeer} from "../src/core/pitSync.js";
const HUB="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",EC="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const battery=(id,label,end="")=>({id,label,startVoltage:"12.8",endVoltage:end,assignedAt:"2026-12-27T10:00:00Z",returnedAt:end?"2026-12-27T10:10:00Z":""});
function fixture(finished=true){
 const q1={id:"q1",label:"Q1",checks:Array(11).fill(true),battery:battery("doc","Doc"),crew:{}};
 for(const role of ROLE_IDS)expect(signCrew(q1,"all",role,role,{junction:true,token:role,now:new Date("2026-12-27T10:00:00Z")}).ok).toBe(true);
 q1.finished=finished;
 const q2={id:"q2",label:"Q2",checks:Array(11).fill(true),battery:battery("marty","Marty"),crew:{}};
 return {format:"team6344-pitcommand-v5",event:normalizeDesk({name:"Practice",matches:[q1,q2]}),notes:{version:2,tasks:[],batteries:[{id:"doc",label:"Doc",status:"ready"},{id:"marty",label:"Marty",status:"ready"}],parts:[{id:"oldpart",name:"Spare motor",quantity:"2",minStock:"1"}],checkins:[]}};
}
let el;
beforeEach(()=>{localStorage.clear();vi.useFakeTimers();installBackupApi();localStorage.setItem("pitCrewRole","electrical");});
afterEach(()=>{el?.remove();vi.clearAllTimers();vi.useRealTimers();});
function mount(b=fixture()){window.PitCommandRestore(b);el=document.createElement("div");document.body.append(el);createEventDeskCard().render(el);}
const click=name=>[...el.querySelectorAll("button")].find(b=>b.textContent===name).click();
const backup=()=>window.PitCommandBackup();
it("prompts Electrical for the previous pack and blocks next-match approval until a valid reading is saved",()=>{
 mount();
 expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");
 expect(el.querySelector(".desk-pending-returns").textContent).toContain("Q1 · Doc");
 expect(el.querySelector(".desk-pending-returns").textContent).not.toContain("Marty");
 expect(el.querySelector(".crew-sign-actions")).toBeNull();
 expect(availableBatteries()).toEqual([]);
 click("Record ending voltage · Q1");
 const d=el.querySelector("dialog[open]");
 expect(d.textContent).toContain("Q1 · Doc");
 d.querySelector("input").value="21";click("Save ending voltage");
 expect(d.textContent).toContain("0–20 V");
 expect(pendingBatteryReturns().length).toBe(1);
 d.querySelector("input").value="12.123";click("Save ending voltage");
 expect(el.querySelector(".desk-pending-returns")).toBeNull();
 expect(pendingBatteryReturns()).toEqual([]);
 expect(backup().event.matches[0]).toMatchObject({finished:true,battery:{endVoltage:"12.123"}});
 expect(backup().event.matches[1].battery.endVoltage).toBe("");
 expect(crewRoleSigned(backup().event.matches[0],"drive")).toBe(true);
 expect(loadNotes().batteries.find(b=>b.id==="doc").status).toBe("charging");
 expect(outstandingBatteryAssignments().has("doc")).toBe(false);
 expect(outstandingBatteryAssignments().has("marty")).toBe(true);
 vi.advanceTimersByTime(1);
 // Re-check remains available even if the automatic prompt was deferred.
 const button=[...el.querySelectorAll("button")].find(b=>b.textContent==="Sign off Electrical");
 if(!el.querySelector(".desk-role-dialog[open]"))button.click();
 el.querySelector(".desk-role-dialog input").value="EL";click("Confirm sign-off");
 expect(crewRoleSigned(backup().event.matches[1],"electrical")).toBe(true);
 expect(backup().notes.parts[0].name).toBe("Spare motor");
});
it("keeps a final-match pending return visible even when there is no upcoming match",()=>{
 const b=fixture();b.event.matches.pop();mount(b);
 expect(el.querySelector(".desk-pending-returns").textContent).toContain("Q1 · Doc");
 click("Record ending voltage · Q1");el.querySelector("dialog input").value="12.1";click("Save ending voltage");
 expect(backup().event.matches[0].battery.endVoltage).toBe("12.1");
 expect(el.querySelector(".desk-pending-returns")).toBeNull();
});
it("merges concurrent offline schedule advancement and battery return without erasing earlier approvals",()=>{
 const base=fixture(false),hub=capturePeer(emptyPeer(HUB),base),conduit=planPeer(emptyPeer(EC),hub).state;
 const advanced=structuredClone(base);advanced.event.matches[0].finished=true;
 const returned=structuredClone(base);returned.event.matches[0].battery=battery("doc","Doc","12.1");returned.notes.batteries[0].status="charging";
 const result=planPeer(capturePeer(hub,advanced),capturePeer(conduit,returned));
 expect(result.conflicts).toEqual([]);
 expect(result.backup.event.matches[0]).toMatchObject({finished:true,battery:{endVoltage:"12.1"}});
 expect(crewRoleSigned(result.backup.event.matches[0],"drive")).toBe(true);
 expect(pendingBatteryReturns(result.backup.event.matches)).toEqual([]);
 expect(result.backup.event.matches[1].battery.endVoltage).toBe("");
});
it("blocks a stale return dialog if the exact assignment has already been returned",()=>{
 mount();
 click("Record ending voltage · Q1");const d=el.querySelector("dialog[open]");
 const b=backup();b.event.matches[0].battery.endVoltage="12.2";b.event.matches[0].battery.returnedAt="2026-12-27T10:10:00Z";
 window.PitCommandRestore(b);
 d.querySelector("input").value="12.0";click("Save ending voltage");
 expect(d.textContent).toContain("no longer pending");
 expect(backup().event.matches[0].battery.endVoltage).toBe("12.2");
});
it("keeps multiple exact pending returns and holds sign-off until all are recorded",()=>{
 const b=fixture();const extra={...structuredClone(b.event.matches[0]),id:"q0",label:"Q0",battery:battery("third","Biff")};
 b.event.matches.unshift(extra);b.notes.batteries.push({id:"third",label:"Biff",status:"ready"});
 mount(b);
 expect(pendingBatteryReturns().map(p=>p.match.label)).toEqual(["Q0","Q1"]);
 click("Record ending voltage · Q1");el.querySelector("dialog input").value="12.1";click("Save ending voltage");
 expect(el.querySelector(".desk-pending-returns").textContent).toContain("Q0 · Biff");
 expect(pendingBatteryReturns().length).toBe(1);
 expect(el.querySelector(".crew-sign-actions")).toBeNull();
 click("Record ending voltage · Q0");el.querySelector("dialog input").value="12.3";click("Save ending voltage");
 expect(pendingBatteryReturns().length).toBe(0);
 expect([...el.querySelectorAll("button")].some(x=>x.textContent==="Sign off Electrical")).toBe(true);
});
