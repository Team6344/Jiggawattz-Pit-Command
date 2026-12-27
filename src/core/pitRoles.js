// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import { readString, writeString } from "./storage.js";
import { appNow } from "./junctionTime.js";
export const ROLE_EVENT="jiggagrid:pit-role";
export const ROLE_KEY="pitCrewRole";
export const ROLE_IDS=["mechanical","electrical","controls","drive"];
export const ROLES={
  all:{label:"Admin",checks:[0,1,2,3,4],description:"All checks, battery and schedule controls; can sign every role."},
  mechanical:{label:"Mechanical",checks:[0,3],description:"Mechanical inspection and bumpers."},
  electrical:{label:"Electrical",checks:[1],description:"Electrical checks, battery assignment and measurements."},
  controls:{label:"Controls",checks:[2],description:"Software and controls."},
  drive:{label:"Drive team",checks:[4],description:"Final readiness sign-off and match management at Junction."},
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
export function roleSections(role){
  return ({mechanical:["tasks","parts"],electrical:["batteries"],controls:["checkins"],drive:["field"],all:["tasks","batteries","parts","checkins","field"]})[normalizeRole(role)];
}
export const canEditBattery=role=>role==="all"||role==="electrical";
export const canManageMatch=role=>role==="all"||role==="drive";
const owner=index=>ROLE_IDS.find(role=>ownsCheck(role,index));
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
export function crewBasis(match){
  const sig=match.crew||{};
  return JSON.stringify(["mechanical","electrical","controls"].map(role=>sig[role]?.token||"").concat([match.battery?.id||"",match.battery?.startVoltage||""]));
}
export function crewRoleSigned(match,role){
  const sig=match?.crew?.[role];
  if(!sig||!ROLES[role].checks.every(i=>match.checks?.[i]))return false;
  if(role==="drive")return preDriveReady(match)&&sig.basis===crewBasis(match);
  return true;
}
export const preDriveReady=match=>["mechanical","electrical","controls"].every(role=>crewRoleSigned(match,role));
export function crewReady(match){return !!match?.crew&&crewRoleSigned(match,"drive");}
export function setCrewCheck(match,role,index,value){
  if(!ownsCheck(role,index)||match.finished||match.checks[index]===value)return false;
  if(role!=="all"||match.crew){
    const crew=ensureCrew(match);
    delete crew[owner(index)];
    match.signedBy="";match.signedAt="";
  }else {match.signedBy="";match.signedAt="";}
  match.checks[index]=value;
  return true;
}
export function invalidateElectrical(match){
  match.checks[1]=false;
  if(match.crew)delete match.crew.electrical;
  match.signedBy="";match.signedAt="";
}
export function signCrew(match,actingRole,role,name,{junction=false,hasBatteries=false,now=appNow(),token=crypto.randomUUID()}={}){
  if(!ROLE_IDS.includes(role)||!(actingRole==="all"||role===actingRole)||match.finished)return {ok:false,message:"This tablet cannot sign that role."};
  if(!ROLES[role].checks.every(i=>match.checks[i]))return {ok:false,message:"Complete your assigned checks."};
  if((role==="electrical"||role==="drive")&&hasBatteries&&(!match.battery||!match.battery.startVoltage))return {ok:false,message:"Electrical must assign a measured battery first."};
  if(role==="drive"&&!junction&&actingRole!=="all")return {ok:false,message:"Final sign-off belongs on the Central Junction tablet."};
  if(role==="drive"&&!preDriveReady(match))return {ok:false,message:"Wait for Mechanical, Electrical and Controls sign-offs."};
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
  return {
    schedule:{id:m.id,label:m.label,time:m.time,alliance:m.alliance,partners:m.partners,opponents:m.opponents,finished:m.finished},
    mode:{crew:!!m.crew},
    mechanical:{checks:[m.checks[0],m.checks[3]],signature:crew.mechanical||null},
    electrical:{check:m.checks[1],battery:m.battery||null,signature:crew.electrical||null},
    controls:{check:m.checks[2],signature:crew.controls||null},
    drive:{check:m.checks[4],signature:crew.drive||null,signedBy:m.crew?"":m.signedBy,signedAt:m.crew?"":m.signedAt},
  };
}
export function combineMatchParts(p){
  const m={...p.schedule,checks:[p.mechanical.checks[0],p.electrical.check,p.controls.check,p.mechanical.checks[1],p.drive.check],signedBy:p.drive.signedBy,signedAt:p.drive.signedAt};
  if(p.electrical.battery)m.battery=p.electrical.battery;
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
