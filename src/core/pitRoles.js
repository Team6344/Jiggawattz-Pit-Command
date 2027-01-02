// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import { readString, writeString } from "./storage.js";
import { appNow } from "./junctionTime.js";
import {roleChecksComplete,rowsFor,checkOwner,syncLegacyFlags,clearCustomRole,normalizeChecklist,normalizeChecklistState} from "./roleChecklists.js";
import { normalizeBatteryLog } from "../data/batteryWorkflow.js";
export const ROLE_EVENT="jiggagrid:pit-role";
export const ROLE_KEY="pitCrewRole";
export const ROLE_IDS=["mechanical","electrical","controls","drive"];
// Existing five indices are immutable for prior backups. New tasks append;
 // each extra belongs to exactly one independently merged role.
export const LEGACY_CHECK_COUNT=5;
export const CHECK_LABELS=[
  "Mechanical inspection","Electrical / battery","Software & controls","Bumpers and inspection","Drive team ready",
  "Starting position","Auton Selected","Bumper Color Checked","Guarding Checked","Drive test","Programming changes"
];
export const ROLES={
  all:{label:"Admin",checks:CHECK_LABELS.map((_,i)=>i),description:"All checks, battery and schedule controls; can sign every role."},
  mechanical:{label:"Mechanical",checks:[0,3,7,8],description:"Mechanical inspection, bumpers, bumper color and guarding."},
  electrical:{label:"Electrical",checks:[1],description:"Electrical checks, battery assignment and measurements."},
  controls:{label:"Programming",checks:[2,9,10],description:"Software, drive test and programming changes reviewed."},
  drive:{label:"Drive Team",checks:[4,5,6],description:"Starting position, autonomous selected and final readiness at Junction."},
};
export const normalizeRole=value=>Object.hasOwn(ROLES,value)?value:"all";
export const loadRole=()=>normalizeRole(readString(ROLE_KEY));
export function saveRole(value){
  const role=normalizeRole(value),changed=loadRole()!==role;
  if(!writeString(ROLE_KEY,role))return false;
  if(changed&&typeof window!=="undefined")window.dispatchEvent(new CustomEvent(ROLE_EVENT,{detail:role}));
  return true;
}
export const ownsCheck=(role,index)=>ROLES[normalizeRole(role)].checks.includes(index);
// Bottom tasks are the source of truth. Keep the original indices on disk
// and on the wire for compatible causal merges, but do not ask for two taps.
export const READINESS_ROLLUPS={0:[8],3:[7],2:[9,10],4:[5,6]};
export const isRollupCheck=index=>Object.hasOwn(READINESS_ROLLUPS,index);
export const ACTUAL_CHECKS=CHECK_LABELS.map((_,i)=>i).filter(i=>!isRollupCheck(i));
export const canEditCheck=(role,index)=>ownsCheck(role,index)&&!isRollupCheck(index);

export function roleSections(role){
  return ({mechanical:["tasks"],electrical:["batteries"],controls:["checkins"],drive:["field"],all:["tasks","batteries","checkins","field"]})[normalizeRole(role)];
}
export const canEditBattery=role=>role==="all"||role==="electrical";
let conduitManaged=false;
export const setConduitManaged=value=>{const next=Boolean(value);if(next===conduitManaged)return;conduitManaged=next;if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent(ROLE_EVENT,{detail:loadRole()}));};
export const isConduitManaged=()=>conduitManaged;
export const canManageMatch=role=>!conduitManaged&&(role==="all"||role==="drive");
const owner=index=>ROLE_IDS.find(role=>ownsCheck(role,index));
// Legacy completed matches are immutable historical evidence. Reconcile
// upcoming records deterministically so previously independent top check
// marks cannot create a second source of truth or invent an approval.
export function applyReadinessRollups(match){
  if(match?.checklist){syncLegacyFlags(match);return false;}
  if(!match||match.finished||match.checks?.length!==CHECK_LABELS.length)return false;
  let changed=false;
  for(const [raw,children] of Object.entries(READINESS_ROLLUPS)){
    const index=Number(raw),done=children.every(i=>Boolean(match.checks[i]));
    if(Boolean(match.checks[index])===done)continue;
    match.checks[index]=done;changed=true;
    if(match.crew)delete match.crew[owner(index)];
  }
  if(changed){match.signedBy="";match.signedAt="";}
  return changed;
}

