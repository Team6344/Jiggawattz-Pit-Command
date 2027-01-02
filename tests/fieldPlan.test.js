// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
import {beforeEach,expect,it} from "vitest";
import {allianceTeams,emptyFieldPlan,normalizeFieldPlan,quantizePoint,reducePath,FIELD_PLAN_POINTS,robotFootprintPixels,REBUILT_FIELD_ID,rotateRobotHeading,normalizeStations,stationAnchors,emptyRobots,OPPONENT_PATH_POINTS} from "../src/data/fieldPlan.js";
import {getFieldMatchState,saveMatchFieldPlan,installBackupApi,normalizeDesk,saveMatchStations,matchesFromTba} from "../src/cards/builtin/eventDeskCard.js";
import {emptyPeer,capturePeer,planPeer,materializePeer} from "../src/core/pitSync.js";
import {signCrew,crewRoleSigned,crewReady} from "../src/core/pitRoles.js";
const field={id:"wpilib:2026-rebuilt-test",title:"Practice field"};
const H="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",EC="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const match=()=>normalizeDesk({matches:[{id:"q1",label:"Q1",partners:"254, 1678",checks:Array(11).fill(true)}]}).matches[0];
const plan=()=>{const p=emptyFieldPlan(field,allianceTeams(match(),6344));p.robots[0].start=[100,800];p.robots[0].path=[[100,800],[200,300],[600,500]];p.robots[1].start=[150,300];return p;};
const notes={version:2,tasks:[],batteries:[],parts:[],checkins:[]};
const backup=m=>({format:"team6344-pitcommand-v3",event:{name:"Practice",matches:[m]},notes});
beforeEach(()=>{localStorage.clear();localStorage.setItem("pitCrewRole","drive");installBackupApi();});
it("normalizes three robots and bounds normalized path data across display sizes",()=>{
  expect(allianceTeams(match(),6344)).toEqual(["6344","254","1678"]);
  expect(quantizePoint(100,50,{left:0,top:0,width:200,height:100})).toEqual([500,500]);
  expect(quantizePoint(350,300,{left:100,top:100,width:500,height:400})).toEqual([500,500]);
  expect(quantizePoint(-5,200,{left:0,top:0,width:100,height:100})).toEqual([0,1000]);
  const points=Array.from({length:400},(_,i)=>[i, i%2?100:200]);
  const reduced=reducePath(points);
  expect(reduced.length).toBeLessThanOrEqual(FIELD_PLAN_POINTS);expect(reduced[0]).toEqual(points[0]);expect(reduced.at(-1)).toEqual(points.at(-1));
  expect(normalizeFieldPlan(plan())).toEqual(plan());
  expect(normalizeFieldPlan(emptyFieldPlan(field,["6344","254","1678"]))).toBeUndefined();
});
it("saves the current plan and clears only Drive confirmations/signature; history survives next match",()=>{
  const m=match();
  m.battery={id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};
  for(const r of ["mechanical","electrical","controls","drive"])expect(signCrew(m,"all",r,r,{junction:true}).ok).toBe(true);
  expect(crewReady(m)).toBe(true);
  window.PitCommandRestore({...backup(m),event:{name:"Practice",matches:[m,{id:"q2",label:"Q2"}]}});
  expect(saveMatchFieldPlan("q1",null,plan()).ok).toBe(true);
  const after=getFieldMatchState().current;
  expect(after.fieldPlan).toEqual(plan());
  expect(after.checks[5]).toBe(false);expect(after.checks[6]).toBe(false);
  expect(crewReady(after)).toBe(false);
  for(const r of ["mechanical","electrical","controls"])expect(crewRoleSigned(after,r)).toBe(true);
  expect(saveMatchFieldPlan("q1",null,plan()).ok).toBe(false); // stale plan
  expect(saveMatchFieldPlan("q2",null,plan()).ok).toBe(false); // stale match
  const b=window.PitCommandBackup();expect(b.format).toBe("team6344-pitcommand-v7");
  b.event.matches[0].finished=true;expect(window.PitCommandRestore(b)).toBe(true);
  expect(getFieldMatchState().current.id).toBe("q2");
  expect(getFieldMatchState().current.fieldPlan).toBeUndefined();
  expect(getFieldMatchState().history[0].fieldPlan).toEqual(plan());
  expect(saveMatchFieldPlan("q1",plan(),null).ok).toBe(false);
  localStorage.setItem("pitCrewRole","mechanical");expect(saveMatchFieldPlan("q2",null,plan()).ok).toBe(false);
});
it("synchronizes field plan in Drive partition independently of Electrical, and detects concurrent different plans",()=>{
  const initial=match();initial.crew={};
  const hub=capturePeer(emptyPeer(H),backup(initial));
  const ec=planPeer(emptyPeer(EC),hub).state;
  const a=materializePeer(hub).event.matches[0],b=materializePeer(ec).event.matches[0];
  a.fieldPlan=plan();a.checks[5]=false;a.checks[6]=false;
  b.battery={id:"doc",label:"Doc",startVoltage:"12.8",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};
  const aa=capturePeer(hub,backup(a)),bb=capturePeer(ec,backup(b));
  const merged=planPeer(aa,bb);
  expect(merged.conflicts).toEqual([]);
  expect(merged.backup.event.matches[0]).toMatchObject({fieldPlan:plan(),battery:{id:"doc",startVoltage:"12.8"}});
  b.fieldPlan=plan();b.fieldPlan.robots[0].start=[400,400];
  const conflict=planPeer(aa,capturePeer(ec,backup(b)));
  expect(conflict.conflicts.map(c=>c.key)).toContain("match:q1/drive");
});
it("keeps maximum sketches across a 250-match queue within existing peer size limit",()=>{
  const m=match();const p=plan();
  for(const r of p.robots)r.path=Array.from({length:FIELD_PLAN_POINTS},(_,i)=>[i*20,999-i*20]);
  p.opponents=emptyRobots(["118","2056","1323"]);
  for(const r of [...p.robots,...p.opponents]){r.start=[999,999];r.heading=345;}
  for(const r of p.opponents)r.path=Array.from({length:OPPONENT_PATH_POINTS},(_,i)=>[999-i,999-i*2]);
  m.stations={blue:["254","6344","1678"],red:["118","2056","1323"]};
  const matches=Array.from({length:250},(_,i)=>({...m,id:"q"+i,label:"Q"+i,fieldPlan:p,finished:i!==249}));
  const peer=capturePeer(emptyPeer(H),{format:"team6344-pitcommand-v3",event:{name:"Practice",matches},notes});
  expect(materializePeer(peer).event.matches.length).toBe(250);
});


