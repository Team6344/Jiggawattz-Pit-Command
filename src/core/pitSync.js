// SPDX-License-Identifier: GPL-3.0-only
// Team 6344, 2026-12-23. Offline record-level synchronization with causal clocks.
// No wall-clock ordering or automatic last-writer-wins for competing edits.
import { readJson, writeJson, removeKey, readString, pitRevision } from "./storage.js";
import { SECTIONS, normalizeItem, batteryNameKey } from "../data/pitNotes.js";
import { normalizeDesk } from "../cards/builtin/eventDeskCard.js";

const FORMAT="team6344-peer-v1";
const STATE="pitCommand.peerState.v1", PENDING="pitCommand.peerPending.v1";
const MAX_RECORDS=8000, MAX_CHARS=350000;
const DEVICE=/^[a-f0-9-]{36}$/;
const GROUPS=["match",...SECTIONS];
const canonical=(v)=>JSON.stringify(v,(_key,value)=>value&&typeof value==="object"&&!Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
const eq=(a,b)=>canonical(a)===canonical(b);
const clone=(x)=>structuredClone(x);
const fail=(message)=>{throw Error(message)};
const keyOf=(group,id)=>group+":"+id;
const groupOf=(key)=>key.split(":")[0];
const sortText=(a,b)=>a<b?-1:a>b?1:0;
const sortedKeys=(o)=>Object.keys(o).sort(sortText);
function checkedId(id) {
  if(typeof id!=="string" || !id.trim() || id.length>120)fail("Invalid record ID");
  return id;
}
function object(x) { return x && typeof x==="object" && !Array.isArray(x); }
function mergeClock(a,b) {
  const out={};
  for(const id of [...new Set([...Object.keys(a),...Object.keys(b)])].sort(sortText))out[id]=Math.max(a[id]||0,b[id]||0);
  return out;
}
function tick(clock,device) {
  const next={...clock,[device]:(clock[device]||0)+1};
  return mergeClock(next,{});
}
function compare(a,b) {
  const keys=new Set([...Object.keys(a),...Object.keys(b)]);
  let greater=false,less=false;
  for(const k of keys) {greater ||= (a[k]||0)>(b[k]||0);less ||= (a[k]||0)<(b[k]||0);}
  return greater&&less?"concurrent":greater?"ahead":less?"behind":"same";
}
function normalizeValue(key,value) {
  if(value===null)return null;
  if(!object(value))fail("Invalid record data");
  if(key==="event") {
    if(typeof value.name!=="string"||value.name.length>120)fail("Invalid event name");
    return {name:value.name};
  }
  const g=groupOf(key), id=key.slice(g.length+1);
  checkedId(id);
  if(!GROUPS.includes(g)||value.id!==id)fail("Unexpected record identifier");
  const normalized=g==="match"?normalizeDesk({matches:[value]}).matches[0]:normalizeItem(g,value);
  if(!normalized)fail("Invalid match");
  for(const v of Object.values(normalized))if(typeof v==="string"&&v.length>4096)fail("Record text exceeds sync limit");
  return normalized;
}
export function emptyPeer(deviceId=crypto.randomUUID()) {
  if(!DEVICE.test(deviceId))fail("Invalid tablet identifier");
  return {format:FORMAT,deviceId,records:{}};
}
export function validatePeer(state) {
  if(!object(state)||state.format!==FORMAT||!DEVICE.test(state.deviceId)||!object(state.records))fail("Incompatible tablet sync data");
  if(JSON.stringify(state).length>MAX_CHARS)fail("Sync data too large; use a local backup instead");
  const keys=sortedKeys(state.records);
  if(keys.length>MAX_RECORDS)fail("Too many sync records");
  const records={};
  for(const key of keys) {
    const r=state.records[key];
    if(key!=="event"&&(!GROUPS.includes(groupOf(key))||!key.includes(":")))fail("Unknown record type");
    if(key!=="event")checkedId(key.slice(key.indexOf(":")+1));
    if(!object(r)||!Number.isSafeInteger(r.rank)||r.rank<0||!object(r.clock))fail("Invalid sync record");
    const clock={};
    const devices=sortedKeys(r.clock);
    if(!devices.length||devices.length>16)fail("Invalid revision history");
    for(const d of devices) {
      const n=r.clock[d];if(!DEVICE.test(d)||!Number.isSafeInteger(n)||n<1||n>=Number.MAX_SAFE_INTEGER)fail("Invalid revision counter");
      clock[d]=n;
    }
    const value=normalizeValue(key,r.value);
    if(!eq(value,r.value))fail("Invalid or noncanonical sync data");
    records[key]={rank:r.rank,clock,value};
  }
  return {format:FORMAT,deviceId:state.deviceId,records};
}
function backupEntries(backup) {
  if(backup?.format!=="team6344-pitcommand-v1"||!Array.isArray(backup.event?.matches)||!object(backup.notes))fail("Invalid local records");
  const out=new Map();
  out.set("event",{rank:0,value:{name:backup.event.name||""}});
  for(const g of GROUPS) {
    const items=g==="match"?backup.event.matches:backup.notes[g];
    if(!Array.isArray(items)||items.length>(g==="match"?250:1000))fail("Too many live records");
    items.forEach((v,rank)=>{
      const key=keyOf(g,checkedId(v.id));
      if(out.has(key))fail("Duplicate record identifier");
      out.set(key,{rank,value:normalizeValue(key,v)});
    });
  }
  return out;
}
// Capture only real local edits. Rank is stable across deletions and app reloads.
export function capturePeer(previous,backup) {
  const state=validatePeer(previous), device=state.deviceId, records=clone(state.records);
  const current=backupEntries(backup);
  const nextRank={};
  for(const [key,r] of Object.entries(records))nextRank[groupOf(key)]=Math.max(nextRank[groupOf(key)]||0,r.rank+1);
  for(const [key,r] of current) {
    const prior=records[key];
    if(!prior&&key==="event"&&!r.value.name)continue; // blank virgin tablet isn't an edit
    if(prior&&eq(prior.value,r.value))continue;
    const group=groupOf(key),rank=prior?.rank??Math.max(r.rank,nextRank[group]||0);
    nextRank[group]=Math.max(nextRank[group]||0,rank+1);
    records[key]={rank,clock:tick(prior?.clock||{},device),value:r.value};
  }
  for(const key of Object.keys(records))if(!current.has(key)&&records[key].value!==null)
    records[key]={...records[key],clock:tick(records[key].clock,device),value:null};
  return validatePeer({format:FORMAT,deviceId:device,records});
}
function describe(key,r) {
  if(r.value===null)return "Deleted record";
  const v=r.value;
  if(key==="event")return "Event: "+v.name;
  const g=groupOf(key);
  if(g==="match")return `${v.label} · ${v.time||"TBD"} · ${v.alliance||"unassigned"}\n${v.checks.filter(Boolean).length}/${v.checks.length} checked · ${v.signedBy?"Signed by "+v.signedBy:"Unsigned"} · ${v.finished?"Complete":"Upcoming"}\nPartners: ${v.partners||"TBD"} | Opponents: ${v.opponents||"TBD"}${v.battery?" · Battery: "+v.battery.label+" "+v.battery.startVoltage+"→"+(v.battery.endVoltage||"?")+" V":""}`;
  if(g==="batteries")return `${v.label||"Unnamed battery"} · ${v.voltage||"?"} V${v.nextStartVoltage ? " · Next start "+v.nextStartVoltage+" V" : ""} · ${v.cycles} cycles · ${v.status}${v.flagged?" · Flagged":""}`;
  if(g==="parts")return `${v.name||"Unnamed part"} · Qty ${v.quantity} · Min ${v.minStock}${v.flagged?" · Flagged":""}`;
  if(g==="tasks")return `${v.task||"Unnamed task"} · ${v.component||"No component"} · ${v.status}${v.flagged?" · Flagged":""}`;
  return `${v.task||"Unnamed check-in"} · ${v.assignedTo||"Unassigned"} · ${v.completed?"Complete":"Pending"}${v.flagged?" · Flagged":""}`;
}
export function materializePeer(state) {
  const v=validatePeer(state);
  const byGroup=(g)=>Object.entries(v.records).filter(([k,r])=>groupOf(k)===g&&r.value!==null)
    .sort(([k1,r1],[k2,r2])=>r1.rank-r2.rank||sortText(k1,k2)).map(([,r])=>clone(r.value));
  const matches=byGroup("match");
  if(matches.length>250)fail("Too many matches to merge");
  const labels=new Set(),assigned=new Set(),assignedNames=new Set();
  for(const m of matches){
    const label=m.label.trim().toLowerCase();
    if(labels.has(label))fail("Duplicate match "+m.label+" on the two tablets. Keep only one matching record before syncing.");
    labels.add(label);
    if(m.battery&&!m.battery.endVoltage){
      if(assigned.has(m.battery.id)||assignedNames.has(batteryNameKey(m.battery.label)))fail("Battery "+m.battery.label+" is assigned to multiple unreturned matches. Correct one assignment before syncing.");
      assigned.add(m.battery.id);assignedNames.add(batteryNameKey(m.battery.label));
    }
  }
  const notes={version:2};
  for(const g of SECTIONS){notes[g]=byGroup(g);if(notes[g].length>1000)fail("Too many "+g+" to merge");}
  return {format:"team6344-pitcommand-v1",event:{name:v.records.event?.value?.name||"",matches},notes};
}
// Both devices run the same merge. Concurrent differing records require an
// explicit choice; for match conflicts, any surviving upcoming sign-off clears.
export function planPeer(local,remote,choices={},resolver=local.deviceId) {
  const a=validatePeer(local),b=validatePeer(remote);
  if(a.deviceId===b.deviceId)fail("This is the same tablet");
  if(resolver!==a.deviceId&&resolver!==b.deviceId)fail("Unknown sync coordinator");
  if(!object(choices))fail("Invalid conflict choices");
  const records={},conflicts=[],resolved=[];
  for(const key of [...new Set([...Object.keys(a.records),...Object.keys(b.records)])].sort(sortText)){
    const x=a.records[key],y=b.records[key];
    if(!x||!y){records[key]=clone(x||y);continue;}
    const relation=compare(x.clock,y.clock);
    if(relation==="ahead"){records[key]=clone(x);continue;}
    if(relation==="behind"){records[key]=clone(y);continue;}
    const clock=mergeClock(x.clock,y.clock),rank=Math.min(x.rank,y.rank);
    if(eq(x.value,y.value)){records[key]={rank,clock,value:clone(x.value)};continue;}
    const pick=Object.hasOwn(choices,key)?choices[key]:null;
    if(pick!==a.deviceId&&pick!==b.deviceId){
      conflicts.push({key,local:describe(key,x),remote:describe(key,y)});
      continue;
    }
    let v=clone(pick===a.deviceId?x.value:y.value);
    if(groupOf(key)==="match"&&v&&!v.finished){v.signedBy="";v.signedAt="";}
    records[key]={rank,clock:tick(clock,resolver),value:v};
    resolved.push({key,chosen:describe(key,records[key])});
  }
  if(conflicts.length)return {conflicts,resolved};
  const state=validatePeer({format:FORMAT,deviceId:a.deviceId,records});
  const backup=materializePeer(state);
  const changed=(p)=>Object.keys(records).filter(k=>!eq(records[k].value,p.records[k]?.value??null)).length;
  return {conflicts:[],resolved,state,backup,localChanges:changed(a),remoteChanges:changed(b)};
}
function liveBackup(){const data=window.PitCommandBackup();return {format:data.format,event:data.event,notes:data.notes};}
function saveState(state) {
  if(!writeJson(STATE,state))fail("Unable to save sync history; storage may be full");
}
function getState() {
  const saved=readJson(STATE,null);
  if(!saved&&readString(STATE)!==null)fail("Sync history is unreadable");
  return saved?validatePeer(saved):emptyPeer();
}
function finishJournal(pending) {
  const state=validatePeer(pending),backup=materializePeer(state);
  if(!window.PitCommandRestore(backup)||!eq(liveBackup(),backup))fail("Could not save synced records; retry after freeing storage");
  saveState(state);removeKey(PENDING);
  if(readString(PENDING)!==null)fail("Sync recovery journal could not be cleared");
  return true;
}
function recoverJournal(){
  const existing=readJson(PENDING,null);
  if(existing)finishJournal(existing);
  else if(readString(PENDING)!==null)fail("Unfinished sync history is unreadable");
}
function safe(fn){return (...args)=>{try{return {ok:true,value:fn(...args)}}catch(e){return {ok:false,error:e.message||"Sync failed"}}};}
export function installPitSyncApi(){
  // Recover an interrupted storage transaction before the dashboard renders.
  try {recoverJournal();}catch(e){
    // Do not expose editable, potentially partial state until the transaction
    // can be completed. Freeing storage and reloading can recover it.
    const warning=document.createElement("div");
    warning.style.cssText="position:fixed;inset:0;background:#101324;color:white;padding:24px;z-index:2147483647;font:18px/1.5 system-ui";
    const text=document.createElement("p");text.textContent="Pit sync recovery is incomplete. Do not edit records. "+e.message+"; free storage if needed, then reopen JiggaGrid.";
    const reload=document.createElement("button");reload.textContent="Retry recovery";reload.onclick=()=>window.location.reload();
    warning.append(text,reload);document.body.append(warning);return false;
  }
  window.PitCommandPeerCapture=safe(()=>{
    recoverJournal();
    const state=capturePeer(getState(),liveBackup());saveState(state);return state;
  });
  window.PitCommandPeerPlan=safe((local,remote,choices,resolver)=>planPeer(local,remote,choices,resolver));
  window.PitCommandPeerApply=safe((expected,proposed)=>{
    recoverJournal();
    const current=capturePeer(getState(),liveBackup());
    if(!eq(current,validatePeer(expected)))fail("Local records changed during sync. Please try again.");
    const next=validatePeer(proposed);
    if(next.deviceId!==current.deviceId)fail("Wrong tablet sync result");
    materializePeer(next);
    if(!writeJson(PENDING,next))fail("Not enough free storage to safely apply sync");
    return finishJournal(next);
  });
  // Only the native shell calls these functions. No JavascriptInterface or
  // new privileged web bridge is introduced.
  const editing=()=>Boolean(document.activeElement?.matches("input:not([type=checkbox]),textarea,select,[contenteditable=true]"));
  window.PitCommandPeerInfo=safe(()=>({revision:pitRevision(),editing:editing()}));
  window.PitCommandPeerApplyLive=safe((expected,proposed,background)=>{
    if(background&&editing())fail("Local entry in progress; retry when finished");
    const before=liveBackup();
    const next=materializePeer(proposed);
    const changed=!eq(before,next);
    const previousPointer=document.body.style.pointerEvents;
    if(changed)document.body.style.pointerEvents="none";
    const answer=window.PitCommandPeerApply(expected,proposed);
    if(!answer.ok){
      if(readString(PENDING)!==null)window.setTimeout(()=>window.location.reload(),0);
      else document.body.style.pointerEvents=previousPointer;
      fail(answer.error);
    }
    if(!changed)document.body.style.pointerEvents=previousPointer;
    // Native reloads the dashboard immediately if visible data changed; until
    // then block taps so stale card closures cannot overwrite the merge.
    return {revision:pitRevision(),dataChanged:changed};
  });
  return true;
}
