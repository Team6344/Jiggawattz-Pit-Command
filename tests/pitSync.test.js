import { describe,it,expect,beforeEach } from "vitest";
import { emptyPeer,capturePeer,planPeer,materializePeer,installPitSyncApi,validatePeer,buildPeerDelta,expandPeerDelta } from "../src/core/pitSync.js";
import { registerPitRefresh } from "../src/core/pitRefresh.js";
import { crewBasis,crewRoleSigned,crewReady } from "../src/core/pitRoles.js";
import { normalizeDesk,installBackupApi } from "../src/cards/builtin/eventDeskCard.js";
const A="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",B="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const backup=(matches=[],notes={},name="")=>({format:"team6344-pitcommand-v5",event:{name,matches},notes:{version:2,tasks:[],batteries:[],parts:[],checkins:[],...notes}});
const match=(id="q3",label="Q3",overrides={})=>({id,label,time:"11:30",alliance:"red",partners:"254",opponents:"",checks:Array(11).fill(false),signedBy:"",finished:false,signedAt:"",...overrides});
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
   const upgraded={...data,format:"team6344-pitcommand-v7",notes:{...data.notes,inventory:[],stockMoves:[],batteryHealth:[],batteryTests:[]}};
   expect(materializePeer(a)).toEqual(upgraded);
   expect(materializePeer(b)).toEqual(upgraded);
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
   a=capturePeer(a,backup([match("q3","Q3",{checks:Array(11).fill(true),signedBy:"A",signedAt:"2026-12-23"})]));
   b=capturePeer(b,backup([match("q3","Q3",{checks:[false,true,false,false,false]})]));
   expect(planPeer(a,b).conflicts).toHaveLength(1);
   const result=planPeer(a,b,{"match:q3":A},A);
   expect(result.backup.event.matches[0].signedBy).toBe("");
   expect(result.backup.event.matches[0].checks).toEqual(Array(11).fill(true));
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
   localStorage.setItem("pitCommand.peerPending.v2",JSON.stringify(proposed));
   installPitSyncApi();
   expect(window.PitCommandBackup().notes.batteries[0].label).toBe("Marty");
   expect(localStorage.getItem("pitCommand.peerPending.v2")).toBeNull();
 });
});

describe("hub-and-spoke record convergence",()=>{
  const C="cccccccc-cccc-4ccc-accc-cccccccccccc";
  it("converges independent hub and two spoke edits through consecutive exchanges",()=>{
    let hub=capturePeer(emptyPeer(A),backup([match()],{batteries:[battery("b1","Doc Brown")]}));
    let b=planPeer(emptyPeer(B),hub).state,c=planPeer(emptyPeer(C),hub).state;
    hub=planPeer(hub,b).state;hub=planPeer(hub,c).state;
    hub=capturePeer(hub,backup([match("q3","Q3",{time:"11:45"})],{batteries:[battery("b1","Doc Brown")]}));
    b=capturePeer(b,backup([match()],{batteries:[battery("b1","Doc Brown","charging")]}));
    c=capturePeer(c,backup([match()],{batteries:[battery("b1","Doc Brown")],tasks:[task("repair","Intake repair")]}));
    let p=planPeer(hub,b);hub=p.state;b=planPeer(b,hub).state;
    p=planPeer(hub,c);hub=p.state;c=planPeer(c,hub).state;
    b=planPeer(b,hub).state;hub=planPeer(hub,b).state;
    c=planPeer(c,hub).state;
    expect(hub.records).toEqual(b.records);expect(hub.records).toEqual(c.records);
    const result=materializePeer(hub);
    expect(result.event.matches[0].time).toBe("11:45");
    expect(result.notes.batteries[0].status).toBe("charging");
    expect(result.notes.tasks[0].task).toBe("Intake repair");
  });
  it("propagates a deletion through the hub without a stale third tablet resurrecting it",()=>{
    let hub=capturePeer(emptyPeer(A),backup([],{batteries:[battery("b1","Marty")]}));
    let b=planPeer(emptyPeer(B),hub).state,c=planPeer(emptyPeer(C),hub).state;
    b=capturePeer(b,backup());hub=planPeer(hub,b).state;c=planPeer(c,hub).state;
    expect(materializePeer(c).notes.batteries).toEqual([]);
    expect(planPeer(hub,c).state.records["batteries:b1"].value).toBeNull();
  });
  it("preserves causal conflict when two spokes edit the same match independently",()=>{
    let hub=capturePeer(emptyPeer(A),backup([match()]));
    let b=planPeer(emptyPeer(B),hub).state,c=planPeer(emptyPeer(C),hub).state;
    b=capturePeer(b,backup([match("q3","Q3",{time:"11:45"})]));
    c=capturePeer(c,backup([match("q3","Q3",{checks:[true,true,true,true,true],signedBy:"C"})]));
    hub=planPeer(hub,b).state;
    expect(planPeer(hub,c).conflicts).toHaveLength(1);
    hub=planPeer(hub,c,{"match:q3":C},C).state;
    expect(materializePeer(hub).event.matches[0].signedBy).toBe("");
    expect(planPeer(c,hub).conflicts).toEqual([]);
  });
});

