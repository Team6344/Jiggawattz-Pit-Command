// SPDX-License-Identifier: GPL-3.0-only
// Team 6344, 2026-12-23. Offline record-level synchronization with causal clocks.
// No wall-clock ordering or automatic last-writer-wins for competing edits.
import { readJson, writeJson, removeKey, readString, pitRevision } from "./storage.js";
import { SECTIONS, normalizeItem, batteryNameKey } from "../data/pitNotes.js";
import {INVENTORY_SECTIONS,sectionLimit as inventorySectionLimit,validateInventory} from "../data/inventoryRecords.js";
import {BATTERY_HEALTH_SECTIONS,healthSectionLimit,validateBatteryHealth,healthAllowsCompetition} from "../data/batteryHealthRecords.js";
import { LEGACY_CHECK_COUNT, CHECK_LABELS, MATCH_PARTS, matchParts, combineMatchParts } from "./pitRoles.js";
import { refreshCommittedPitData } from "./pitRefresh.js";
import {normalizeChecklist} from "./roleChecklists.js";
import { normalizeDesk } from "../cards/builtin/eventDeskCard.js";

const FORMAT="team6344-peer-v2";
const STATE="pitCommand.peerState.v2", PENDING="pitCommand.peerPending.v2";
const MAX_RECORDS=8000, MAX_CHARS=900000;
const DEVICE=/^[a-f0-9-]{36}$/;
const GROUPS=["match",...SECTIONS];
const OPTIONAL_SECTIONS=[...INVENTORY_SECTIONS,...BATTERY_HEALTH_SECTIONS];
const sectionLimit=g=>BATTERY_HEALTH_SECTIONS.includes(g)?healthSectionLimit(g):inventorySectionLimit(g);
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
    return {name:value.name,...(value.roleChecklist?{roleChecklist:normalizeChecklist(value.roleChecklist)}:{})};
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
function validateClock(raw){
  if(!object(raw))fail("Invalid revision history");
  const clocks={},devices=sortedKeys(raw);
  if(!devices.length||devices.length>16)fail("Invalid revision history");
  for(const d of devices){const n=raw[d];if(!DEVICE.test(d)||!Number.isSafeInteger(n)||n<1||n>=Number.MAX_SAFE_INTEGER)fail("Invalid revision counter");clocks[d]=n;}
  return clocks;
}
function partClocks(previous,value,device){
  const next=matchParts(value),before=previous?.value?matchParts(previous.value):null;
  return Object.fromEntries(MATCH_PARTS.map(part=>{
    const old=previous?.parts?.[part]||previous?.clock||{};
    return [part,before&&eq(before[part],next[part])?old:tick(old,device)];
  }));
}
function mergedPartClocks(x,y){
  return Object.fromEntries(MATCH_PARTS.map(part=>[part,mergeClock(x.parts?.[part]||x.clock,y.parts?.[part]||y.clock)]));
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
    const clock=validateClock(r.clock);
    const value=normalizeValue(key,r.value);
    if(!eq(value,r.value)){
      // Upgrade previously persisted five-check records without changing
      // identity, rank, causal clocks, tombstones or completion history.
      // The OLD record must be canonical under the exact old checklist.
      const legacy=groupOf(key)==="match"&&Array.isArray(r.value?.checks)&&r.value.checks.length===LEGACY_CHECK_COUNT;
      const previousRollups=groupOf(key)==="match"&&r.value?.checks?.length===CHECK_LABELS.length&&eq(normalizeDesk({matches:[r.value]},{legacyRollups:true,legacyBattery:true}).matches[0],r.value);
      if(!previousRollups&&(!legacy||!eq(normalizeDesk({matches:[r.value]},{legacyChecks:true,legacyBattery:true}).matches[0],r.value)))fail("Invalid or noncanonical sync data");
    }
    const parts=groupOf(key)==="match"&&value!==null?Object.fromEntries(MATCH_PARTS.map(part=>{
      const c=validateClock(r.parts?.[part]);
      for(const [d,n] of Object.entries(c))if(n>(clock[d]||0))fail("Invalid match role revision");
      return [part,c];
    })):undefined;
    records[key]={rank:r.rank,clock,value,...(parts?{parts}:{})};

  }
  return {format:FORMAT,deviceId:state.deviceId,records};
}
// Transport-only delta. It reconstructs the complete validated causal snapshot;
 // record values (including tombstones), vector clocks and role clocks remain intact.
 export function buildPeerDelta(previous,current) {
   const base=validatePeer(previous), next=validatePeer(current);
   if(base.deviceId!==next.deviceId)fail("Snapshot baseline tablet changed");
   const changed={}, removed=[];
   for(const [key,record] of Object.entries(next.records))
     if(!Object.hasOwn(base.records,key)||!eq(base.records[key],record))changed[key]=record;
   for(const key of Object.keys(base.records))if(!Object.hasOwn(next.records,key))removed.push(key);
   return {format:FORMAT,deviceId:next.deviceId,changed,removed};
 }
 export function expandPeerDelta(previous,delta) {
   const base=validatePeer(previous);
   if(!object(delta)||delta.format!==FORMAT||delta.deviceId!==base.deviceId||!object(delta.changed)||!Array.isArray(delta.removed))fail("Invalid delta baseline");
   if(Object.keys(delta.changed).length+delta.removed.length>MAX_RECORDS*2)fail("Too many delta records");
   const records=clone(base.records);
   const seen=new Set();
   for(const key of delta.removed){
     if(typeof key!=="string"||seen.has(key)||!Object.hasOwn(records,key)||Object.hasOwn(delta.changed,key))fail("Invalid removed key");
     seen.add(key);delete records[key];
   }
   for(const [key,record] of Object.entries(delta.changed)){
     // validatePeer rejects unknown types and invalid identifiers/causal clocks.
     Object.defineProperty(records,key,{value:record,writable:true,enumerable:true,configurable:true});
   }
   return validatePeer({format:FORMAT,deviceId:base.deviceId,records});
 }
