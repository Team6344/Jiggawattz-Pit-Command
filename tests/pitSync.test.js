import { describe,it,expect,beforeEach } from "vitest";
import { emptyPeer,capturePeer,planPeer,materializePeer,installPitSyncApi,validatePeer } from "../src/core/pitSync.js";
import { installBackupApi } from "../src/cards/builtin/eventDeskCard.js";
const A="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",B="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const backup=(matches=[],notes={},name="")=>({format:"team6344-pitcommand-v1",event:{name,matches},notes:{version:2,tasks:[],batteries:[],parts:[],checkins:[],...notes}});
const match=(id="q3",label="Q3",overrides={})=>({id,label,time:"11:30",alliance:"red",partners:"254",opponents:"",checks:[false,false,false,false,false],signedBy:"",finished:false,signedAt:"",...overrides});
const battery=(id,label,status="ready")=>({id,label,voltage:"12.5",cycles:"0",status,flagged:false});
const task=(id,task)=>({id,task,component:"",partId:null,status:"pending",flagged:false});
const peers=(data)=>{
  let a=capturePeer(emptyPeer(A),data),b=emptyPeer(B);
  a=planPeer(a,b).state;b=planPeer(b,a).state;return [a,b];
};
describe("offline two-way pit sync",()=>{
 it("seeds an empty peer and preserves records, rank and readiness",()=>{
   const data=backup([match("q3"),match("q12","Q12")],{batteries:[battery("b1","Doc Brown")]}, "Test day");
   const [a,b]=peers(data);
   expect(materializePeer(a)).toEqual(data);
   expect(materializePeer(b)).toEqual(data);
   expect(a.records).toEqual(b.records);
 });
 it("merges different offline records and converges in both directions",()=>{
   let [a,b]=peers(backup([match()],{batteries:[battery("b1","Doc Brown")]}));
   a=capturePeer(a,backup([match()],{batteries:[battery("b1","Doc Brown","charging")]}));
   b=capturePeer(b,backup([match()],{batteries:[battery("b1","Doc Brown")],tasks:[task("r1","Repair intake")]}));
   const ab=planPeer(a,b),ba=planPeer(b,a);
   expect(ab.state.records).toEqual(ba.state.records);
   expect(ab.backup.notes.batteries[0].status).toBe("charging");
   expect(ab.backup.notes.tasks[0].task).toBe("Repair intake");
   expect(ab.localChanges).toBe(1);
   expect(ba.localChanges).toBe(1);
 });
 it("preserves tombstones and refuses deletion versus concurrent modification without resolution",()=>{
   let [a,b]=peers(backup([],{batteries:[battery("b1","Doc Brown")]}));
   a=capturePeer(a,backup());
   expect(planPeer(b,a).backup.notes.batteries).toEqual([]);
   b=capturePeer(b,backup([],{batteries:[battery("b1","Doc Brown","dead")]}));
   expect(planPeer(a,b).conflicts[0].key).toBe("batteries:b1");
   const x=planPeer(a,b,{"batteries:b1":B},A),y=planPeer(b,a,{"batteries:b1":B},A);
   expect(x.backup.notes.batteries[0].status).toBe("dead");
   expect(x.state.records).toEqual(y.state.records);
 });
 it("never combines disjoint match checks into a false sign-off",()=>{
   let [a,b]=peers(backup([match()]));
   a=capturePeer(a,backup([match("q3","Q3",{checks:[true,true,true,true,true],signedBy:"A",signedAt:"2026-12-23"})]));
   b=capturePeer(b,backup([match("q3","Q3",{checks:[false,true,false,false,false]})]));
   expect(planPeer(a,b).conflicts).toHaveLength(1);
   const result=planPeer(a,b,{"match:q3":A},A);
   expect(result.backup.event.matches[0].signedBy).toBe("");
   expect(result.backup.event.matches[0].checks).toEqual([true,true,true,true,true]);
   expect(planPeer(b,result.state).backup.event.matches[0].signedBy).toBe("");
 });
 it("recovers from one-sided application when the connection drops",()=>{
   let [a,b]=peers(backup([match()]));
   a=capturePeer(a,backup([match()],{tasks:[task("a","Check wiring")]}));
   b=capturePeer(b,backup([match()],{tasks:[task("b","Check wheels")]}));
   const partial=planPeer(a,b).state;
   const recovered=planPeer(b,partial);
   expect(recovered.conflicts).toEqual([]);
   expect(recovered.state.records).toEqual(partial.records);
   expect(recovered.backup.notes.tasks).toHaveLength(2);
 });
 it("rejects independent duplicate match labels rather than guessing identity",()=>{
   const a=capturePeer(emptyPeer(A),backup([match("a","Q3")]));
   const b=capturePeer(emptyPeer(B),backup([match("b","Q3")]));
   expect(()=>planPeer(a,b)).toThrow(/Duplicate match Q3/);
 });
 it("rejects invalid remote data, same-device sync and malformed revision counters",()=>{
   const a=capturePeer(emptyPeer(A),backup([match()]));
   expect(()=>planPeer(a,a)).toThrow(/same tablet/);
   const b=capturePeer(emptyPeer(B),backup([match()]));
   b.records["match:q3"].clock[B]=-3;
   expect(()=>validatePeer(b)).toThrow(/revision counter/);
 });
 it("tracks a new edit after a successful merge, not stale remote revisions",()=>{
   let [a,b]=peers(backup([],{batteries:[battery("b1","Doc Brown")]}));
   a=capturePeer(a,backup([],{batteries:[battery("b1","Doc Brown","charging")]}));
   b=planPeer(b,a).state;
   b=capturePeer(b,backup([],{batteries:[battery("b1","Doc Brown","ready")]}));
   const result=planPeer(a,b);
   expect(result.conflicts).toHaveLength(0);
   expect(result.backup.notes.batteries[0].status).toBe("ready");
 });
});
describe("durable local sync API",()=>{
 beforeEach(()=>{localStorage.clear();installBackupApi();installPitSyncApi();});
 it("applies a merge and refuses changes made after snapshot",()=>{
   window.PitCommandRestore(backup([match()]));
   const local=window.PitCommandPeerCapture().value;
   const remote=capturePeer(emptyPeer(B),backup([],{tasks:[task("r1","Repair intake")]}));
   const plan=window.PitCommandPeerPlan(local,remote,{},local.deviceId);
   expect(plan.ok).toBe(true);
   expect(window.PitCommandPeerApply(local,plan.value.state).ok).toBe(true);
   expect(window.PitCommandBackup().notes.tasks[0].task).toBe("Repair intake");
   expect(window.PitCommandPeerCapture().value.records).toEqual(plan.value.state.records);
   window.PitCommandRestore(backup([match()],{tasks:[task("r2","Newer local edit")]}));
   expect(window.PitCommandPeerApply(local,plan.value.state).ok).toBe(false);
   expect(window.PitCommandBackup().notes.tasks[0].id).toBe("r2");
 });
 it("replays a durable pending merge before exposing the app",()=>{
   const local=window.PitCommandPeerCapture().value;
   const remote=capturePeer(emptyPeer(B),backup([match()],{batteries:[battery("b1","Marty")]}));
   const proposed=planPeer(local,remote).state;
   localStorage.setItem("pitCommand.peerPending.v1",JSON.stringify(proposed));
   installPitSyncApi();
   expect(window.PitCommandBackup().notes.batteries[0].label).toBe("Marty");
   expect(localStorage.getItem("pitCommand.peerPending.v1")).toBeNull();
 });
});