describe("foreground auto sync API",()=>{
 beforeEach(()=>{localStorage.clear();document.body.style.pointerEvents="";installBackupApi();installPitSyncApi();});
 it("changes local revision only for saved record changes",async()=>{
   const {writeJson}=await import("../src/core/storage.js");
   const initial=window.PitCommandPeerInfo().value.revision;
   writeJson("unrelated-settings",{foo:true});expect(window.PitCommandPeerInfo().value.revision).toBe(initial);
   window.PitCommandRestore(backup([match()]));
   const rev=window.PitCommandPeerInfo().value.revision;
   expect(rev).not.toBe(initial);
   window.PitCommandRestore(backup([match()]));
   expect(window.PitCommandPeerInfo().value.revision).toBe(rev);
   window.PitCommandRestore(backup([match("q3","Q3",{time:"12:00"})]));
   expect(window.PitCommandPeerInfo().value.revision).not.toBe(rev);
 });
 it("defers a background merge during text entry and returns the revision of applied data",()=>{
   window.PitCommandRestore(backup([match()]));
   const local=window.PitCommandPeerCapture().value;
   const remote=capturePeer(emptyPeer(B),backup([],{tasks:[task("t1","Repair intake")]}));
   const plan=planPeer(local,remote);
   const input=document.createElement("input");document.body.append(input);input.focus();
   expect(window.PitCommandPeerInfo().value.editing).toBe(true);
   expect(window.PitCommandPeerApplyLive(local,plan.state,true).ok).toBe(false);
   expect(window.PitCommandBackup().notes.tasks).toHaveLength(0);
   input.blur();input.remove();
   const applied=window.PitCommandPeerApplyLive(local,plan.state,true);
   expect(applied.ok).toBe(true);
   expect(applied.value.dataChanged).toBe(true);
   expect(applied.value.revision).toBe(window.PitCommandPeerInfo().value.revision);
   expect(window.PitCommandBackup().notes.tasks[0].task).toBe("Repair intake");
   expect(document.body.style.pointerEvents).toBe("");
   expect(applied.value.reloadRequired).toBe(false);
   const next=window.PitCommandPeerCapture().value;
   expect(window.PitCommandPeerApplyLive(next,next,true).value.dataChanged).toBe(false);
 });
});

