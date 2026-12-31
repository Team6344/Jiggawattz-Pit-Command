// SPDX-License-Identifier: GPL-3.0-only
import { describe,it,expect,beforeEach } from "vitest";
import { roleSignoffStatus,installRoleStatus } from "../src/app/roleStatus.js";
import { saveRole,setCrewCheck,signCrew,ROLES,invalidateElectrical } from "../src/core/pitRoles.js";
import {setAppClock} from "../src/core/junctionTime.js";
import { writeJson } from "../src/core/storage.js";
import { EVENT_DESK_KEY } from "../src/data/batteryWorkflow.js";
const match=()=>({id:"q1",label:"Q1",checks:Array(11).fill(false),signedBy:"",signedAt:"",finished:false,battery:{id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""}});
const desk=(...matches)=>({matches});
function sign(m,r){for(const i of ROLES[r].checks)setCrewCheck(m,r,i,true);expect(signCrew(m,r,r,"Student",{junction:true,token:r+Math.random()}).ok).toBe(true);}
describe("role screen border",()=>{
 beforeEach(()=>{setAppClock({source:"local"});localStorage.clear();document.documentElement.removeAttribute("data-role-signoff");document.body.innerHTML='<span id="pitCrewRoleBadge"></span>';});
 it("only uses actual signatures for the selected profile",()=>{
   const m=match();setCrewCheck(m,"mechanical",8,true);setCrewCheck(m,"mechanical",7,true);
   expect(roleSignoffStatus(desk(m),"mechanical")).toBe("pending");sign(m,"mechanical");
   expect(roleSignoffStatus(desk(m),"mechanical")).toBe("signed");
   for(const r of ["electrical","controls","drive","all"])expect(roleSignoffStatus(desk(m),r)).toBe("pending");
   sign(m,"electrical");sign(m,"controls");
   expect(roleSignoffStatus(desk(m),"drive",true)).toBe("crew-ready");
   expect(roleSignoffStatus(desk(m),"all",true)).toBe("crew-ready");
   expect(roleSignoffStatus(desk(m),"drive",false)).toBe("pending");
   sign(m,"drive");
   for(const r of ["mechanical","electrical","controls","drive","all"])expect(roleSignoffStatus(desk(m),r)).toBe("signed");
   expect(roleSignoffStatus(desk(m),"drive",true)).toBe("signed");
   invalidateElectrical(m);
   expect(roleSignoffStatus(desk(m),"drive",true)).toBe("pending");
   expect(roleSignoffStatus(desk(m),"electrical")).toBe("pending");
   expect(roleSignoffStatus(desk(m),"drive")).toBe("pending");
   expect(roleSignoffStatus(desk(m),"all")).toBe("pending");
   expect(roleSignoffStatus(desk(m),"mechanical")).toBe("signed");
 });
 it("resets for next match and is neutral when queue is complete",()=>{
   const m=match();sign(m,"mechanical");m.finished=true;
   const next={...match(),id:"q2",label:"Q2"};
   expect(roleSignoffStatus(desk(m,next),"mechanical")).toBe("pending");
   expect(roleSignoffStatus(desk(m),"mechanical")).toBe("idle");
 });
 it("Admin sign-off with all eleven checks only turns Admin green",()=>{
   const m=match();m.checks.fill(true);m.signedBy="Admin";m.signedAt="2026-12-27T10:00:00Z";
   expect(roleSignoffStatus(desk(m),"all")).toBe("signed");
   expect(roleSignoffStatus(desk(m),"drive")).toBe("pending");
 });
 it("updates independently of any Event Desk card, on role switch and persisted sync",()=>{
   saveRole("mechanical");const m=match();writeJson(EVENT_DESK_KEY,desk(m));
   const cleanup=installRoleStatus();
   const state=()=>document.documentElement.dataset.roleSignoff;
   try{
     expect(state()).toBe("pending");sign(m,"mechanical");writeJson(EVENT_DESK_KEY,desk(m));expect(state()).toBe("signed");
     expect(document.getElementById("pitCrewRoleBadge").getAttribute("aria-label")).toBe("Mechanical: signed off");
     saveRole("electrical");expect(state()).toBe("pending");sign(m,"electrical");writeJson(EVENT_DESK_KEY,desk(m));expect(state()).toBe("signed");
     invalidateElectrical(m);writeJson(EVENT_DESK_KEY,desk(m));expect(state()).toBe("pending");
     m.finished=true;writeJson(EVENT_DESK_KEY,desk(m));expect(state()).toBe("idle");
   }finally{cleanup();}
 });
});

it("changes Junction border immediately on clock role, persisted approvals and battery removal",()=>{
 localStorage.clear();setAppClock({source:"local"});saveRole("drive");
 document.body.innerHTML='<span id="pitCrewRoleBadge"></span>';
 const m=match();sign(m,"mechanical");sign(m,"electrical");sign(m,"controls");writeJson(EVENT_DESK_KEY,desk(m));
 const cleanup=installRoleStatus();
 try{
  const state=()=>document.documentElement.dataset.roleSignoff;
  expect(state()).toBe("pending");setAppClock({source:"junction"});expect(state()).toBe("crew-ready");
  expect(document.getElementById("pitCrewRoleBadge").getAttribute("aria-label")).toContain("awaiting Drive Team");
  sign(m,"drive");writeJson(EVENT_DESK_KEY,desk(m));expect(state()).toBe("signed");
  delete m.battery;writeJson(EVENT_DESK_KEY,desk(m));expect(state()).toBe("pending");
  m.finished=true;writeJson(EVENT_DESK_KEY,desk(m));expect(state()).toBe("idle");
 }finally{cleanup();setAppClock({source:"local"});}
});
