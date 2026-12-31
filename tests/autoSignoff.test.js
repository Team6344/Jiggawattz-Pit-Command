// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {createEventDeskCard,installBackupApi,normalizeDesk,setCurrentMatchTask} from "../src/cards/builtin/eventDeskCard.js";
import {setAppClock} from "../src/core/junctionTime.js";
import {crewRoleSigned,signCrew,ROLES} from "../src/core/pitRoles.js";
import {refreshCommittedPitData} from "../src/core/pitRefresh.js";
import {registerBatteries,markRosterCharged,assignBatteryToMatch,loadNotes} from "../src/data/pitNotes.js";
import {roleSignoffStatus} from "../src/app/roleStatus.js";
const notes={version:2,tasks:[],batteries:[],parts:[],checkins:[]};
const saved=m=>({format:"team6344-pitcommand-v4",event:{name:"Practice",matches:[m,{id:"q2",label:"Q2"}]},notes});
const make=()=>normalizeDesk({matches:[{id:"q1",label:"Q1",checks:Array(11).fill(false)}]}).matches[0];
let el;
beforeEach(()=>{localStorage.clear();vi.useFakeTimers();installBackupApi();});
afterEach(()=>{el?.remove();document.querySelector(".crew-fullscreen")?.remove();vi.clearAllTimers();vi.useRealTimers();setAppClock({source:"local"});});
function mount(role,m){
 localStorage.setItem("pitCrewRole",role);window.PitCommandRestore(saved(m));
 el=document.createElement("div");document.body.append(el);createEventDeskCard().render(el);
}
const click=name=>[...el.querySelectorAll("button")].find(b=>b.textContent===name).click();
const prompt=()=>el.querySelector(".desk-role-dialog[open]");
const current=()=>window.PitCommandBackup().event.matches[0];
function upper(i){const check=el.querySelectorAll(".desk-checkbox")[i];check.checked=true;check.dispatchEvent(new Event("change",{bubbles:true}));}

it("last Mechanical task in lower workspace prompts, Cancel leaves pending, explicit initials signs and turns green",()=>{
 mount("mechanical",make());
 setCurrentMatchTask("q1",7,true);vi.advanceTimersByTime(1);expect(prompt()).toBeNull();
 expect(el.querySelector('[aria-label="Sign-off initials"]')).toBeNull();
 setCurrentMatchTask("q1",8,true);vi.advanceTimersByTime(1);
 expect(prompt()).not.toBeNull();expect(crewRoleSigned(current(),"mechanical")).toBe(false);
 expect(roleSignoffStatus(window.PitCommandBackup().event,"mechanical")).toBe("pending");
 click("Cancel");vi.advanceTimersByTime(1000);expect(prompt()).toBeNull();
 click("Sign off Mechanical");expect(prompt()).not.toBeNull();
 click("Confirm sign-off");expect(prompt()).not.toBeNull();
 expect(prompt().textContent).toContain("Enter your initials");
 prompt().querySelector("input").value="ME";click("Confirm sign-off");
 expect(prompt()).toBeNull();
 expect(crewRoleSigned(current(),"mechanical")).toBe(true);
 expect(roleSignoffStatus(window.PitCommandBackup().event,"mechanical")).toBe("signed");
 expect(el.querySelector(".desk-status").textContent).toBe("MECHANICAL SIGNED OFF");
 expect(el.querySelector('[aria-label="Sign-off initials"]')).toBeNull();
});
it("Electrical cannot approve an empty roster, then prompts after a measured assignment",()=>{
 mount("electrical",make());upper(1);vi.advanceTimersByTime(1);expect(prompt()).toBeNull();
 expect(el.textContent).toContain("measured starting voltage required");expect(crewRoleSigned(current(),"electrical")).toBe(false);
 expect(el.querySelector(".desk-status").textContent).toBe("ELECTRICAL SIGN-OFF PENDING");
 registerBatteries("Doc");markRosterCharged();const id=loadNotes().batteries[0].id;
 expect(assignBatteryToMatch(id,"q1","").ok).toBe(false);
 expect(assignBatteryToMatch(id,"q1","12.7").ok).toBe(true);
 upper(1);vi.advanceTimersByTime(1);expect(prompt()).not.toBeNull();
 prompt().querySelector("input").value="EL";click("Confirm sign-off");
 expect(crewRoleSigned(current(),"electrical")).toBe(true);
});
it("an arriving Drive prerequisite queues the explicit final prompt, defers during field view, and rechecks on confirmation",()=>{
 setAppClock({source:"junction"});
 const m=make();m.battery={id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};for(const i of ROLES.drive.checks)m.checks[i]=true;
 for(const r of ["mechanical","electrical"]) {for(const i of ROLES[r].checks)m.checks[i]=true;signCrew(m,"all",r,"ME");}
 mount("drive",m);expect(prompt()).toBeNull();
 const field=document.createElement("div");field.className="crew-fullscreen";document.body.append(field);
 const next=current();for(const i of ROLES.controls.checks)next.checks[i]=true;signCrew(next,"all","controls","CO");
 window.PitCommandRestore(saved(next));refreshCommittedPitData({event:true,sections:[]});
 vi.advanceTimersByTime(1);expect(prompt()).toBeNull();field.remove();vi.advanceTimersByTime(250);
 expect(prompt()).not.toBeNull();expect(prompt().getAttribute("aria-label")).toContain("Final sign-off");
 prompt().querySelector("input").value="DR";click("Confirm final approval");
 expect(crewRoleSigned(current(),"drive")).toBe(true);
 expect(roleSignoffStatus(window.PitCommandBackup().event,"drive")).toBe("signed");
});
it("stale match confirmation cannot sign a replacement match",()=>{
 const m=make();m.checks[9]=true;
 mount("controls",m);setCurrentMatchTask("q1",10,true);vi.advanceTimersByTime(1);expect(prompt()).not.toBeNull();
 const b=window.PitCommandBackup();b.event.matches[0].finished=true;window.PitCommandRestore(b);
 prompt().querySelector("input").value="CO";click("Confirm sign-off");
 expect(prompt()).toBeNull();expect(crewRoleSigned(window.PitCommandBackup().event.matches[1],"controls")).toBe(false);
});