describe("committed UI refresh",()=>{
 beforeEach(()=>{localStorage.clear();document.body.replaceChildren();document.body.style.pointerEvents="";installBackupApi();installPitSyncApi();});
 it("refreshes once, only after successful merge, and preserves unchanged views",()=>{
   window.PitCommandRestore(backup([match()]));
   const local=window.PitCommandPeerCapture().value;
   const remote=capturePeer(emptyPeer(B),backup([],{tasks:[task("t1","Repair intake")]}));
   const proposed=planPeer(local,remote).state;
   const element=document.createElement("div");document.body.append(element);
   const seen=[];registerPitRefresh(element,changes=>seen.push({changes,pointer:document.body.style.pointerEvents,committed:window.PitCommandBackup().notes.tasks[0]?.task,journal:localStorage.getItem("pitCommand.peerPending.v2")}));
   expect(window.PitCommandPeerApplyLive(local,proposed,true).value).toMatchObject({dataChanged:true,reloadRequired:false});
   expect(seen).toEqual([{changes:{event:false,sections:["tasks"]},pointer:"none",committed:"Repair intake",journal:null}]);
   expect(document.body.style.pointerEvents).toBe("");
   const acknowledged=window.PitCommandPeerCapture().value;
   expect(window.PitCommandPeerApplyLive(acknowledged,acknowledged,true).value).toMatchObject({dataChanged:false,reloadRequired:false});
   expect(seen).toHaveLength(1);element.remove();
 });
 it("requests a recovery reload and blocks stale controls if refresh fails",()=>{
   window.PitCommandRestore(backup([match()]));
   const local=window.PitCommandPeerCapture().value;
   const remote=capturePeer(emptyPeer(B),backup([],{tasks:[task("t1","Repair intake")]}));
   const element=document.createElement("div");document.body.append(element);
   registerPitRefresh(element,()=>{throw new Error("paint failed");});
   try{
     const result=window.PitCommandPeerApplyLive(local,planPeer(local,remote).state,true);
     expect(result.value).toMatchObject({dataChanged:true,reloadRequired:true});
     expect(window.PitCommandBackup().notes.tasks[0].task).toBe("Repair intake");
     expect(document.body.style.pointerEvents).toBe("none");
   }finally{element.remove();document.body.style.pointerEvents="";}
 });
});

describe("upgrade five-check peer state to eleven checks",()=>{
 it("validates canonical prior records, retains history/tombstones/clocks and makes new tasks pending",()=>{
   const signature=(role)=>({by:role,at:"2026-12-27T11:00:00Z",token:role+"-old"});
   const original=match("old","Q1",{checks:Array(5).fill(true),crew:Object.fromEntries(["mechanical","electrical","controls","drive"].map(r=>[r,signature(r)]))});
   original.crew.drive.basis=crewBasis(original);
   original.signedBy=original.crew.drive.by;original.signedAt=original.crew.drive.at;
   const finished={...structuredClone(original),id:"done",label:"Q2",finished:true};
   const removed=match("removed","Q3");
   const legacy=normalizeDesk({matches:[original,finished]},{legacyChecks:true,legacyBattery:true}).matches;
   let peer=capturePeer(emptyPeer(A),backup([...legacy,removed]));
   peer=capturePeer(peer,backup(legacy));
   // Recreate exact older persisted wire records with five checks and old signatures.
   for(const m of legacy)peer.records["match:"+m.id].value=m;
   const upgraded=validatePeer(peer);
   for(const key of Object.keys(peer.records)){
     expect(upgraded.records[key].clock).toEqual(peer.records[key].clock);
     expect(upgraded.records[key].parts).toEqual(peer.records[key].parts);
     expect(upgraded.records[key].rank).toEqual(peer.records[key].rank);
   }
   expect(upgraded.records["match:removed"].value).toBeNull();
   const current=upgraded.records["match:old"].value;
   expect(current.checks).toEqual([false,true,false,false,false,false,false,false,false,false,false]);
   expect(current.signedBy).toBe("");
   expect(crewRoleSigned(current,"electrical")).toBe(false);
   expect(crewRoleSigned(current,"mechanical")).toBe(false);
   expect(crewReady(current)).toBe(false);
   expect(upgraded.records["match:done"].value.signedBy).toBe("drive");
   expect(crewReady(upgraded.records["match:done"].value)).toBe(true);
   expect(capturePeer(upgraded,materializePeer(upgraded)).records).toEqual(upgraded.records);
   const malformed=structuredClone(peer);malformed.records["match:old"].value.label=" Q1 ";
   expect(()=>validatePeer(malformed)).toThrow(/noncanonical/);
 });
});