it("scales 24-inch robot squares to the actual field corners and remains proportional when resized",()=>{
  const original=robotFootprintPixels(REBUILT_FIELD_ID,4196,2035);
  expect(original.calibrated).toBe(true);
  expect(original.width).toBeCloseTo(3697*2/54.269,10);
  expect(original.height).toBeCloseTo(1796*2/26.474,10);
  const displayed=robotFootprintPixels(REBUILT_FIELD_ID,1920,931);
  expect(displayed.width).toBeCloseTo(original.width*1920/4196,10);
  expect(displayed.height).toBeCloseTo(original.height*931/2035,10);
  expect(displayed.width/displayed.height).toBeCloseTo(1,2);
  const small=robotFootprintPixels(REBUILT_FIELD_ID,960,465.5);
  expect(small.width).toBeCloseTo(displayed.width/2,10);
  expect(small.height).toBeCloseTo(displayed.height/2,10);
  expect(robotFootprintPixels("sha256:custom",800,400)).toMatchObject({calibrated:false});
  expect(robotFootprintPixels("sha256:custom",800,400).width).toEqual(robotFootprintPixels("sha256:custom",800,400).height);
});


it("rotates individual robots in both directions, wraps heading and preserves it in sync/backup",()=>{
  const p=plan(),r=p.robots[0];
  expect(rotateRobotHeading(r,-15)).toBe(true);expect(r.heading).toBe(345);
  expect(rotateRobotHeading(r,30)).toBe(true);expect(r.heading).toBe(15);
  expect(rotateRobotHeading(p.robots[2],15)).toBe(false);
  expect(normalizeFieldPlan(p).robots[0].heading).toBe(15);
  const m=match();m.fieldPlan=p;
  const peer=capturePeer(emptyPeer(H),backup(m));
  expect(materializePeer(peer).event.matches[0].fieldPlan.robots[0].heading).toBe(15);
  expect(rotateRobotHeading(r,-15)).toBe(true);expect(r.heading).toBeUndefined();
});

