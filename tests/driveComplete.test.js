// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
import {beforeEach,afterEach,expect,it,vi} from "vitest";
import {setAppClock} from "../src/core/junctionTime.js";
import {loadRole,signCrew,ROLE_IDS} from "../src/core/pitRoles.js";
import {createEventDeskCard,installBackupApi} from "../src/cards/builtin/eventDeskCard.js";
import {emptyPeer,capturePeer,planPeer,installPitSyncApi} from "../src/core/pitSync.js";
const HUB="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",EC="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const raw=(end="")=>{const b=({format:"team6344-pitcommand-v2",event:{name:"Practice",matches:[
  {id:"q1",label:"Q1",checks:Array(11).fill(true),crew:{},battery:{id:"doc",label:"Doc",startVoltage:"12.8",endVoltage:end,assignedAt:"2026-12-27T10:00:00Z",returnedAt:end?"2026-12-27T10:10:00Z":""}},
  {id:"q2",label:"Q2"}]},notes:{version:2,tasks:[],batteries:[{id:"doc",label:"Doc",voltage:end||"12.8",status:end?"charging":"ready",cycles:"0",flagged:false}],parts:[],checkins:[]}});
  for(const role of ROLE_IDS)signCrew(b.event.matches[0],"all",role,role,{junction:true,token:role,now:new Date("2026-12-27T10:00:00Z")});
 return b;};
let el;
beforeEach(()=>{localStorage.clear();setAppClock({source:"junction"});localStorage.setItem("pitCrewRole","drive");installBackupApi();window.PitCommandRestore(raw());el=document.createElement("div");document.body.append(el);createEventDeskCard().render(el);});
afterEach(()=>{el.remove();setAppClock({source:"local"});document.body.style.pointerEvents="";vi.restoreAllMocks();});
const click=name=>[...el.querySelectorAll("button")].find(b=>b.textContent===name).click();
it("uses the newly merged ending reading even if the current button still holds the pre-sync match snapshot",()=>{
  expect(loadRole()).toBe("drive");
  const hub=capturePeer(emptyPeer(HUB),window.PitCommandBackup());
  let electrical=planPeer(emptyPeer(EC),hub).state;
  electrical=capturePeer(electrical,raw("12.1"));
  const merged=planPeer(hub,electrical);expect(merged.conflicts).toEqual([]);
  expect(merged.backup.event.matches[0].battery.endVoltage).toBe("12.1");
  window.PitCommandRestore(merged.backup); // Storage updates before the WebView redraw.
  expect(el.querySelector(".desk-battery-summary").textContent).toContain("Ending reading pending");
  const nativeConfirm=vi.spyOn(window,"confirm").mockImplementation(()=>{throw Error("Native confirmation not supported");});
  click("Match complete → next");
  expect(el.querySelector(".desk-battery-summary").textContent).toContain("Ending reading saved");
  expect(el.querySelector(".desk-complete-dialog[open]")).not.toBeNull();
  click("Cancel");expect(window.PitCommandBackup().event.matches[0].finished).toBe(false);
  click("Match complete → next");click("Complete & next match");
  expect(window.PitCommandBackup().event.matches[0]).toMatchObject({finished:true,battery:{endVoltage:"12.1"}});
  expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");expect(nativeConfirm).not.toHaveBeenCalled();
});
it("advances after final approval without ending voltage and reserves the old pack",()=>{
  click("Match complete → next");
  expect(el.querySelector(".desk-complete-dialog").textContent).toContain("pack stays reserved");
  click("Complete & next match");
  expect(window.PitCommandBackup().event.matches[0]).toMatchObject({finished:true,battery:{endVoltage:""}});
  expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");
});
it("refuses Drive advancement without valid final approval",()=>{
  const b=raw();delete b.event.matches[0].crew.drive;
  window.PitCommandRestore(b);click("Match complete → next");
  expect(el.querySelector(".event-desk > .desk-message").textContent).toContain("final Drive Team sign-off");
  expect(window.PitCommandBackup().event.matches[0].finished).toBe(false);
});
it("does not let a Conduit acting as Drive complete the match",()=>{
  window.PitCommandRestore(raw("12.1"));setAppClock({source:"waiting"});
  click("Match complete → next");expect(el.querySelector(".event-desk > .desk-message").textContent).toContain("Central Junction");
  expect(window.PitCommandBackup().event.matches[0].finished).toBe(false);
});
it("defers background merge during explicit completion confirmation and rechecks before advancing",()=>{
  window.PitCommandRestore(raw("12.1"));click("Match complete → next");installPitSyncApi();
  expect(window.PitCommandPeerInfo().value.editing).toBe(true);
  // If readiness is revoked during confirmation, do not advance.
  const changed=raw();delete changed.event.matches[0].crew.drive;
  window.PitCommandRestore(changed);click("Complete & next match");
  expect(window.PitCommandBackup().event.matches[0].finished).toBe(false);
  expect(el.querySelector(".event-desk > .desk-message").textContent).toContain("final Drive Team sign-off");
});

it("updates the Drive ending reading in place immediately after remote commit",()=>{
  installPitSyncApi();
  const hub=window.PitCommandPeerCapture().value;
  let electrical=planPeer(emptyPeer(EC),hub).state;
  electrical=capturePeer(electrical,raw("12.1"));
  const merged=planPeer(hub,electrical);expect(merged.conflicts).toEqual([]);
  const deskRoot=el.querySelector(".event-desk");
  const header=document.createElement("header"),panel=document.createElement("section");
  document.body.append(header,panel);panel.className="crew-fullscreen crew-fullscreen-field";
  try{
    expect(window.PitCommandPeerApplyLive(hub,merged.state,true).value).toMatchObject({dataChanged:true,reloadRequired:false});
    expect(el.querySelector(".event-desk")).toBe(deskRoot);
    expect(el.querySelector(".desk-battery-summary").textContent).toContain("Ending reading saved");
    expect(header.isConnected&&panel.isConnected).toBe(true);
    expect(document.body.style.pointerEvents).toBe("");
    click("Match complete → next");click("Complete & next match");
    expect(el.querySelector(".desk-current h2").textContent).toBe("Q2");
  }finally{header.remove();panel.remove();}
});