it("migrates canonical pre-rollup eleven-check peers without inventing signatures or altering completed history",()=>{
  const old=match("old","Q1",{checks:[false,true,false,false,false,false,false,true,true,false,false]});
  const historical=match("done","Q2",{finished:true,checks:[true,true,true,true,true,false,false,false,false,false,false],signedBy:"Coach"});
  const peer=capturePeer(emptyPeer(A),backup([old,historical]));
  // Beta 12 allowed bottom tasks and upper checks to differ.
  peer.records["match:old"].value=normalizeDesk({matches:[old]},{legacyRollups:true}).matches[0];
  const upgraded=validatePeer(peer);
  expect(upgraded.records["match:old"].value.checks.slice(0,5)).toEqual([true,true,false,true,false]);
  expect(upgraded.records["match:old"].value.signedBy).toBe("");
  expect(upgraded.records["match:old"].clock).toEqual(peer.records["match:old"].clock);
  expect(upgraded.records["match:done"].value).toEqual(peer.records["match:done"].value);
  expect(capturePeer(upgraded,materializePeer(upgraded)).records).toEqual(upgraded.records);
});

describe("delta-first transport using the actual causal merge",()=>{
 it("reconstructs exact complete snapshots including tombstones and rejects corrupt deltas",()=>{
   const a=capturePeer(emptyPeer(A),backup([],{tasks:[task("a","Original"),task("b","Delete")]}));
   const next=capturePeer(a,backup([],{tasks:[task("a","Updated")]}));
   const delta=buildPeerDelta(a,next);
   expect(Object.keys(delta.changed)).toEqual(["tasks:a","tasks:b"]);
   expect(delta.changed["tasks:b"].value).toBeNull();
   expect(expandPeerDelta(a,JSON.parse(JSON.stringify(delta)))).toEqual(next);
   expect(buildPeerDelta(next,next)).toEqual({format:next.format,deviceId:A,changed:{},removed:[]});
   expect(()=>expandPeerDelta(emptyPeer(B),delta)).toThrow(/baseline/);
   expect(()=>expandPeerDelta(a,{...delta,removed:["missing"]})).toThrow(/removed key/);
   expect(()=>expandPeerDelta(a,{...delta,removed:["tasks:b"]})).toThrow(/removed key/);
   expect(()=>expandPeerDelta(a,{...delta,changed:{"tasks:a":{...delta.changed["tasks:a"],clock:{[A]:-1}}}})).toThrow(/revision/);
   const trimmed={...next,records:{"tasks:a":next.records["tasks:a"]}};
   expect(expandPeerDelta(next,buildPeerDelta(next,trimmed))).toEqual(trimmed);
 });
 it("simulates four tablets, normal edits, full first/reconnect/manual, one-sided commit and conflict; reports synthetic byte savings",()=>{
   const ids=[A,B,"cccccccc-cccc-4ccc-accc-cccccccccccc","dddddddd-dddd-4ddd-addd-dddddddddddd"];
   const original=backup(Array.from({length:40},(_,i)=>match("q"+(i+1),"Q"+(i+1))),{tasks:Array.from({length:40},(_,i)=>task("t"+i,"Inspection "+i)),batteries:[battery("doc","Doc Brown")]});
   let hub=capturePeer(emptyPeer(A),original);
   let spokes=ids.slice(1).map(id=>emptyPeer(id));
   const links=spokes.map(()=>({baseHub:null,baseSpoke:null}));
   // Count framed UTF-8 snapshot envelopes, not RF air time, and show
   // fixed control overhead separately. IDs match actual UUID lengths.
   let oldBytes=0,newBytes=0,extraAck=0,fullCount=0,deltaCount=0;
   const len=frame=>new TextEncoder().encode(JSON.stringify(frame)).length+4;
   const token="00000000-0000-4000-a000-000000000000";
   function transfer(base,next,automatic){
     const full={type:"snapshot",state:next,automatic};
     const negotiated={...full,snapshotId:token};
     oldBytes+=len(full);
     const patch=base&&automatic?{type:"snapshot-delta",snapshotId:token,baseId:token,automatic,delta:buildPeerDelta(base,next)}:null;
     if(patch&&len(patch)<len(negotiated)){deltaCount++;newBytes+=len(patch);return expandPeerDelta(base,JSON.parse(JSON.stringify(patch.delta)));}
     fullCount++;newBytes+=len(negotiated);return JSON.parse(JSON.stringify(next));
   }
   function exchange(i,{manual=false,drop=false,choices={}}={}){
     const localHub=hub,localSpoke=spokes[i],link=links[i];
     const incomingHub=transfer(link.baseHub,localHub,!manual);
     const incomingSpoke=transfer(link.baseSpoke,localSpoke,!manual);
     const plannedHub=planPeer(localHub,incomingSpoke,choices,localSpoke.deviceId);
     const plannedSpoke=planPeer(localSpoke,incomingHub,choices,localSpoke.deviceId);
     if(plannedHub.conflicts.length||plannedSpoke.conflicts.length){link.baseHub=link.baseSpoke=null;return false;}
     spokes[i]=plannedSpoke.state;
     if(drop){link.baseHub=link.baseSpoke=null;return false;} // applied at spoke, no hub durable done/ACK
     hub=plannedHub.state;
     expect(hub.records).toEqual(spokes[i].records);
     link.baseHub=localHub;link.baseSpoke=localSpoke;
     const ack=len({type:"baseline-ack",received:token,sent:token});extraAck+=ack;newBytes+=ack;
     return true;
   }
   for(let i=0;i<3;i++)expect(exchange(i)).toBe(true);
   for(let i=0;i<3;i++)expect(exchange(i)).toBe(true);
   for(let i=0;i<3;i++){const data=materializePeer(spokes[i]);data.notes.tasks.push(task("extra"+i,"Repair "+i));spokes[i]=capturePeer(spokes[i],data);}
   expect(exchange(0)).toBe(true);expect(exchange(1,{drop:true})).toBe(false);
   expect(exchange(1)).toBe(true);expect(exchange(2)).toBe(true);
   const h=materializePeer(hub);h.notes.tasks=h.notes.tasks.filter(x=>x.id!=="t2");hub=capturePeer(hub,h);
   for(let i=0;i<3;i++)expect(exchange(i)).toBe(true);
   for(let i=0;i<3;i++)expect(spokes[i].records["tasks:t2"].value).toBeNull();
   expect(spokes.every(s=>JSON.stringify(s.records)===JSON.stringify(hub.records))).toBe(true);
   const hs=materializePeer(hub);hs.notes.batteries[0].status="charging";hub=capturePeer(hub,hs);
   const ss=materializePeer(spokes[0]);ss.notes.batteries[0].status="dead";spokes[0]=capturePeer(spokes[0],ss);
   expect(exchange(0)).toBe(false);
   expect(exchange(0,{manual:true,choices:{"batteries:doc":B}})).toBe(true);
   for(let i=1;i<3;i++)expect(exchange(i)).toBe(true);
   for(let i=0;i<3;i++)expect(exchange(i)).toBe(true);
   expect(spokes.every(s=>JSON.stringify(s.records)===JSON.stringify(hub.records))).toBe(true);
   expect(materializePeer(hub).notes.batteries[0].status).toBe("dead");
   expect(newBytes).toBeLessThan(oldBytes*.5);expect(deltaCount).toBeGreaterThan(fullCount);
   console.log("Synthetic snapshots + incremental ACK framed bytes:",JSON.stringify({oldBytes,newBytes,extraAck,fullCount,deltaCount,reductionPct:(100*(1-newBytes/oldBytes)).toFixed(1)}));
 });
});