function backupEntries(backup) {
  if(!["team6344-pitcommand-v1","team6344-pitcommand-v2","team6344-pitcommand-v3","team6344-pitcommand-v4","team6344-pitcommand-v5","team6344-pitcommand-v6","team6344-pitcommand-v7"].includes(backup?.format)||!Array.isArray(backup.event?.matches)||!object(backup.notes))fail("Invalid local records");
  if(["team6344-pitcommand-v6","team6344-pitcommand-v7"].includes(backup.format)&&INVENTORY_SECTIONS.some(g=>!Array.isArray(backup.notes[g])))fail("Inventory data missing from backup");
  if(backup.format==="team6344-pitcommand-v7"&&BATTERY_HEALTH_SECTIONS.some(g=>!Array.isArray(backup.notes[g])))fail("Battery health data missing from backup");
  validateInventory(backup.notes);validateBatteryHealth(backup.notes);
  const out=new Map();
  out.set("event",{rank:0,value:{name:backup.event.name||"",...(backup.event.roleChecklist?{roleChecklist:normalizeChecklist(backup.event.roleChecklist)}:{})}});
  for(const g of GROUPS) {
    const items=g==="match"?backup.event.matches:(backup.notes[g]??(OPTIONAL_SECTIONS.includes(g)?[]:undefined));
    if(!Array.isArray(items)||items.length>(g==="match"?250:sectionLimit(g)))fail("Too many live records");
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
    records[key]={rank,clock:tick(prior?.clock||{},device),value:r.value,...(group==="match"?{parts:partClocks(prior,r.value,device)}:{})};
  }
  for(const key of Object.keys(records))if(!current.has(key)&&records[key].value!==null)
    records[key]={rank:records[key].rank,clock:tick(records[key].clock,device),value:null};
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
  if(g==="inventory")return `Inventory: ${v.name} · ${v.sku||"No part number"} · ${v.location||"No location"} · minimum ${v.minimum}`;
  if(g==="batteryHealth")return `Battery health: ${v.id} · ${v.designation}${v.retirementReason?" · "+v.retirementReason:""}`;
  if(g==="batteryTests")return `Battery Beak: ${v.label} · ${v.resistanceMohm} mΩ · ${v.result} · ${v.at}`;
  if(g==="stockMoves")return `Stock movement: ${v.kind} ${v.delta} · ${v.at} · ${v.match||"No match"} · ${v.note||""}`;
  if(g==="tasks")return `${v.task||"Unnamed task"} · ${v.component||"No component"} · ${v.status}${v.flagged?" · Flagged":""}`;
  return `${v.task||"Unnamed programming change"} · ${v.assignedTo||"Unassigned"} · ${v.completed?"Complete":"Pending"}${v.flagged?" · Flagged":""}`;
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
  for(const g of SECTIONS){notes[g]=byGroup(g);if(notes[g].length>sectionLimit(g))fail("Too many "+g+" to merge");}
  validateInventory(notes);validateBatteryHealth(notes);
  // A stale offline assignment must never silently re-enable a quarantined
  // or retired pack. Preserve the local records; reconcile that pack first.
  for(const m of matches)if(m.battery&&!m.battery.endVoltage&&!healthAllowsCompetition(notes,m.battery.id))fail("Battery "+m.battery.label+" is no longer eligible for competition and has an unreturned assignment on "+m.label+". Return or release it on the source tablet before syncing.");
  return {format:"team6344-pitcommand-v7",event:{name:v.records.event?.value?.name||"",matches,...(v.records.event?.value?.roleChecklist?{roleChecklist:v.records.event.value.roleChecklist}:{})},notes};
}
// Merge independent role sections, never using wall-clock order. Same-role
// concurrent differences remain human-reviewed. Final approval is derived
// from the exact three role-signature tokens and battery start assignment.
function describePart(part,value){
  if(part==="schedule")return value.label+" · "+(value.time||"TBD")+" · "+(value.alliance||"Unassigned")+" · "+(value.finished?"Complete":"Upcoming");
  if(part==="mode")return value.crew?"Role-based checks":"Admin single sign-off";
  const checked=value.checks.filter(Boolean).length+"/"+value.checks.length;
  const sign=value.signature?"Signed by "+value.signature.by+" ("+value.signature.at+")":value.signedBy?"Signed by "+value.signedBy:"Unsigned";
  const battery=value.battery?" · Battery "+value.battery.label+" "+value.battery.startVoltage+"→"+(value.battery.endVoltage||"?")+" V":"";
  const plan=value.fieldPlan?" · Field sketch: "+[...value.fieldPlan.robots,...(value.fieldPlan.opponents||[])].filter(r=>r.start||r.path.length).map(r=>(r.team||"Partner")+" ("+(r.start?"start":"no start")+", "+r.path.length+" path points)").join("; "):"";
  return checked+" checked · "+sign+battery+plan;
}
function mergeCrewMatch(key,x,y,a,b,choices,resolver,rank,clock,conflicts,resolved){
  const xp=matchParts(x.value),yp=matchParts(y.value),out={},parts={};
  const before=conflicts.length;
  for(const part of MATCH_PARTS){
    const cx=x.parts[part],cy=y.parts[part],relation=compare(cx,cy);
    if(relation==="ahead"){out[part]=clone(xp[part]);parts[part]=cx;continue;}
    if(relation==="behind"){out[part]=clone(yp[part]);parts[part]=cy;continue;}
    const common=mergeClock(cx,cy);
    if(eq(xp[part],yp[part])){out[part]=clone(xp[part]);parts[part]=common;continue;}
    const pkey=key+"/"+part,pick=Object.hasOwn(choices,pkey)?choices[pkey]:null;
    const label=x.value.label+" · "+part+"\n";
    if(pick!==a.deviceId&&pick!==b.deviceId){
      conflicts.push({key:pkey,local:label+describePart(part,xp[part]),remote:label+describePart(part,yp[part])});continue;
    }
    out[part]=clone(pick===a.deviceId?xp[part]:yp[part]);
    // Manual resolution of a role does not certify that role. Require
    // fresh initials; other non-conflicting roles stay untouched.
    if(["mechanical","electrical","controls","drive"].includes(part)){
      out[part].signature=null;
      if(part==="drive"){out[part].signedBy="";out[part].signedAt="";}
    }
    parts[part]=tick(common,resolver);
    resolved.push({key:pkey,chosen:label+describePart(part,out[part])});
  }
  if(conflicts.length!==before)return null;
  const value=normalizeValue(key,combineMatchParts(out));
  // Resolution increments both aggregate and selected section counters.
  let nextClock=clock;
  for(const c of Object.values(parts))nextClock=mergeClock(nextClock,c);
  if(resolved.some(r=>r.key.startsWith(key+"/")))nextClock=tick(nextClock,resolver);
  return {rank,clock:nextClock,value,parts};
}
// Both devices run the same merge. Concurrent differing records require an
// explicit choice; for match conflicts, any surviving upcoming sign-off clears.
export function planPeer(local,remote,choices={},resolver=local.deviceId,hubId="") {
  const a=validatePeer(local),b=validatePeer(remote);
  if(a.deviceId===b.deviceId)fail("This is the same tablet");
  if(resolver!==a.deviceId&&resolver!==b.deviceId)fail("Unknown sync coordinator");
  if(!object(choices))fail("Invalid conflict choices");
  const records={},conflicts=[],resolved=[];
  const hub=hubId===a.deviceId?a:hubId===b.deviceId?b:null;
  const client=hub===a?b:a;
  if(hub){
    const event=hub.records.event?.value?.name||"",old=client.records.event?.value?.name||"";
    const clientMatches=Object.entries(client.records).filter(([k,r])=>groupOf(k)==="match"&&r.value!==null);
    // Do not let a stale Conduit configure an unnamed Junction. An unnamed
    // older client may adopt an event name only when all existing match
    // identities are shared and the schedule is compatible with the Junction.
    const knownSchedule=clientMatches.every(([k,r])=>{const h=hub.records[k];return Boolean(h?.value&&(eq(matchParts(h.value).schedule,matchParts(r.value).schedule)||compare(r.parts.schedule,h.parts.schedule)==="behind"));});
    if(!event&&(old||!knownSchedule))fail("Conflict: Junction event is not configured. Local records are retained; configure the Junction first.");
    if(event&&old!==event&&clientMatches.length&&(old||!knownSchedule))
      fail("Conflict: prior event records retained. Export a backup and review this tablet before changing events.");
    // Catalogue belongs to the Junction. An older conduit may retain a
    // previous catalogue revision, but cannot seed or overwrite definitions.
    for(const [k,r] of Object.entries(client.records)){
      const g=groupOf(k);if(g!=="inventory"&&g!=="batteryHealth")continue;
      const h=hub.records[k];
      // Retired records can never be reverted, including after a hub restore.
      if(g==="batteryHealth"&&(r.value?.designation==="retired"||h?.value?.designation==="retired"))continue;
      if(!h||(!eq(r.value,h.value)&&compare(r.clock,h.clock)!=="behind"))
        fail(g==="inventory"?"Conflict: inventory catalogue differs from the Junction. Keep local records and review on the Junction.":"Conflict: battery health designation differs from the Junction. Review the record on Admin.");
    }
    for(const [k,r] of Object.entries(client.records)){
      if(groupOf(k)!=="match"||!r.value)continue;
      const h=hub.records[k];
      if(!h)fail("Conflict: Conduit has an unmatched local match. Export a backup and review the schedule.");
      if(h.value&&r.parts&&h.parts&&!eq(matchParts(h.value).schedule,matchParts(r.value).schedule)&&compare(r.parts.schedule,h.parts.schedule)!=="behind")
        fail("Conflict: local Conduit schedule edits retained. Review with the Junction.");
    }
  }
  for(const key of [...new Set([...Object.keys(a.records),...Object.keys(b.records)])].sort(sortText)){
    const x=a.records[key],y=b.records[key];
    if(key==="event"&&hub?.records.event?.value?.name&&(!x||!y||!eq(x.value,y.value))){
      const h=hub.records.event,other=client.records.event;
      records[key]={rank:0,value:clone(h.value),clock:tick(mergeClock(h.clock,other?.clock||{}),hub.deviceId)};continue;
    }
    if(groupOf(key)==="batteryHealth"&&x&&y){
      const xRet=x.value?.designation==="retired",yRet=y.value?.designation==="retired";
      if(xRet!==yRet){
        const retired=xRet?x:y,common=mergeClock(x.clock,y.clock);
        records[key]={rank:Math.min(x.rank,y.rank),value:clone(retired.value),clock:tick(common,resolver)};continue;
      }
    }
    if(!x||!y){records[key]=clone(x||y);continue;}
    if(groupOf(key)==="match"&&x.value&&y.value&&!eq(x.value.checklist||null,y.value.checklist||null)){
      if(!hub)fail("Checklist version differs. Reconnect to the owning Junction before changing checks.");
      const h=hub.records[key],c=client.records[key];
      const compatible=h?.value&&c?.value&&compare(c.parts.schedule,h.parts.schedule)==="behind"&&MATCH_PARTS.every(p=>["behind","same"].includes(compare(c.parts[p],h.parts[p])));
      if(!compatible)fail("Checklist changed while this Conduit was offline. Pending records retained; review with the Junction.");
      records[key]=clone(h);continue;
    }
    const relation=compare(x.clock,y.clock);
    if(relation==="ahead"){records[key]=clone(x);continue;}
    if(relation==="behind"){records[key]=clone(y);continue;}
    const clock=mergeClock(x.clock,y.clock),rank=Math.min(x.rank,y.rank);
    if(groupOf(key)==="match"&&x.value&&y.value&&(x.value.crew||y.value.crew)){
      const merged=mergeCrewMatch(key,x,y,a,b,choices,resolver,rank,clock,conflicts,resolved);
      if(merged)records[key]=merged;continue;
    }
    if(eq(x.value,y.value)){
      records[key]={rank,clock,value:clone(x.value),...(groupOf(key)==="match"&&x.value?{parts:mergedPartClocks(x,y)}:{})};
      continue;
    }
    const pick=Object.hasOwn(choices,key)?choices[key]:null;
    if(pick!==a.deviceId&&pick!==b.deviceId){
      conflicts.push({key,local:describe(key,x),remote:describe(key,y)});
      continue;
    }
    let v=clone(pick===a.deviceId?x.value:y.value);
    if(groupOf(key)==="match"&&v&&!v.finished){v.signedBy="";v.signedAt="";if(v.crew)delete v.crew.drive;}
    const nextClock=tick(clock,resolver);
    const value=normalizeValue(key,v);
    records[key]={rank,clock:nextClock,value,...(groupOf(key)==="match"&&value?{parts:Object.fromEntries(MATCH_PARTS.map(part=>[part,nextClock]))}:{})};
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
  if(!window.PitCommandRestore(backup,{silentNotes:true})||!eq(liveBackup(),backup))fail("Could not save synced records; retry after freeing storage");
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
  window.PitCommandPeerDelta=safe(buildPeerDelta);
  window.PitCommandPeerExpand=safe(expandPeerDelta);
  window.PitCommandPeerPlan=safe((local,remote,choices,resolver,hubId)=>planPeer(local,remote,choices,resolver,hubId));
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
  const editing=()=>Boolean(document.querySelector('.health-dialog[open],.inventory-dialog[open],.desk-complete-dialog[open],.desk-role-dialog[open],.field-station-dialog[open],.event-desk [aria-label="Match number"],.battery-roster-form,.field-planning-drawing')||document.activeElement?.matches("input:not([type=checkbox]):not(.inventory-search):not(.health-search),textarea,select:not(.inventory-filter):not(.health-filter),[contenteditable=true]"));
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
    // The transaction is durable. Refresh only affected mounted cards while
    // taps are blocked, so stale closures cannot overwrite the committed data.
    // Full-screen field/CAD panels, WebView, clock, and app header stay mounted.
    if(changed){
      try{
        refreshCommittedPitData({event:!eq(before.event,next.event),sections:SECTIONS.filter(k=>!eq(before.notes[k],next.notes[k]))});
      }catch{
        // A refresh failure must never leave editable stale controls. Native
        // performs a recovery reload only in this exceptional case.
        return {revision:pitRevision(),dataChanged:true,reloadRequired:true};
      }
    }
    document.body.style.pointerEvents=previousPointer;
    return {revision:pitRevision(),dataChanged:changed,reloadRequired:false};
  });
  return true;
}
