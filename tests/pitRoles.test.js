// SPDX-License-Identifier: GPL-3.0-only
import { describe,it,expect,beforeEach } from "vitest";
import { CHECK_LABELS, loadRole,saveRole,setCrewCheck,roleSections,signCrew,crewReady,crewRoleSigned,canEditBattery,ROLES,invalidateElectrical } from "../src/core/pitRoles.js";
import { emptyPeer,capturePeer,planPeer,materializePeer } from "../src/core/pitSync.js";
const ids=["aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa","bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb","cccccccc-cccc-4ccc-cccc-cccccccccccc","dddddddd-dddd-4ddd-dddd-dddddddddddd"];
const match=()=>({id:"q1",label:"Q1",time:"9:00 AM",alliance:"red",partners:"",opponents:"",checks:CHECK_LABELS.map(()=>false),signedBy:"",signedAt:"",finished:false});
const backup=m=>({format:"team6344-pitcommand-v1",event:{name:"Practice",matches:[m]},notes:{version:2,tasks:[],batteries:[],parts:[],checkins:[]}});
const sign=(m,r,n)=>signCrew(m,r,r,n,{junction:r==="drive",token:r+"-"+n});
const complete=(m,r,name)=>{if(r==="electrical"&&!m.battery)m.battery={id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};for(const i of ROLES[r].checks)setCrewCheck(m,r,i,true);return sign(m,r,name);};
describe("role workflow",()=>{
 beforeEach(()=>localStorage.clear());
 it("limits the tools for each crew role, including field and programming changes",()=>{
   expect(roleSections("mechanical")).toEqual(["tasks"]);
   expect(roleSections("controls")).toEqual(["checkins"]);
   expect(roleSections("electrical")).toEqual(["batteries"]);
   expect(roleSections("drive")).toEqual(["field"]);
   expect(roleSections("all")).toEqual(["tasks","batteries","checkins","field"]);
 });
 it("uses Programming and Drive Team labels without changing persistent role identifiers",()=>{
   expect(ROLES.controls.label).toBe("Programming");
   expect(ROLES.drive.label).toBe("Drive Team");
   expect(saveRole("controls")).toBe(true);expect(loadRole()).toBe("controls");
   expect(localStorage.getItem("pitCrewRole")).toBe("controls");
   const m=match();
   const result=complete(m,"controls","PG");
   expect(result.ok).toBe(true);expect(result.message).toBe("Programming signed off.");
   expect(crewRoleSigned(m,"controls")).toBe(true);
   expect(m.crew.controls.by).toBe("PG");
 });
 it("saves local tablet role; electrical owns battery inputs",()=>{
   expect(loadRole()).toBe("all");expect(saveRole("electrical")).toBe(true);
   expect(loadRole()).toBe("electrical");expect(canEditBattery("electrical")).toBe(true);expect(canEditBattery("drive")).toBe(false);
   const m=match();expect(setCrewCheck(m,"mechanical",1,true)).toBe(false);
   expect(signCrew(m,"mechanical","electrical","ME").ok).toBe(false);
 });
 it("needs each actual signoff and Junction drive approval",()=>{
   const m=match();complete(m,"mechanical","M");complete(m,"electrical","E");complete(m,"controls","C");
   for(const i of ROLES.drive.checks)setCrewCheck(m,"drive",i,true);
   expect(signCrew(m,"drive","drive","D",{junction:false}).ok).toBe(false);
   expect(sign(m,"drive","D").ok).toBe(true);expect(crewReady(m)).toBe(true);
   setCrewCheck(m,"mechanical",8,false);expect(crewReady(m)).toBe(false);
   setCrewCheck(m,"mechanical",8,true);sign(m,"mechanical","M2");
   expect(crewReady(m)).toBe(false);expect(signCrew(m,"all","drive","ADMIN",{junction:false}).ok).toBe(true);expect(crewReady(m)).toBe(true);
   invalidateElectrical(m);expect(crewReady(m)).toBe(false);
 });
 it("requires a measured assigned battery even when the roster is empty",()=>{
   const m=match();setCrewCheck(m,"electrical",1,true);
   expect(signCrew(m,"electrical","electrical","E").ok).toBe(false);
   expect(signCrew(m,"all","electrical","ADMIN").ok).toBe(false);
   m.battery={id:"doc",label:"Doc",startVoltage:"",endVoltage:""};
   expect(signCrew(m,"electrical","electrical","E").ok).toBe(false);
   m.battery.startVoltage="NaN";expect(signCrew(m,"electrical","electrical","E").ok).toBe(false);
   m.battery={id:"doc",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};
   expect(signCrew(m,"electrical","electrical","E").ok).toBe(true);
   expect(crewRoleSigned(m,"electrical")).toBe(true);
   delete m.battery;expect(crewRoleSigned(m,"electrical")).toBe(false);
   m.finished=true;expect(crewRoleSigned(m,"electrical")).toBe(true);
 });
 it("converges three independent roles and final drive approval through four simulated tablets",()=>{
   let hub=capturePeer(emptyPeer(ids[0]),backup(match()));
   let spokes=ids.slice(1).map(id=>planPeer(emptyPeer(id),hub).state);
   for(let i=0;i<3;i++){
     const role=["mechanical","electrical","controls"][i];
     const m=materializePeer(spokes[i]).event.matches[0];expect(complete(m,role,role[0]).ok).toBe(true);
     spokes[i]=capturePeer(spokes[i],backup(m));
   }
   for(const s of spokes){
     const merged=planPeer(hub,s);expect(merged.conflicts).toEqual([]);hub=merged.state;
   }
   const m=materializePeer(hub).event.matches[0];
   for(const role of ["mechanical","electrical","controls"])expect(crewRoleSigned(m,role)).toBe(true);
   expect(crewReady(m)).toBe(false);expect(complete(m,"drive","D").ok).toBe(true);
   expect(m.checks).toEqual(CHECK_LABELS.map(()=>true));
   hub=capturePeer(hub,backup(m));
   for(let i=0;i<3;i++){const p=planPeer(spokes[i],hub);expect(p.conflicts).toEqual([]);expect(crewReady(p.backup.event.matches[0])).toBe(true);expect(p.backup.event.matches[0].battery.id).toBe("b1");spokes[i]=p.state;hub=planPeer(hub,p.state).state;}
   // A later new mechanical signature invalidates only the final approval.
   const changed=materializePeer(spokes[0]).event.matches[0];setCrewCheck(changed,"mechanical",8,false);setCrewCheck(changed,"mechanical",8,true);sign(changed,"mechanical","M2");
   const next=planPeer(hub,capturePeer(spokes[0],backup(changed)));
   expect(next.conflicts).toEqual([]);expect(crewReady(next.backup.event.matches[0])).toBe(false);
   expect(crewRoleSigned(next.backup.event.matches[0],"electrical")).toBe(true);
 });
 it("never accepts a final approval concurrent with a changed prerequisite",()=>{
   const m=match();complete(m,"mechanical","M");complete(m,"electrical","E");complete(m,"controls","C");
   let a=capturePeer(emptyPeer(ids[0]),backup(m)),b=planPeer(emptyPeer(ids[1]),a).state;a=planPeer(a,b).state;
   let x=materializePeer(a).event.matches[0],y=materializePeer(b).event.matches[0];
   complete(x,"drive","D");
   setCrewCheck(y,"controls",9,false);setCrewCheck(y,"controls",9,true);sign(y,"controls","C2");
   a=capturePeer(a,backup(x));b=capturePeer(b,backup(y));
   const ab=planPeer(a,b),ba=planPeer(b,a);
   expect(ab.conflicts).toEqual([]);expect(ab.state.records).toEqual(ba.state.records);
   expect(crewReady(ab.backup.event.matches[0])).toBe(false);
   expect(ab.backup.event.matches[0].crew.drive.by).toBe("D");
   expect(crewRoleSigned(ab.backup.event.matches[0],"controls")).toBe(true);
   expect(capturePeer(ab.state,ab.backup).records).toEqual(ab.state.records);
 });
 it("requires explicit resolution of competing same-role signatures, preserves unrelated role",()=>{
   let a=capturePeer(emptyPeer(ids[0]),backup(match())),b=planPeer(emptyPeer(ids[1]),a).state;a=planPeer(a,b).state;
   let x=materializePeer(a).event.matches[0],y=materializePeer(b).event.matches[0];
   complete(x,"mechanical","M1");complete(x,"controls","C");complete(y,"mechanical","M2");
   a=capturePeer(a,backup(x));b=capturePeer(b,backup(y));
   const p=planPeer(a,b);expect(p.conflicts.map(c=>c.key)).toEqual(["match:q1/mechanical"]);
   const resolved=planPeer(a,b,{"match:q1/mechanical":ids[0]},ids[0]);
   expect(crewRoleSigned(resolved.backup.event.matches[0],"mechanical")).toBe(false);
   expect(crewRoleSigned(resolved.backup.event.matches[0],"controls")).toBe(true);
   expect(planPeer(b,resolved.state).conflicts).toEqual([]);
 });
});