const text=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
export function normalizeCrew(raw){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return undefined;
  const out={};
  for(const role of ROLE_IDS){
    const sig=raw[role];
    if(!sig||typeof sig!=="object")continue;
    const by=text(sig.by,60),at=text(sig.at,40),token=text(sig.token,80);
    if(!by||!at||!token)continue;
    out[role]={by,at,token,...(role==="drive"?{basis:text(sig.basis,800)}:{})};
  }
  return out;
}
export function ensureCrew(match){
  if(!match.crew){match.crew={};match.signedBy="";match.signedAt="";}
  return match.crew;
}
export function roleChecksDone(match,role){return match?.checklist?roleChecksComplete(match,role):ROLES[role].checks.every(i=>match?.checks?.[i]);}
export function crewBasis(match){
  const sig=match.crew||{};
  return JSON.stringify(["mechanical","electrical","controls"].map(role=>sig[role]?.token||"").concat([match.battery?.id||"",match.battery?.startVoltage||""],match.checklist?[match.checklist.version]:[]));
}
export const hasMeasuredMatchBattery=match=>Boolean(normalizeBatteryLog(match?.battery));
export function crewRoleSigned(match,role,legacy=false,legacyBattery=false){
  const sig=match?.crew?.[role];
  // Legacy completed matches remain historical evidence. New tasks cannot
  // retroactively invalidate them, but every upcoming match needs the full list.
  const required=legacy||match?.finished?ROLES[role].checks.filter(i=>i<LEGACY_CHECK_COUNT):ROLES[role].checks;
  if(!sig||!(match.checklist?roleChecksComplete(match,role):required.every(i=>match.checks?.[i])))return false;
  if(role==="electrical"&&!match.finished&&!legacyBattery&&!hasMeasuredMatchBattery(match))return false;
  if(role==="drive")return preDriveReady(match,legacy,legacyBattery)&&sig.basis===crewBasis(match);
  return true;
}
export const preDriveReady=(match,legacy=false,legacyBattery=false)=>["mechanical","electrical","controls"].every(role=>crewRoleSigned(match,role,legacy,legacyBattery));
// User-facing blockers are derived from the same persisted checks/signatures
// as signCrew. A checked box alone never counts as a role approval.
export function driveApprovalBlockers(match,actingRole,{junction=false}={}){
  const pending=ROLE_IDS.filter(r=>r!=="drive"&&!crewRoleSigned(match,r));
  const own=match?.checklist?rowsFor(match,"drive").filter(c=>!c.checked).map(c=>c.label):ROLES.drive.checks.filter(i=>!isRollupCheck(i)&&!match?.checks?.[i]).map(i=>CHECK_LABELS[i]);
  return [
    ...(pending.length?["Awaiting sign-off: "+pending.map(r=>ROLES[r].label).join(", ")]:[]),
    ...(own.length?["Drive checks pending: "+own.join(", ")]:[]),
    ...(!hasMeasuredMatchBattery(match)?["Electrical must assign a measured battery"]:[]),
    ...(actingRole==="drive"&&!junction?["Final approval must be on the Central Junction tablet"]:[]),
  ];
}
export function crewReady(match,legacy=false,legacyBattery=false){return !!match?.crew&&crewRoleSigned(match,"drive",legacy,legacyBattery);}
export function setCrewCheck(match,role,index,value){
  if(match?.checklist){
    const owner=checkOwner(match,index);
    if(!owner||match.finished||!(role==="all"||role===owner)||match.checklistState[index]===Boolean(value))return false;
    match.checklistState[index]=Boolean(value);delete ensureCrew(match)[owner];match.signedBy="";match.signedAt="";syncLegacyFlags(match);return true;
  }
  if(!canEditCheck(role,index)||match.finished||Boolean(match.checks[index])===Boolean(value))return false;
  match.checks=CHECK_LABELS.map((_,i)=>Boolean(match.checks[i]));
  if(role!=="all"||match.crew){
    const crew=ensureCrew(match);
    delete crew[owner(index)];
    match.signedBy="";match.signedAt="";
  }else {match.signedBy="";match.signedAt="";}
  match.checks[index]=value;
  applyReadinessRollups(match);
  return true;
}
export function invalidateElectrical(match,{preserveChecks=false}={}){
  if(!preserveChecks){clearCustomRole(match,"electrical");match.checks[1]=false;}
  if(match.crew)delete match.crew.electrical;
  match.signedBy="";match.signedAt="";
}
export function signCrew(match,actingRole,role,name,{junction=false,now=appNow(),token=crypto.randomUUID()}={}){
  if(!ROLE_IDS.includes(role)||!(actingRole==="all"||role===actingRole)||match.finished)return {ok:false,message:"This tablet cannot sign that role."};
  if(!roleChecksDone(match,role))return {ok:false,message:"Complete your assigned checks."};
  if((role==="electrical"||role==="drive")&&!hasMeasuredMatchBattery(match))return {ok:false,message:"Electrical must assign a measured battery first."};
  if(role==="drive"&&!junction&&actingRole!=="all")return {ok:false,message:"Final sign-off belongs on the Central Junction tablet."};
  if(role==="drive"&&!preDriveReady(match))return {ok:false,message:"Wait for Mechanical, Electrical and Programming sign-offs."};
  const by=text(name,60);if(!by)return {ok:false,message:"Enter your initials or name."};
  const crew=ensureCrew(match);
  crew[role]={by,at:now.toISOString(),token,...(role==="drive"?{basis:crewBasis(match)}:{})};
  if(role==="drive"){match.signedBy=by;match.signedAt=crew.drive.at;}
  else {match.signedBy="";match.signedAt="";}
  return {ok:true,message:ROLES[role].label+" signed off."};
}
// Each match is partitioned for causal merging; the battery lives with Electrical.
export const MATCH_PARTS=["schedule","mode","mechanical","electrical","controls","drive"];
export function matchParts(m){
  const crew=m.crew||{};
  const custom=role=>m.checklist?{answers:Object.fromEntries(m.checklist.roles[role].map(c=>[c.id,m.checklistState[c.id]]))}:{};
  return {
    schedule:{id:m.id,label:m.label,time:m.time,alliance:m.alliance,partners:m.partners,opponents:m.opponents,finished:m.finished,...(m.stations?{stations:m.stations}:{}),...(m.checklist?{checklist:m.checklist}:{})},
    mode:{crew:!!m.crew},
    mechanical:{checks:ROLES.mechanical.checks.map(i=>Boolean(m.checks[i])),...custom("mechanical"),signature:crew.mechanical||null},
    electrical:{checks:ROLES.electrical.checks.map(i=>Boolean(m.checks[i])),battery:m.battery||null,...custom("electrical"),signature:crew.electrical||null},
    controls:{checks:ROLES.controls.checks.map(i=>Boolean(m.checks[i])),...custom("controls"),signature:crew.controls||null},
    drive:{checks:ROLES.drive.checks.map(i=>Boolean(m.checks[i])),...custom("drive"),signature:crew.drive||null,signedBy:m.crew?"":m.signedBy,signedAt:m.crew?"":m.signedAt,...(m.fieldPlan?{fieldPlan:m.fieldPlan}:{})},
  };
}
export function combineMatchParts(p){
  const checks=CHECK_LABELS.map(()=>false);
  for(const role of ROLE_IDS)ROLES[role].checks.forEach((i,n)=>checks[i]=Boolean(p[role].checks[n]));
  const m={...p.schedule,checks,signedBy:p.drive.signedBy,signedAt:p.drive.signedAt};
  if(m.checklist){
    m.checklist=normalizeChecklist(m.checklist);
    m.checklistState=normalizeChecklistState(m.checklist,Object.assign({},...ROLE_IDS.map(r=>p[r].answers||{})));
    syncLegacyFlags(m);
  }
  if(p.electrical.battery)m.battery=p.electrical.battery;
  if(p.drive.fieldPlan)m.fieldPlan=p.drive.fieldPlan;
  if(p.mode.crew||ROLE_IDS.some(r=>p[r].signature)){
    m.crew={};
    for(const role of ROLE_IDS)if(p[role].signature)m.crew[role]=p[role].signature;
    // Don't imply a final sign-off from a stale basis after independent edits.
    // The stored drive signature stays as an audit of what it actually approved.
    if(!crewReady(m)){m.signedBy="";m.signedAt="";}
    else {m.signedBy=m.crew.drive.by;m.signedAt=m.crew.drive.at;}
  }
  return m;
}
