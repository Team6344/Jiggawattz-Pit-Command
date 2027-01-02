// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// These tests reproduce the manual's examples from saved records, not physical Bluetooth.
import {it,expect} from "vitest";
import {emptyPeer,capturePeer,planPeer,materializePeer} from "../src/core/pitSync.js";
const CJ="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const EC=["bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb","cccccccc-cccc-4ccc-cccc-cccccccccccc","dddddddd-dddd-4ddd-dddd-dddddddddddd"];
const pack={id:"demo",label:"Demo pack",voltage:"12.8",cycles:"0",status:"unverified",flagged:false};
const match=(id,label)=>({id,label,time:"11:00",alliance:"red",checks:Array(11).fill(false),signedBy:"",finished:false,signedAt:""});
const data=(name,matches,notes={})=>({format:"team6344-pitcommand-v7",event:{name,matches},notes:{tasks:[],parts:[],checkins:[],batteries:[pack],inventory:[],stockMoves:[],batteryHealth:[],batteryTests:[],...notes}});
const sync=(a,b,choices={})=>planPeer(a,b,choices,a.deviceId,CJ);
it("the documented same-record conflict pauses, EC chooses the verified Charging record, CJ sees that choice; third tablets converge",()=>{
 let cj=capturePeer(emptyPeer(CJ),data("Practice",[match("q1","Q1")]));
 let [elec,mech,prog]=EC.map(id=>sync(emptyPeer(id),cj).state);
 cj=capturePeer(cj,data("Practice",[match("q1","Q1")],{batteries:[{...pack,status:"ready"}]}));
 elec=capturePeer(elec,data("Practice",[match("q1","Q1")],{batteries:[{...pack,status:"charging",voltage:"12.6"}]}));
 expect(sync(elec,cj).conflicts.map(x=>x.key)).toEqual(["batteries:demo"]);
 const chosen={"batteries:demo":elec.deviceId};
 const proposal=sync(elec,cj,chosen);
 expect(proposal.backup.notes.batteries[0].status).toBe("charging");
 const approved=planPeer(cj,elec,chosen,elec.deviceId,CJ);
 expect(approved.backup.notes.batteries).toEqual(proposal.backup.notes.batteries);
 cj=approved.state;elec=proposal.state;mech=sync(mech,cj).state;prog=sync(prog,cj).state;
 for(const x of [elec,mech,prog,cj])expect(materializePeer(x).notes.batteries[0]).toMatchObject({status:"charging",voltage:"12.6"});
});
it("the documented old-event removal while still on the old event synchronizes zero matches to all ECs before naming/importing the new event",()=>{
 let cj=capturePeer(emptyPeer(CJ),data("Practice",[match("old-q1","Q1"),match("old-q2","Q2")]));
 let clients=EC.map(id=>sync(emptyPeer(id),cj).state);
 const stale=clients[0];
 cj=capturePeer(cj,data("Practice",[]));
 for(let i=0;i<clients.length;i++){
  const result=sync(clients[i],cj);
  expect(result.conflicts).toHaveLength(0);
  clients[i]=result.state;expect(materializePeer(clients[i]).event.matches).toEqual([]);
 }
 cj=capturePeer(cj,data("Competition",[match("new-q1","Q1")]));
 for(const client of clients){
  const result=sync(client,cj);expect(result.conflicts).toHaveLength(0);
  expect(result.backup.event.name).toBe("Competition");
  expect(result.backup.event.matches.map(m=>m.id)).toEqual(["new-q1"]);
 }
 expect(()=>sync(stale,cj)).toThrow(/prior event records retained/i);
});