it("requires every new assigned task and invalidates only owning and final approvals",()=>{
  const m=match();
  expect(CHECK_LABELS.slice(5)).toEqual(["Starting position","Auton Selected","Bumper Color Checked","Guarding Checked","Drive test","Programming changes"]);
  const oldCheck=[["mechanical",0],["mechanical",3],["controls",2],["drive",4]];
  for(const [r,i] of oldCheck)expect(setCrewCheck(m,r,i,true)).toBe(false);
  for(const r of ["mechanical","controls","drive"])expect(sign(m,r,"X").ok).toBe(false);
  expect(setCrewCheck(m,"electrical",7,true)).toBe(false);
  expect(setCrewCheck(m,"mechanical",5,true)).toBe(false);
  for(const r of ["mechanical","electrical","controls","drive"])expect(complete(m,r,r[0]).ok).toBe(true);
  expect(crewReady(m)).toBe(true);
  setCrewCheck(m,"controls",10,false);
  expect(crewRoleSigned(m,"controls")).toBe(false);
  expect(crewRoleSigned(m,"drive")).toBe(false);
  expect(crewRoleSigned(m,"mechanical")).toBe(true);
  expect(crewRoleSigned(m,"electrical")).toBe(true);
  expect(complete(m,"controls","C2").ok).toBe(true);
  expect(crewReady(m)).toBe(false);
  expect(complete(m,"drive","D2").ok).toBe(true);
  expect(crewReady(m)).toBe(true);
});