it("retains true TBA driver station order and leaves manual schedule unknown",()=>{
  const stations={red:["118","2056","1323"],blue:["254","6344","1678"]};
  const m=matchesFromTba([{key:"test_qm1",comp_level:"qm",match_number:1,alliances:{red:{team_keys:stations.red.map(t=>"frc"+t)},blue:{team_keys:stations.blue.map(t=>"frc"+t)}}}])[0];
  expect(m.stations).toEqual(stations);expect(m.partners).toBe("254, 1678");
  expect(normalizeDesk({matches:[{...m,stations:undefined}]}).matches[0].stations).toBeUndefined();
  expect(normalizeStations({red:["frc118","118",""],blue:[]})).toBeUndefined();
  expect(stationAnchors(REBUILT_FIELD_ID).map(a=>a.color+a.number)).toEqual(["blue1","blue2","blue3","red1","red2","red3"]);
  expect(stationAnchors("custom")).toEqual([]);
});
it("permits only current Drive/Admin station edits, rejects stale, duplicate and foreign teams, and retains finished lineup",()=>{
  const m={...match(),alliance:"blue",opponents:"118, 2056, 1323"};
  const lineup={blue:["254","6344","1678"],red:["118","2056","1323"]};
  m.battery={id:"b1",label:"Doc",startVoltage:"12.7",endVoltage:"",assignedAt:"2026-12-27T10:00:00Z",returnedAt:""};
  for(const r of ["mechanical","electrical","controls","drive"])expect(signCrew(m,"all",r,r,{junction:true}).ok).toBe(true);
  window.PitCommandRestore(backup(m));
  expect(saveMatchStations("q1",null,{...lineup,blue:["6344","6344","1678"]}).ok).toBe(false);
  expect(saveMatchStations("q1",null,{...lineup,blue:["9999","6344","1678"]}).ok).toBe(false);
  expect(saveMatchStations("q2",null,lineup).ok).toBe(false);
  localStorage.setItem("pitCrewRole","mechanical");expect(saveMatchStations("q1",null,lineup).ok).toBe(false);
  localStorage.setItem("pitCrewRole","drive");expect(saveMatchStations("q1",null,lineup).ok).toBe(true);
  expect(saveMatchStations("q1",null,lineup).ok).toBe(false);
  const cur=getFieldMatchState().current;
  expect(cur.stations).toEqual(lineup);expect(cur.crew.drive).toBeUndefined();
  for(const r of ["mechanical","electrical","controls"])expect(crewRoleSigned(cur,r)).toBe(true);
  const b=window.PitCommandBackup();b.event.matches[0].finished=true;expect(window.PitCommandRestore(b)).toBe(true);
  expect(getFieldMatchState().history[0].stations).toEqual(lineup);
});
it("normalizes opponent-only sketches and syncs all six robot marks, headings and station order",()=>{
  const m={...match(),alliance:"blue",opponents:"118, 2056, 1323",stations:{red:["118","2056","1323"],blue:["254","6344","1678"]}};
  const p=emptyFieldPlan(field,allianceTeams(m,6344),"blue");
  p.opponents=emptyRobots(["118","2056","1323"]);p.opponents[0].start=[900,900];p.opponents[0].heading=345;
  p.opponents[0].path=Array.from({length:48},(_,i)=>[999-i*2,999-i*3]);
  const normalized=normalizeFieldPlan(p);expect(normalized.opponents[0].path).toHaveLength(OPPONENT_PATH_POINTS);
  expect(normalized.robots[0].start).toBeNull();
  m.fieldPlan=normalized;
  const peer=capturePeer(emptyPeer(H),{...backup(m),format:"team6344-pitcommand-v5"});
  const merged=planPeer(emptyPeer(EC),peer);
  expect(merged.backup.event.matches[0]).toMatchObject({stations:m.stations,fieldPlan:normalized});
});