it("accepts old eleven-check wire records without a battery but never counts their current electrical or final approval",()=>{
 const m=match("q1","Q1",{checks:Array(11).fill(true),crew:Object.fromEntries(["mechanical","electrical","controls","drive"].map(role=>[role,{by:role,at:"2026-12-27T11:00:00Z",token:role+"-old"}]))});
 m.crew.drive.basis=crewBasis(m);m.signedBy="drive";m.signedAt=m.crew.drive.at;
 const past={...structuredClone(m),id:"q0",label:"Q0",finished:true};
 const peer=capturePeer(emptyPeer(A),backup([m,past]));
 peer.records["match:q1"].value=normalizeDesk({matches:[m]},{legacyBattery:true}).matches[0];
 const next=validatePeer(peer);
 expect(next.records["match:q1"].clock).toEqual(peer.records["match:q1"].clock);
 expect(next.records["match:q1"].parts).toEqual(peer.records["match:q1"].parts);
 expect(next.records["match:q1"].value.crew).toEqual(m.crew);
 expect(crewRoleSigned(next.records["match:q1"].value,"electrical")).toBe(false);
 expect(crewReady(next.records["match:q1"].value)).toBe(false);
 expect(next.records["match:q1"].value.signedBy).toBe("");
 expect(crewReady(next.records["match:q0"].value)).toBe(true);
 expect(capturePeer(next,materializePeer(next)).records).toEqual(next.records);
});

