import {describe,it,expect,beforeEach} from "vitest";
import {DEFAULT_CHECKLIST,editableChecklist,newChecklist,normalizeChecklist,snapshotChecklist,updateFutureChecklists,rowsFor} from "../src/core/roleChecklists.js";
import {setCrewCheck,signCrew,crewReady,crewRoleSigned,ROLE_IDS,invalidateElectrical,setConduitManaged,saveRole} from "../src/core/pitRoles.js";
import {normalizeDesk,installBackupApi,saveRoleChecklist,getScoutingDesk} from "../src/cards/builtin/eventDeskCard.js";
import {setAppClock} from "../src/core/junctionTime.js";
import {emptyPeer,capturePeer,planPeer,materializePeer,buildPeerDelta,expandPeerDelta} from "../src/core/pitSync.js";
const A="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",B="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",C="cccccccc-cccc-4ccc-cccc-cccccccccccc";
const make=(id,label,more={})=>normalizeDesk({matches:[{id,label,checks:Array(11).fill(false),...more}]}).matches[0];
const custom=()=>{const d=editableChecklist();d.roles.mechanical=[{id:"base-8",label:"Check intake guards"},{id:"custom-"+A,label:"Check wheel fasteners"}];return newChecklist(d.roles)};
const battery={id:"doc",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};
const backup=event=>({format:"team6344-pitcommand-v5",event,notes:{version:2,tasks:[],batteries:[],parts:[],checkins:[]}});
const sign=(m,role)=>signCrew(m,role,role,role,{junction:role==="drive",token:role+"-1"});
const complete=(m,role)=>{for(const c of rowsFor(m,role))setCrewCheck(m,role,c.index,true);return sign(m,role);};
beforeEach(()=>{localStorage.clear();setConduitManaged(false);setAppClock({source:"local"});});
describe("versioned role checklists",()=>{
 it("validates names, role ownership, unique IDs, maximum and minimum counts",()=>{
   const d=editableChecklist();d.roles.mechanical[0].label="";expect(()=>newChecklist(d.roles)).toThrow();
   const dup=editableChecklist();dup.roles.mechanical.push({...dup.roles.mechanical[0]});expect(()=>newChecklist(dup.roles)).toThrow();
   const moved=editableChecklist();moved.roles.mechanical[0]={id:"base-1",label:"Moved"};expect(()=>newChecklist(moved.roles)).toThrow();
   const empty=editableChecklist();empty.roles.drive=[];expect(()=>newChecklist(empty.roles)).toThrow();
   expect(normalizeChecklist(DEFAULT_CHECKLIST)).toEqual(DEFAULT_CHECKLIST);
 });
 it("applies only to future untouched matches, preserving current and historical and new versions",()=>{
   const d={name:"Practice",matches:[make("old","Q1",{finished:true}),make("now","Q2"),make("future","Q3")]};
   const t=custom(),n=updateFutureChecklists(d,t);
   expect(n.matches[0]).toEqual(d.matches[0]);expect(n.matches[1]).toEqual(d.matches[1]);
   expect(n.matches[2].checklist).toEqual(t);expect(rowsFor(n.matches[2],"mechanical").map(x=>x.label)).toEqual(["Check intake guards","Check wheel fasteners"]);
   const reset=newChecklist(DEFAULT_CHECKLIST.roles);n.matches[1].finished=true;
   expect(updateFutureChecklists(n,reset).matches[2].checklist).toEqual(t);
   expect(snapshotChecklist(make("next","Q4"),reset).checklist).toEqual(reset);
 });
 it("requires every custom check, measured battery and separate signatures; invalidations are conservative",()=>{
   let m=snapshotChecklist(make("q","Q1"),custom());
   expect(setCrewCheck(m,"controls","base-8",true)).toBe(false);
   expect(setCrewCheck(m,"mechanical","base-8",true)).toBe(true);expect(sign(m,"mechanical").ok).toBe(false);
   expect(complete(m,"mechanical").ok).toBe(true);expect(complete(m,"electrical").ok).toBe(false);
   m.battery=battery;expect(sign(m,"electrical").ok).toBe(true);
   expect(complete(m,"controls").ok).toBe(true);expect(complete(m,"drive").ok).toBe(true);expect(crewReady(m)).toBe(true);
   setCrewCheck(m,"mechanical","base-8",false);expect(crewReady(m)).toBe(false);
   invalidateElectrical(m);expect(crewRoleSigned(m,"electrical")).toBe(false);
 });
 it("round trips version definitions, results and local backup, restricts editor to Junction",()=>{
   installBackupApi();const t=custom(),data={name:"Practice",roleChecklist:t,matches:[snapshotChecklist(make("q","Q1"),t)]};
   expect(window.PitCommandRestore(backup(data))).toBe(true);expect(window.PitCommandBackup().event).toEqual(data);
   expect(saveRoleChecklist(newChecklist(DEFAULT_CHECKLIST.roles))).toBe(false);
   setAppClock({source:"junction"});saveRole("all");expect(saveRoleChecklist(newChecklist(DEFAULT_CHECKLIST.roles))).toBe(true);
   expect(getScoutingDesk().matches[0].checklist).toEqual(t);
   setConduitManaged(true);expect(saveRoleChecklist(t)).toBe(false);setConduitManaged(false);
 });
 it("merges role check results independently and distributes future template changes from Junction",()=>{
   const t=custom(),e={name:"Practice",roleChecklist:t,matches:[snapshotChecklist(make("q1","Q1"),t),snapshotChecklist(make("q2","Q2"),t)]};
   let hub=capturePeer(emptyPeer(A),backup(e)),b=planPeer(emptyPeer(B),hub,{},A,A).state,c=planPeer(emptyPeer(C),hub,{},A,A).state;
   const bm=materializePeer(b).event;complete(bm.matches[0],"mechanical");b=capturePeer(b,backup(bm));
   const cm=materializePeer(c).event;complete(cm.matches[0],"controls");c=capturePeer(c,backup(cm));
   hub=planPeer(hub,b,{},A,A).state;hub=planPeer(hub,c,{},A,A).state;
   expect(crewRoleSigned(materializePeer(hub).event.matches[0],"mechanical")).toBe(true);
   expect(crewRoleSigned(materializePeer(hub).event.matches[0],"controls")).toBe(true);
   const n=updateFutureChecklists(materializePeer(hub).event,newChecklist(DEFAULT_CHECKLIST.roles));const before=hub;
   hub=capturePeer(hub,backup(n));
   expect(expandPeerDelta(before,buildPeerDelta(before,hub))).toEqual(hub);
   const got=planPeer(hub,b,{},A,A);
   expect(got.backup.event.matches[0].checklist).toEqual(t);expect(got.backup.event.matches[1].checklist).toEqual(n.roleChecklist);
   expect(got.backup.event.roleChecklist).toEqual(n.roleChecklist);
   const stale=materializePeer(c).event;setCrewCheck(stale.matches[1],"controls","base-9",true);c=capturePeer(c,backup(stale));
   expect(()=>planPeer(hub,c,{},A,A)).toThrow(/Checklist changed/);
 });
});

it("can revise untouched future battery-only Electrical templates without treating derived rollups as work",()=>{
 const roles=editableChecklist().roles;roles.electrical=[];
 const first=newChecklist(roles);
 const desk=normalizeDesk({matches:[{id:"q1",label:"Q1"},snapshotChecklist({id:"q2",label:"Q2"},first)],roleChecklist:first});
 expect(desk.matches[1].checks[1]).toBe(true);
 const second=newChecklist(editableChecklist().roles);
 const revised=updateFutureChecklists(desk,second);
 expect(revised.matches[1].checklist.version).toBe(second.version);
 expect(revised.matches[0].checklist).toBeUndefined();
});
