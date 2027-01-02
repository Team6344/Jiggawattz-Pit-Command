// SPDX-License-Identifier: GPL-3.0-only
// Event template + per-match immutable snapshots. IDs are independent of labels.
const roles=["mechanical","electrical","controls","drive"];
export const DEFAULT_CHECKLIST={version:"builtin-v1",roles:{
 mechanical:[{id:"base-7",label:"Bumper Color Checked"},{id:"base-8",label:"Guarding Checked"}],
 electrical:[{id:"base-1",label:"Electrical / battery"}],
 controls:[{id:"base-9",label:"Drive test"},{id:"base-10",label:"Programming changes"}],
 drive:[{id:"base-5",label:"Starting position"},{id:"base-6",label:"Auton Selected"}]
}};
const idRE=/^(?:base-(?:1|5|6|7|8|9|10)|custom-[a-f0-9-]{36})$/;
const versionRE=/^(?:builtin-v1|[a-f0-9-]{36})$/;
const normalLabel=v=>typeof v==="string"?v.trim():"";
const clone=v=>structuredClone(v);
export function normalizeChecklist(raw){
 if(!raw||typeof raw!=="object"||!versionRE.test(raw.version||"")||!raw.roles||Object.keys(raw.roles).sort().join(",")!==[...roles].sort().join(","))throw Error("Invalid role checklist definition.");
 const seen=new Set(),out={version:raw.version,roles:{}};
 for(const role of roles){
  const checks=raw.roles[role];
  if(!Array.isArray(checks)||checks.length<(role==="electrical"?0:1)||checks.length>6)throw Error("Mechanical, Programming and Drive Team need 1–6 checks. Electrical allows 0–6 in addition to measured battery assignment.");
  const labels=new Set();
  out.roles[role]=checks.map(c=>{
   const label=normalLabel(c?.label),id=c?.id;
   // eslint-disable-next-line no-control-regex -- deliberately reject control characters in user input.
   if(!label||label.length>64||/[\u0000-\u001f\u007f]/.test(label)||typeof id!=="string"||!idRE.test(id)||seen.has(id)||labels.has(label.toLowerCase()))throw Error("Use distinct check names (1–64 characters) and valid IDs.");
   if(id.startsWith("base-")&&!DEFAULT_CHECKLIST.roles[role].some(x=>x.id===id))throw Error("A default check cannot move between roles.");
   labels.add(label.toLowerCase());seen.add(id);return {id,label};
  });
 }
 return out;
}
export function newChecklist(rolesValue){return normalizeChecklist({version:crypto.randomUUID(),roles:rolesValue});}
export function snapshotChecklist(match,template){
 if(!template)return match;
 const checklist=normalizeChecklist(template);
 const checklistState=Object.fromEntries(roles.flatMap(r=>checklist.roles[r].map(c=>[c.id,false])));
 return {...match,checklist,checklistState,crew:{},checks:Array(11).fill(false),signedBy:"",signedAt:""};
}
export function normalizeChecklistState(definition,raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid checklist answers.");
 const allowed=roles.flatMap(r=>definition.roles[r].map(c=>c.id));
 if(Object.keys(raw).length!==allowed.length||allowed.some(id=>!Object.hasOwn(raw,id)||typeof raw[id]!=="boolean"))throw Error("Checklist answers do not match this version.");
 return Object.fromEntries(allowed.map(id=>[id,raw[id]]));
}
export function rowsFor(match,role){
 return match?.checklist?.roles?.[role]?.map(c=>({index:c.id,label:c.label,checked:match.checklistState?.[c.id]===true}))||[];
}
export function roleChecksComplete(match,role){const configured=match?.checklist?.roles?.[role];return Array.isArray(configured)&&(role==="electrical"||configured.length>0)&&rowsFor(match,role).every(c=>c.checked);}
export function checkOwner(match,id){return roles.find(r=>match.checklist?.roles?.[r]?.some(c=>c.id===id));}
// Default flags remain derived for old local presentation/backup fields, not a
// separate source of truth for a custom match.
export function syncLegacyFlags(match){
 if(!match.checklist)return;
 const state=match.checklistState;
 const flags=Array(11).fill(false);
 for(const i of [1,5,6,7,8,9,10])flags[i]=state["base-"+i]===true;
 flags[0]=flags[3]=roleChecksComplete(match,"mechanical");
 flags[2]=roleChecksComplete(match,"controls");flags[4]=roleChecksComplete(match,"drive");
 flags[1]=roleChecksComplete(match,"electrical");match.checks=flags;
}
export function clearCustomRole(match,role){
 if(!match.checklist)return;
 for(const c of match.checklist.roles[role])match.checklistState[c.id]=false;
 syncLegacyFlags(match);
}
export function updateFutureChecklists(desk,template){
 const next=normalizeChecklist(template),active=desk.matches.find(m=>!m.finished)?.id;
 return {...desk,roleChecklist:next,matches:desk.matches.map(m=>{
  // Current and completed matches are immutable. Even if unusual imported
  // future records already contain activity, preserve their original version.
  const started=m.finished||m.id===active||m.battery||m.fieldPlan||m.signedBy||Object.keys(m.crew||{}).length>0||(m.checklist?Object.values(m.checklistState||{}).some(Boolean):m.checks?.some(Boolean));
  return started?m:snapshotChecklist(m,next);
 })};
}
export const editableChecklist=template=>clone(template||DEFAULT_CHECKLIST);