describe("Junction-owned setup for negotiated Lab peers",()=>{
 it("seeds a fresh Conduit from the authoritative Junction event",()=>{
   const hub=capturePeer(emptyPeer(A),backup([match()],{},"Belleville"));
   const client=emptyPeer(B);
   const a=planPeer(hub,client,{},B,A),b=planPeer(client,hub,{},B,A);
   expect(a.backup.event.name).toBe("Belleville");expect(a.state.records).toEqual(b.state.records);
   expect(b.backup.event.matches[0].label).toBe("Q3");
 });
 it("refuses a stale different event with pending match records in either direction",()=>{
   const hub=capturePeer(emptyPeer(A),backup([match("q9","Q9")],{},"New event"));
   const client=capturePeer(emptyPeer(B),backup([match()],{},"Old event"));
   expect(()=>planPeer(hub,client,{},B,A)).toThrow(/prior event records retained/);
   expect(()=>planPeer(client,hub,{},B,A)).toThrow(/prior event records retained/);
   expect(materializePeer(client).event.name).toBe("Old event");
 });
 it("accepts a stale name only when the Conduit has no live matches",()=>{
   const hub=capturePeer(emptyPeer(A),backup([match()],{},"New event"));
   const client=capturePeer(emptyPeer(B),backup([],{},"Old event"));
   const a=planPeer(hub,client,{},B,A),b=planPeer(client,hub,{},B,A);
   expect(a.state.records).toEqual(b.state.records);expect(b.backup.event.name).toBe("New event");
 });
 it("does not allow a previously configured Conduit to seed an unnamed Junction",()=>{
   const hub=emptyPeer(A),client=capturePeer(emptyPeer(B),backup([match()],{},"Old event"));
   expect(()=>planPeer(hub,client,{},B,A)).toThrow(/Junction event is not configured/);
   expect(()=>planPeer(client,hub,{},B,A)).toThrow(/Junction event is not configured/);
 });
 it("allows an already shared unnamed schedule to adopt the Junction event name",()=>{
   let [hub,client]=peers(backup([match()]));
   hub=capturePeer(hub,backup([match()],{},"Named event"));
   expect(planPeer(client,hub,{},B,A).backup.event.name).toBe("Named event");
 });
 it("fails safely on Conduit-created matches",()=>{
   const hub=capturePeer(emptyPeer(A),backup([match()],{},"Event"));
   const client=capturePeer(emptyPeer(B),backup([match("q9","Q9")],{},"Event"));
   expect(()=>planPeer(hub,client,{},B,A)).toThrow(/unmatched local match/);
 });
 it("allows Junction schedule revision but rejects client-side schedule replacement",()=>{
   let [hub,client]=peers(backup([match()],{},"Event"));
   let next=capturePeer(hub,backup([match("q3","Q3",{time:"12:30"})],{},"Event"));
   expect(planPeer(client,next,{},B,A).backup.event.matches[0].time).toBe("12:30");
   client=capturePeer(client,backup([match("q3","Q3",{time:"09:00"})],{},"Event"));
   expect(()=>planPeer(hub,client,{},B,A)).toThrow(/Conduit schedule edits retained/);
 });
});
