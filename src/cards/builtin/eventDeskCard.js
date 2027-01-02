import {makeInternetStatus,internetState,internetImportProblem,tbaHttpProblem} from "../../core/internetStatus.js";
import { openScoutingFullscreen, canViewScouting } from "../../ui/crewFullscreen.js";
import { normalizeFieldPlan, normalizeStations, allianceTeams, opponentTeams } from "../../data/fieldPlan.js";
import { registerPitRefresh, refreshCommittedPitData } from "../../core/pitRefresh.js";
import { appNow, isJunctionTablet, JUNCTION_ROLE_EVENT } from "../../core/junctionTime.js";
/* Jiggawattz Pit Command: local event schedule and per-match readiness. GPL-3.0. */
import {normalizeChecklist,normalizeChecklistState,snapshotChecklist,rowsFor,checkOwner,updateFutureChecklists,clearCustomRole,syncLegacyFlags} from "../../core/roleChecklists.js";
import {roleChecksDone,CHECK_LABELS as CHECKS, LEGACY_CHECK_COUNT, loadRole, ROLE_EVENT, ROLE_IDS, ROLES, canEditCheck, isRollupCheck, applyReadinessRollups, canEditBattery, canManageMatch, normalizeCrew, hasMeasuredMatchBattery, crewReady, crewRoleSigned, driveApprovalBlockers, setCrewCheck, signCrew } from "../../core/pitRoles.js";
import { config } from "../../../config.js";
import {selectedTbaCode,normalizeTbaCode,saveTbaCode} from "../../core/tbaSetup.js";
import { readJson, writeJson } from "../../core/storage.js";
import { loadNotes, saveNotes, normalizeItem, saveBatteryReadings, returnMatchBattery, NOTES_EVENT, SECTIONS, LEGACY_SECTIONS } from "../../data/pitNotes.js";

import {INVENTORY_SECTIONS,sectionLimit as inventorySectionLimit,validateInventory} from "../../data/inventoryRecords.js";
import {BATTERY_HEALTH_SECTIONS,healthSectionLimit,validateBatteryHealth,assertRetiredPreserved,healthAllowsCompetition} from "../../data/batteryHealthRecords.js";
import { installVoltageInputGuard } from "../../ui/voltageInput.js";
import { currentBatteryCsv } from "../../data/batteryCsv.js";
import { measuredVoltage, normalizeBatteryLog, pendingBatteryReturns, BATTERY_MATCH_EVENT, EVENT_DESK_KEY } from "../../data/batteryWorkflow.js";

const KEY = EVENT_DESK_KEY;
const clean = (value, length = 100) => String(value ?? "").trim().slice(0, length);
const MATCH_LIMIT=250;
let scheduleImportPending=false;
// Apply the same displayed label normalization and case-insensitive comparison
// as peer materialization before writing, rather than letting import truncate
// silently or creating a duplicate that then blocks Bluetooth synchronization.
const matchLabelKey=label=>clean(label,30).trim().toLowerCase();
function validateSchedule(matches) {
  if(!Array.isArray(matches))throw Error("Expected a matches array.");
  if(matches.length>MATCH_LIMIT)throw Error("Match queue limit is "+MATCH_LIMIT+". Export/archive existing records before adding more.");
  const labels=new Set();
  for(const m of matches){
    const label=clean(m?.label,30),key=matchLabelKey(label);
    if(!key)throw Error("Match number is required on every schedule row.");
    if(labels.has(key))throw Error("Duplicate match "+label+". Use a unique match number.");
    labels.add(key);
  }
}
export function normalizeDesk(raw,{legacyChecks=false,legacyRollups=false,legacyBattery=false}={}) {
  const labels=legacyChecks?CHECKS.slice(0,LEGACY_CHECK_COUNT):CHECKS;
  const matches = Array.isArray(raw?.matches) ? raw.matches.slice(0, MATCH_LIMIT).map((m, i) => ({
    id: clean(m.id || String(i), 120), label: clean(m.label, 30), time: clean(m.time, 30),
    alliance: ["red", "blue"].includes(m.alliance) ? m.alliance : "",
    partners: clean(m.partners), opponents: clean(m.opponents),
    checks: labels.map((_, n) => Boolean(m.checks?.[n])), signedBy: clean(m.signedBy, 60),
    finished: Boolean(m.finished), signedAt: clean(m.signedAt, 40),
    ...(normalizeBatteryLog(m.battery) ? { battery: normalizeBatteryLog(m.battery) } : {}),
    ...(normalizeCrew(m.crew) ? {crew:normalizeCrew(m.crew)} : {}),
    ...(normalizeFieldPlan(m.fieldPlan)?{fieldPlan:normalizeFieldPlan(m.fieldPlan)}:{}),
    ...(normalizeStations(m.stations)?{stations:normalizeStations(m.stations)}:{}),
    ...(m.checklist?{checklist:normalizeChecklist(m.checklist),checklistState:normalizeChecklistState(normalizeChecklist(m.checklist),m.checklistState),crew:normalizeCrew(m.crew)||{}}:{}),
  })).filter((m)=>m.label) : [];
  if(!legacyChecks&&!legacyRollups)for(const m of matches)applyReadinessRollups(m);
  for(const m of matches)if(m.crew){
    m.signedBy=crewReady(m,legacyChecks,legacyBattery)?m.crew.drive.by:"";
    m.signedAt=crewReady(m,legacyChecks,legacyBattery)?m.crew.drive.at:"";
  }
  return {name: clean(raw?.name, 120), matches,...(raw?.roleChecklist?{roleChecklist:normalizeChecklist(raw.roleChecklist)}:{})};
}
const load = () => normalizeDesk(readJson(KEY, {}));
const save = (desk) => writeJson(KEY, normalizeDesk(desk));
const EVENT_NAME_CHANGED = "jiggagrid:event-name-changed";
const ROLE_SIGNOFF_REQUEST="jiggagrid:role-signoff-request";
const SUBORDINATE_ROLES=["mechanical","electrical","controls"];
export const getEventName = () => load().name;
export const getScoutingDesk = () => load();
export function saveRoleChecklist(template){
 if(!canManageMatch(loadRole())||!isJunctionTablet())return false;
 const desk=load(),next=updateFutureChecklists(desk,template);
 if(!save(next))return false;
 refreshCommittedPitData({event:true,sections:[]});return true;
}
const TASK_ROLE_BY_SECTION={tasks:"mechanical",batteries:"electrical",checkins:"controls",field:"drive"};
const TASK_ROLE_LABELS={mechanical:"Mechanical",electrical:"Electrical",controls:"Programming",drive:"Drive Team"};
// Single projection of the actual match checklist for both surfaces.
// Never display derived legacy rollups as if they were separate student tasks.
export function matchTaskRows(match,role){
  if(!ROLE_IDS.includes(role))return [];
  const rows=match?.checklist?rowsFor(match,role):ROLES[role].checks.filter(i=>!isRollupCheck(i)).map(i=>({index:i,label:CHECKS[i],checked:Boolean(match?.checks?.[i])}));
  if(role==="electrical")rows.push({index:"battery-assigned",label:"Battery assigned + start voltage",checked:hasMeasuredMatchBattery(match),readOnly:true});
  return rows;
}
export function getCurrentMatchTasks(section){
  const role=loadRole(),taskRole=role==="all"?TASK_ROLE_BY_SECTION[section]:role;
  if(!ROLE_IDS.includes(taskRole))return null;
  const current=load().matches.find(m=>!m.finished);
  return {matchId:current?.id||"",label:current?.label||"",tasks:matchTaskRows(current,taskRole)};
}
// Resolve against saved current match on every interaction; a stale lower
// card may not check the next match or another crew role inadvertently.
export function setCurrentMatchTask(expectedId,index,value){
  const role=loadRole(),desk=load(),current=desk.matches.find(m=>!m.finished);
  if(!current||!expectedId||current.id!==expectedId||!(current.checklist?Boolean(checkOwner(current,index))&&(role==="all"||role===checkOwner(current,index)):Number.isInteger(index)&&canEditCheck(role,index)))return false;
  if(Boolean(current.checklist?current.checklistState[index]:current.checks[index])===Boolean(value))return true;
  if(!setCrewCheck(current,role,index,Boolean(value))||!save(desk))return false;
  refreshCommittedPitData({event:true,sections:[]});
  if(value&&SUBORDINATE_ROLES.includes(role))window.dispatchEvent(new CustomEvent(ROLE_SIGNOFF_REQUEST,{detail:{matchId:current.id,role}}));
  return true;
}
// Only Drive/Admin may edit a plan, only for the persisted current match.
export function getFieldMatchState(){
  const desk=load();
  return {current:desk.matches.find(m=>!m.finished)||null,history:desk.matches.filter(m=>m.finished&&(m.fieldPlan||m.stations))};
}
export function saveMatchFieldPlan(matchId,expectedPlan,value){
  const role=loadRole(),desk=load(),match=desk.matches.find(m=>!m.finished);
  if(!["drive","all"].includes(role)||!match||match.id!==matchId)return {ok:false,message:"Current match changed. Review the field before editing."};
  if(JSON.stringify(match.fieldPlan||null)!==JSON.stringify(expectedPlan||null))return {ok:false,message:"Plan changed on another tablet. Review it before editing."};
  const next=normalizeFieldPlan(value);
  if(value&&!next)return {ok:false,message:"Invalid field plan."};
  if(JSON.stringify(next||null)===JSON.stringify(match.fieldPlan||null))return {ok:true};
  if(next)match.fieldPlan=next;else delete match.fieldPlan;
  // A strategy edit is not a sign-off. Require the crew to review both
  // confirmations again; preserve all unrelated role signatures.
  if(role!=="all"||match.crew){
    if(!match.crew)match.crew={};
    delete match.crew.drive;
  }
  clearCustomRole(match,"drive");match.checks[5]=false;match.checks[6]=false;
  match.signedBy="";match.signedAt="";
  if(!save(desk))return {ok:false,message:"Could not save plan. Retry."};
  refreshCommittedPitData({event:true,sections:[]});
  return {ok:true};
}
// Station assignments are ordered red/blue schedule data, never inferred
// from the old unordered own/partner summary when no station data exists.
export function saveMatchStations(matchId,expected,raw){
  const role=loadRole(),desk=load(),match=desk.matches.find(m=>!m.finished);
  if(!["drive","all"].includes(role)||!match||match.id!==matchId)return {ok:false,message:"Current match changed. Review station assignments."};
  if(JSON.stringify(match.stations||null)!==JSON.stringify(expected||null))return {ok:false,message:"Station assignments changed. Review them before saving."};
  if(!["blue","red"].includes(match.alliance))return {ok:false,message:"Set the match alliance in Event Desk first."};
  if(!raw||!Array.isArray(raw.red)||!Array.isArray(raw.blue)||raw.red.length!==3||raw.blue.length!==3||[...raw.red,...raw.blue].some(t=>t&&(!/^\d{1,6}$/.test(String(t))||Number(t)<=0)))return {ok:false,message:"Enter valid team numbers."};
  const next=normalizeStations(raw),hasAny=[...raw.red,...raw.blue].some(Boolean);
  if(hasAny&&!next)return {ok:false,message:"Each team can occupy only one driver station."};
  const own=allianceTeams(match,config.teamNumber),other=opponentTeams(match);
  if(next){
    const away=match.alliance==="red"?"blue":"red";
    if(next[match.alliance].some(t=>t&&!own.includes(t))||next[away].some(t=>t&&!other.includes(t)))return {ok:false,message:"Choose teams from this match's scheduled alliances."};
  }
  if(JSON.stringify(match.stations||null)===JSON.stringify(next||null))return {ok:true};
  if(next)match.stations=next;else delete match.stations;
  // Changed station lineup requires Drive to review its plan again.
  clearCustomRole(match,"drive");match.checks[5]=false;match.checks[6]=false;
  if(match.crew)delete match.crew.drive;
  match.signedBy="";match.signedAt="";
  if(!save(desk))return {ok:false,message:"Could not save driver stations."};
  refreshCommittedPitData({event:true,sections:[]});
  return {ok:true};
}
export const safeEventTransition=(desk,name)=>!desk?.name||desk.name===name||!desk.matches?.length;
export function setEventName(value) {
  const desk=load(), name=clean(value,120);
  if(desk.name===name)return true;
  // Never relabel historical/pending matches into another event.
  if(location.hostname==="appassets.androidplatform.net"&&!safeEventTransition(desk,name))return false;
  desk.name=name;
  if(!save(desk))return false;
  window.dispatchEvent(new CustomEvent(EVENT_NAME_CHANGED));
  return true;
}
export function isReady(m) { return m?.crew?crewReady(m):Boolean(m && m.signedBy && (m.finished?m.checks?.slice(0,LEGACY_CHECK_COUNT).every(Boolean):hasMeasuredMatchBattery(m) && m.checks?.length === CHECKS.length && m.checks.every(Boolean))); }
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k,v] of Object.entries(props)) {
    if(k==="text") el.textContent=v;
    else if(k==="class") el.className=v;
    else if(k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if(k==="checked" || k==="disabled")el[k]=Boolean(v);
    else if(k==="value")el.value=v;
    else el.setAttribute(k,v);
  }
  el.append(...children);
  return el;
}
function button(text, callback, cls="desk-button") { return h("button", {text, type:"button", class:cls, onclick:callback}); }
function input(label, value, onChange, placeholder="") {
  const el=h("input",{value,placeholder, "aria-label":label, oninput:(e)=>onChange(e.target.value)});
  return h("label",{class:"desk-field"},h("span",{text:label}),el);
}
function parseCsv(text) {
  const lines=text.trim().split(/\r?\n/).filter(Boolean);
  // CSV deliberately supports quoted fields including commas. Newlines in fields are not supported.
  function row(line) { const out=[]; let item="",quoted=false; for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){item+='"';i++;}else quoted=!quoted;}else if(c===","&&!quoted){out.push(item);item="";}else item+=c;}if(quoted)throw Error("Unfinished CSV quote");out.push(item);return out;}
  if(!lines.length)throw Error("Empty CSV");
  const header=row(lines.shift()).map(x=>x.trim().toLowerCase());
  if(!header.includes("match"))throw Error("CSV must have a match column");
  const matches=lines.map((line,i)=>{const values=row(line); const get=(name)=>values[header.indexOf(name)]||"";const stations=normalizeStations({red:[get("red1"),get("red2"),get("red3")],blue:[get("blue1"),get("blue2"),get("blue3")]});
    const own=String(config.teamNumber),alliance=get("alliance").toLowerCase()||(stations?.red.includes(own)?"red":stations?.blue.includes(own)?"blue":"");
    const away=alliance==="red"?"blue":"red";
    return {id:"csv-"+i,label:get("match"),time:get("time"),alliance,partners:get("partners")||(stations?.[alliance]||[]).filter(t=>t&&t!==own).join(", "),opponents:get("opponents")||(stations?.[away]||[]).filter(Boolean).join(", "),...(stations?{stations}:{})};});
  return matches; // Validate all source rows before any normalization/limit.
}
export function matchesFromTba(matches, team=6344) {
  const teamKey="frc"+team;
  return (Array.isArray(matches)?matches:[]).flatMap(m=>{
    const red=m.alliances?.red?.team_keys||[],blue=m.alliances?.blue?.team_keys||[];
    const alliance=red.includes(teamKey)?"red":blue.includes(teamKey)?"blue":"";
    if(!alliance)return [];
    const own=alliance==="red"?red:blue,other=alliance==="red"?blue:red;
    const label=m.comp_level==="qm"?"Q"+m.match_number:String(m.comp_level||"").toUpperCase()+" "+(m.set_number||1)+"-"+m.match_number;
    const stamp=m.predicted_time??m.time;
    return [{id:m.key,label,time:Number.isFinite(stamp)?new Date(stamp*1000).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"",alliance,partners:own.filter(t=>t!==teamKey).map(t=>t.replace(/^frc/,"")).join(", "),opponents:other.map(t=>t.replace(/^frc/,"")).join(", "),...(normalizeStations({red,blue})?{stations:normalizeStations({red,blue})}:{}),sort:stamp??m.match_number}];
  }).sort((a,b)=>a.sort-b.sort);
}
export function createEventDeskCard() {
  return {id:"event-desk-card",label:"Event Desk",icon:"tool",builtin:true,render(element) {
    if(element.querySelector(".event-desk"))return;
    const root=h("div",{class:"event-desk"});element.replaceChildren(root);
    installVoltageInputGuard(root,"[data-end-match-voltage]");
    let desk=load();
    let message="";
    const persist=()=>{const ok=save(desk);if(!ok)message="Warning: local storage could not save. Export a backup.";return ok;};
    const usageChanged=()=>window.dispatchEvent(new CustomEvent(BATTERY_MATCH_EVENT));
    // A checkbox is evidence of a task, not a signature. Prompt on the last
    // local subordinate check, or when Drive's full prerequisites become true.
    // Always re-read the recorded match/role before opening and on confirmation.
    let pendingPrompt=null,promptTimer=null,driveReadiness={key:null,ready:false},electricalReadiness={key:null,ready:false};
    const eligible=(match,role,acting=loadRole())=>{
      if(!match||match.finished||!ROLE_IDS.includes(role)||!(acting==="all"||acting===role)||!roleChecksDone(match,role))return false;
      if(role==="drive")return driveApprovalBlockers(match,acting,{junction:isJunctionTablet()}).length===0;
      return role!=="electrical"||(hasMeasuredMatchBattery(match)&&pendingBatteryReturns(load().matches).length===0);
    };
    const clearPending=()=>{pendingPrompt=null;if(promptTimer!==null){clearTimeout(promptTimer);promptTimer=null;}};
    const openRoleSignoff=(matchId,role,{automatic=false}={})=>{
      const latest=load(),current=latest.matches.find(m=>!m.finished),acting=loadRole();
      if(!element.isConnected||!current||current.id!==matchId||!eligible(current,role,acting)||automatic&&crewRoleSigned(current,role)||root.querySelector("dialog[open]"))return false;
      clearPending();
      const heading=role==="drive"?"Final sign-off · Drive Team":"Sign off "+ROLES[role].label;
      const dialog=h("dialog",{class:"desk-end-dialog desk-role-dialog","aria-label":heading,"data-match-id":matchId,"data-role":role});
      const field=h("input",{placeholder:"Student initials / name","aria-label":"Sign-off initials",maxlength:"60",autocomplete:"off",value:""});
      const info=h("p",{class:"desk-message",role:"status","aria-live":"polite"});
      const dismiss=()=>{if(typeof dialog.close==="function"&&dialog.open)dialog.close();dialog.remove();};
      const cancel=()=>{dismiss();desk=load();message="Sign-off pending. Confirm when ready.";draw();};
      const submit=()=>{
        const latest=load(),m=latest.matches.find(x=>!x.finished),actor=loadRole();
        if(!m||m.id!==matchId||!eligible(m,role,actor)){dismiss();desk=latest;message="Readiness changed. Review the current match before signing.";draw();return;}
        if(actor!=="all"&&crewRoleSigned(m,role)){dismiss();desk=latest;draw();return;}
        const result=signCrew(m,actor,role,field.value,{junction:isJunctionTablet()});
        if(!result.ok){info.textContent=result.message;field.focus();return;}
        if(!save(latest)){info.textContent="Could not save sign-off. Try again.";return;}
        dismiss();desk=load();message=result.message;draw();
      };
      field.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();submit();}});
      dialog.append(h("h3",{text:heading+" · "+current.label}),
        h("p",{text:role==="drive"?"All three crew roles have signed off. Confirm final robot readiness.":"All assigned "+ROLES[role].label+" checks are complete. Confirm your work."}),
        h("label",{class:"desk-field"},h("span",{text:"Initials / name"}),field),info,
        h("div",{class:"desk-actions"},button(role==="drive"?"Confirm final approval":"Confirm sign-off",submit,"desk-button primary"),button("Cancel",cancel)));
      dialog.addEventListener("cancel",e=>{e.preventDefault();cancel();});
      root.append(dialog);if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
      field.focus();return true;
    };
    const tryPendingPrompt=()=>{
      promptTimer=null;
      const pending=pendingPrompt;if(!pending)return;
      const current=load().matches.find(m=>!m.finished);
      if(!element.isConnected||loadRole()!==pending.role||current?.id!==pending.matchId||!eligible(current,pending.role)||crewRoleSigned(current,pending.role)){clearPending();return;}
      // Don't interrupt an active field/CAD view, text edit or match dialog.
      // Re-evaluate as soon as the user returns rather than dropping the prompt.
      if(document.querySelector(".crew-fullscreen,dialog[open],.battery-roster-form,[aria-label='Match number']")||document.activeElement?.matches("input:not([type=checkbox]),textarea,select,[contenteditable=true]")){
        promptTimer=setTimeout(tryPendingPrompt,250);return;
      }
      openRoleSignoff(pending.matchId,pending.role,{automatic:true});
    };
    const queueAutoSignoff=(matchId,role)=>{
      if(!matchId||loadRole()!==role||role==="all")return;
      const current=load().matches.find(m=>!m.finished);
      if(current?.id!==matchId||!eligible(current,role)||crewRoleSigned(current,role))return;
      pendingPrompt={matchId,role};
      if(promptTimer===null)promptTimer=setTimeout(tryPendingPrompt,0);
    };
    const considerDrivePrompt=(current,role,ready)=>{
      const key=role==="drive"&&current?"drive:"+current.id:null;
      const eligibleNow=Boolean(key&&ready&&!crewRoleSigned(current,"drive"));
      if(key&&driveReadiness.key===key&&!driveReadiness.ready&&eligibleNow)queueAutoSignoff(current.id,"drive");
      driveReadiness={key,ready:eligibleNow};
    };
    // Prompt when the last Electrical prerequisite becomes true in either
    // workspace: a check, first measured assignment, or outstanding return.
    const considerElectricalPrompt=(current,role)=>{
      const key=role==="electrical"&&current?"electrical:"+current.id:null;
      const ready=Boolean(key&&eligible(current,"electrical")&&!crewRoleSigned(current,"electrical"));
      if(key&&electricalReadiness.key===key&&!electricalReadiness.ready&&ready)queueAutoSignoff(current.id,"electrical");
      electricalReadiness={key,ready};
    };
    const completionPermission=()=>canManageMatch(loadRole())&&(loadRole()!=="drive"||isJunctionTablet());
    const junctionRequired="Only Drive Team at the Central Junction advances matches. Check Sync Settings.";
    const finalRequired="Complete final Drive Team sign-off before advancing the match.";
    const advanceMatch=matchId=>{
      const latest=load(), current=latest.matches.find(m=>!m.finished);desk=latest;
      if(!completionPermission()){message=junctionRequired;draw();return;}
      if(!current||current.id!==matchId){message="Match changed. Review the current match.";draw();return;}
      // Recheck at commit time, not just when the confirmation opened.
      if(loadRole()==="drive"&&!isReady(current)){message=finalRequired;draw();return;}
      current.finished=true;
      if(!save(latest)){message="Could not complete the match. Retry.";draw();return;}
      desk=latest;message="Match "+current.label+" completed.";usageChanged();draw();
    };
    const promptEndingVoltage=(match,{returnOnly=false}={})=>{
      if(root.querySelector(".desk-end-dialog"))return;
      const log=match.battery;
      const dialog=h("dialog",{class:"desk-end-dialog","aria-label":"Record ending voltage"});
      const field=h("input",{type:"number",inputmode:"decimal",min:"0",max:"20",step:"0.001",autocomplete:"off","aria-label":"Ending voltage (V)","data-end-match-voltage":"",placeholder:"Not recorded"});
      const info=h("p",{class:"desk-message",role:"status","aria-live":"polite"});
      const dismiss=()=>{if(typeof dialog.close==="function"&&dialog.open)dialog.close();dialog.remove();};
      const submit=()=>{
        const end=measuredVoltage(field.value);
        if(end===null){info.textContent="Enter the actual ending voltage (0–20 V).";field.focus();return;}
        if(returnOnly&&!pendingBatteryReturns(load().matches).some(({match:m,log:b})=>m.id===match.id&&b.id===log.id)){info.textContent="This return is no longer pending. Close and review the battery records.";return;}
        const result=returnOnly?returnMatchBattery(log.id,match.id,end):saveBatteryReadings(log.id,match.id,log.startVoltage,end,{completeMatch:true});
        if(!result.ok){info.textContent=result.message;return;}
        // The shared save writes both the reading and completion to the
        // same match log; the roster event may already have redrawn this card.
        dismiss();desk=load();message=result.message;draw();
        if(returnOnly){const next=desk.matches.find(m=>!m.finished);if(next)queueAutoSignoff(next.id,"electrical");}
      };
      field.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();submit();}});
      dialog.append(h("h3",{text:(returnOnly?"Return battery · ":"Finish ")+match.label+" · "+log.label}),
        h("p",{text:"Measure the battery before putting it on the charger."}),
        h("label",{class:"desk-field"},h("span",{text:"Ending voltage (V)"}),field),info,
        h("div",{class:"desk-actions"},button(returnOnly?"Save ending voltage":"Save & next match",submit,"desk-button primary"),button("Cancel",dismiss)),
        ...(!returnOnly?[button("Record later",()=>{
          if(!window.confirm("Advance without an ending reading? The battery remains reserved until recorded in Electrical."))return;
          dismiss();advanceMatch(match.id);
        })]:[]));
      dialog.addEventListener("cancel",event=>{event.preventDefault();dismiss();});
      root.append(dialog);
      if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
      field.focus();
    };
    const confirmDriveCompletion=match=>{
      if(root.querySelector(".desk-complete-dialog"))return;
      const dialog=h("dialog",{class:"desk-end-dialog desk-complete-dialog","aria-label":"Complete match"});
      const dismiss=()=>{if(typeof dialog.close==="function"&&dialog.open)dialog.close();dialog.remove();};
      const detail=match.battery?(measuredVoltage(match.battery.endVoltage)===null?"Electrical still needs to record the ending voltage for "+match.battery.label+". The pack stays reserved.":"Ending reading saved for "+match.battery.label+"."):"No battery was assigned. Complete without a battery log?";
      dialog.append(h("h3",{text:"Complete "+match.label}),
        h("p",{text:detail}),h("p",{text:"Advance to the next scheduled match?"}),
        h("div",{class:"desk-actions"},button("Complete & next match",()=>{dismiss();advanceMatch(match.id);},"desk-button primary"),button("Cancel",dismiss)));
      dialog.addEventListener("cancel",e=>{e.preventDefault();dismiss();});
      root.append(dialog);if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
      dialog.querySelector("button").focus();
    };
    const finishMatch=displayed=>{
      // A Bluetooth merge can update storage before the existing card is
      // replaced. Do not trust the battery log captured by an old button.
      desk=load();
      const match=desk.matches.find(m=>!m.finished);
      const role=loadRole();
      if(!completionPermission()){message=junctionRequired;draw();return;}
      if(!match||match.id!==displayed.id){message="Match changed. Review the current match.";draw();return;}
      if(role==="drive"){if(!isReady(match)){message=finalRequired;draw();return;}draw();confirmDriveCompletion(match);return;}
      if(match.battery&&measuredVoltage(match.battery.endVoltage)===null){
        draw();promptEndingVoltage(match);return;
      }
      if(!match.battery&&loadNotes().batteries.some(b=>b.label.trim())){
        if(!window.confirm("No battery was assigned. Complete this match without a battery log?"))return;
      }else if(!window.confirm("Mark "+match.label+" completed and advance to the next match?"))return;
      advanceMatch(match.id);
    };
    const importTba=async(notify)=>{
      // Keep the action's status in the event desk AND the calling wizard.
      const report=(text,error=false)=>{message=text;draw();if(typeof notify==="function")notify(text,error);return {ok:!error,message:text};};
      if(scheduleImportPending)return report("TBA import already running. Please wait.",true);
      if(!canManageMatch(loadRole()))return report("Only the Junction can import a schedule.",true);
      const initial=load(),selected=selectedTbaCode(initial);
      const rawCode=selected||window.prompt("Enter the TBA event code (e.g. 2027miya). Internet is needed only for this import.");
      if(rawCode===null||!String(rawCode).trim())return report("TBA import cancelled.");
      const eventCode=normalizeTbaCode(rawCode);
      if(!eventCode)return report("Enter a valid TBA event code.",true);
      const team=String(config.teamNumber),key=String(config.tbaapikey||"").trim();
      if(!key)return report("Import a TBA read API key in Settings first.",true);
      const unavailable=internetImportProblem();
      if(internetState()==="offline")return report("Could not import: "+unavailable,true);
      scheduleImportPending=true;
      report((internetState()==="unvalidated"?"Android has not verified internet access. ":"")+"Downloading event schedule for "+eventCode+"…");
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
      try{
        const headers={"X-TBA-Auth-Key":key},api="https://www.thebluealliance.com/api/v3";
        const options={headers,signal:controller.signal,credentials:"omit",redirect:"error"};
        let responses;
        try{responses=await Promise.all([fetch(api+"/event/"+eventCode,options),fetch(api+"/team/frc"+team+"/event/"+eventCode+"/matches/simple",options)]);}
        // eslint-disable-next-line preserve-caught-error -- keep raw request details out of user-facing errors.
        catch(e){throw Error(controller.signal.aborted?"TBA request timed out. Check internet and retry.":internetImportProblem()||"Network request failed. Check internet, DNS and TBA availability.");}
        const [a,b]=responses;
        if(!a.ok||!b.ok)throw Error(tbaHttpProblem(!a.ok?a.status:b.status));
        let event,raw;
        try{event=await a.json();raw=await b.json();}
        catch{throw Error(controller.signal.aborted?"TBA request timed out. Check internet and retry.":"TBA returned unreadable data.");}
        if(normalizeTbaCode(event?.key)!==eventCode||!Array.isArray(raw)||raw.some(m=>typeof m?.key!=="string"||!m.key.toLowerCase().startsWith(eventCode+"_")))throw Error("TBA returned a different event.");
        const matches=matchesFromTba(raw,team);
        if(!matches.length)throw Error("No Team "+team+" matches published. Try again once the schedule is available.");
        if(!canManageMatch(loadRole()))throw Error("Current role cannot import schedules.");
        const previous=load();
        if(previous.name!==initial.name||selectedTbaCode(previous)!==selected||String(config.teamNumber)!==team)throw Error("Event changed during import. Saved records are unchanged.");
        if(previous.matches.length&&!safeEventTransition(previous,event.name||eventCode)&&selected!==eventCode)throw Error("Export a backup and clear the previous event schedule before changing events. Saved records are unchanged.");
        const ids=new Set(previous.matches.map(m=>m.id));
        const additions=matches.filter(m=>!ids.has(clean(m.id,120)));
        validateSchedule([...previous.matches,...additions]);
        for(const m of additions){
          const id=clean(m.id,120);
          if(!id||ids.has(id))throw Error("Invalid or duplicate TBA match ID.");
          ids.add(id);
        }
        if(!additions.length){desk=previous;return report("No new matches to import.");}
        if(!window.confirm("Import "+additions.length+" new matches? Existing match records will be kept.")){desk=previous;return report("Import cancelled.");}
        if(!canManageMatch(loadRole())||JSON.stringify(load())!==JSON.stringify(previous))throw Error("Saved match records changed during confirmation. Retry the import.");
        desk=normalizeDesk({...previous,name:previous.name||event.name||eventCode,matches:[...previous.matches,...additions.map(m=>snapshotChecklist(m,previous.roleChecklist))]});
        if(!persist()){desk=previous;return report("Could not save imported matches. Local records are unchanged.",true);}
        saveTbaCode(desk,eventCode);return report("Imported "+additions.length+" new matches.");
      }catch(err){return report("Could not import: "+err.message,true);}
      finally{clearTimeout(timer);scheduleImportPending=false;}
    };
    window.PitCommandImportTba=importTba;
    let updateFinalApproval=()=>{};
    const draw=()=>{
      // Do not erase a student's initials during an unrelated local redraw.
      const prompt=root.querySelector(".desk-role-dialog[open]");
      if(prompt){
        const current=load().matches.find(m=>!m.finished);
        if(current?.id===prompt.dataset.matchId&&(loadRole()==="all"||loadRole()===prompt.dataset.role))return;
        if(typeof prompt.close==="function")prompt.close();prompt.remove();
      }
      updateFinalApproval=()=>{};
      const role=loadRole(), manage=canManageMatch(role);
      const current=desk.matches.find(m=>!m.finished);
      const ready=isReady(current),localRole=SUBORDINATE_ROLES.includes(role),localSigned=localRole&&crewRoleSigned(current,role);
      const roleStatusText=()=>localRole?(ROLES[role].label.toUpperCase()+(crewRoleSigned(current,role)?" SIGNED OFF":" SIGN-OFF PENDING")):(isReady(current)?"SIGNED OFF · ROBOT READY":"ROBOT NOT READY");
      const status=h("div",{class:"desk-status "+((localRole?localSigned:ready)?"good":"not-ready"),role:"status",text:current?roleStatusText():"NO UPCOMING MATCH"});
      const heading=h("div",{class:"desk-heading"},
        h("div",{class:"desk-heading-name"},h("strong",{text:"Event desk"}),...(desk.name?[h("span",{class:"desk-event-name",text:desk.name,title:desk.name})]:[])),
        h("div",{class:"desk-heading-tools"},h("span",{class:"desk-offline",text:"Offline"})));
      const matchTitle=h("div",{class:"desk-match-title"},h("span",{text:current?"NEXT MATCH":"MATCH QUEUE"}),h("h2",{text:current?current.label:"Add or import a match"}));
      const matchTop=h("div",{class:"desk-match-top"},matchTitle,status);
      const matchHeader=h("div",{class:"desk-match-header"+(current?"":" no-match")},matchTop);
      const main=h("div",{class:"desk-current"},matchHeader);
      const pendingReturns=pendingBatteryReturns(desk.matches);
      if(canEditBattery(role)&&pendingReturns.length){
        const pending=h("div",{class:"desk-pending-returns",role:"status","aria-live":"polite"},h("strong",{text:"Battery return required"}),h("p",{text:"Measure the ending voltage before charging. Complete these returns before signing off the next match."}));
        for(const {match,log} of pendingReturns)pending.append(h("div",{class:"desk-pending-return"},h("span",{text:match.label+" · "+log.label}),button("Record ending voltage · "+match.label,()=>promptEndingVoltage(match,{returnOnly:true}),"desk-button primary")));
        main.append(pending);
      }
      if(canViewScouting())main.append(button("Match scouting",()=>openScoutingFullscreen({getDesk:load,config}),"desk-button desk-scouting-button"));
      if(current) {
        const roleWorkflow=role!=="all"||Boolean(current.crew);
        const signed=h("span",{class:"desk-signed",text:ready?"Signed by "+(current.crew?.drive?.by||current.signedBy):"Not signed off"});
        const groups=ROLE_IDS.map(r=>({role:r,rows:matchTaskRows(current,r)}));
        const allRows=groups.flatMap(g=>g.rows);
        const total=allRows.length;
        const actualCount=()=>allRows.filter(row=>row.checked).length;
        const progress=h("progress",{class:"desk-progress",max:total,value:actualCount(),"aria-label":"Readiness tasks complete"});
        const count=h("span",{class:"desk-check-count","aria-live":"polite",text:actualCount()+" / "+total+" complete"});
        const sign=h("input",{placeholder:"Student initials / name","aria-label":"Sign-off initials",value:roleWorkflow?"":current.signedBy});
        const alliance=h("span",{class:"desk-alliance "+(current.alliance||"unassigned"),text:current.alliance?current.alliance.toUpperCase()+" ALLIANCE":"ALLIANCE TBD"});
        matchTitle.append(h("div",{class:"desk-match-meta"},alliance,h("span",{class:"desk-match-time",text:current.time||"Time TBD"})));
        matchHeader.append(h("div",{class:"desk-teams"},h("div",{},h("span",{text:"Partners"}),h("strong",{text:current.partners||"TBD"})),h("div",{},h("span",{text:"Opponents"}),h("strong",{text:current.opponents||"TBD"}))));
        const checks=h("div",{class:"desk-checks"});
        for(const group of groups){
          const section=h("section",{class:"desk-check-group","data-match-task-role":group.role,"aria-label":TASK_ROLE_LABELS[group.role]});
          section.append(h("h4",{class:"desk-check-heading",text:TASK_ROLE_LABELS[group.role]}));
          for(const task of group.rows){
            const {label,index,checked,readOnly}=task;
            const editable=!readOnly&&(role==="all"||role===group.role);
            const control=h("input",{type:"checkbox",class:"desk-checkbox",checked,disabled:!editable,"data-task-index":String(index),onchange:e=>{
              if(!editable||!setCurrentMatchTask(current.id,index,e.target.checked)){
                e.target.checked=checked;desk=load();message="Task was not saved. Review the current match and try again.";draw();
              }
            }});
            section.append(h("label",{class:"desk-check"+(readOnly?" desk-derived-check":"")},control,h("span",{text:label})));
          }
          checks.append(section);
        }
        const progressSection=h("div",{class:"desk-readiness"},h("div",{class:"desk-section-heading"},h("h3",{text:"Robot readiness"}),count),progress,...((canEditBattery(role)||role==="drive")?[h("div",{class:"desk-battery-summary","aria-live":"polite",text:"Battery: "+(current.battery?.label||(canEditBattery(role)?"Assign in Electrical (measured starting voltage required)":"Awaiting Electrical"))+(current.battery?(measuredVoltage(current.battery.endVoltage)===null?" · Ending reading pending":" · Ending reading saved"):"")})]:[]),checks);
        if(roleWorkflow){
          const roles=h("div",{class:"crew-status","aria-label":"Pit crew sign-offs"},...ROLE_IDS.filter(r=>r!=="drive").map(r=>{
            const complete=crewRoleSigned(current,r),who=current.crew?.[r]?.by;
            return h("span",{class:complete?"crew-done":"crew-pending","data-crew-role":r,text:ROLES[r].label+": "+(complete?"✓ "+who:who?"Re-sign required":"Pending")});
          }));
          const finalStatus=h("div",{class:"crew-final-status",role:"status","aria-live":"polite","data-crew-role":"drive"});
          const finalTitle=h("strong",{text:"FINAL SIGN-OFF · DRIVE TEAM"});
          const finalDetail=h("span",{class:"crew-final-detail"});
          finalStatus.append(finalTitle,finalDetail);
          // Role-local retry appears only when all tasks are checked and a
          // signature is still pending (e.g. cancelled prompt). Admin keeps
          // direct sign-off controls; Drive keeps an explicit retry action.
          const signRoles=role==="all"?ROLE_IDS:role==="drive"?["drive"]:eligible(current,role)&&!crewRoleSigned(current,role)?[role]:[];
          const signButtons=h("div",{class:"crew-sign-actions"},...signRoles.map(r=>{
            const b=button(r==="drive"?"Final sign-off · Drive Team":"Sign off "+ROLES[r].label,()=>openRoleSignoff(current.id,r),"desk-button primary"+(r==="drive"?" crew-final-button":""));
            b.disabled=!eligible(current,r);
            if(r==="drive")b.setAttribute("aria-describedby","crew-final-detail");
            return b;
          }));
          finalDetail.id="crew-final-detail";
          updateFinalApproval=()=>{
            const blockers=driveApprovalBlockers(current,role,{junction:isJunctionTablet()});
            const complete=crewRoleSigned(current,"drive"), previous=Boolean(current.crew?.drive);
            finalStatus.classList.toggle("crew-final-done",complete);
            finalStatus.classList.toggle("crew-final-waiting",!complete&&blockers.length>0);
            const own=role==="drive"||role==="all";
            const detail=complete?"✓ "+current.crew.drive.by+" · Robot ready":
              (previous?"Re-sign required · ":"")+(blockers.length?blockers.join(" · "):own?"All prerequisites met. Enter initials and give final approval.":"All prerequisites met. Waiting for Drive Team at Central Junction.");
            finalDetail.textContent=detail;
            const b=signButtons.querySelector(".crew-final-button");
            if(b){b.disabled=blockers.length>0;b.hidden=role==="drive"&&complete;}
            considerDrivePrompt(current,role,blockers.length===0);
          };
          updateFinalApproval();
          main.append(progressSection,roles,finalStatus,...(signRoles.length?[signButtons]:[]));
        }else{
          main.append(progressSection,h("div",{class:"desk-signoff"},signed,h("div",{class:"desk-sign"},sign,button("Sign off",()=>{
            if(loadRole()!=="all")return;
            const latest=load(),match=latest.matches.find(m=>!m.finished);desk=latest;
            if(!match||match.id!==current.id||match.crew){message="Readiness changed; review the current match.";draw();return;}
            if(pendingBatteryReturns(latest.matches).length){message="Record outstanding ending voltages before sign-off.";draw();return;}
            if(!hasMeasuredMatchBattery(match)){message="Assign a Ready battery with a measured starting voltage before sign-off.";draw();return;}
            if(!match.checks.every(Boolean)||!clean(sign.value,60)){message="Complete all checks and enter initials.";draw();return;}
            match.signedBy=clean(sign.value,60);match.signedAt=appNow().toISOString();
            if(!persist()){desk=load();draw();return;}
            message="Readiness recorded.";draw();
          },"desk-button primary"))));
        }
        if(manage)main.append(button("Match complete → next",()=>finishMatch(current),"desk-button next"));

      }
      if(!current)considerDrivePrompt(null,role,false);
      considerElectricalPrompt(current,role);
      const list=h("div",{class:"desk-list"},h("h3",{text:"Match queue ("+desk.matches.filter(m=>m.finished).length+"/"+desk.matches.length+" complete)"}));
      desk.matches.forEach((m)=>{
        const row=h("div",{class:"desk-row"+(m===current?" current":"")+(m.finished?" finished":"")},h("span",{text:(m.finished?"✓ ":"")+m.label+" · "+(m.time||"TBD")+(m.alliance?" · "+m.alliance:"")+(m.battery&&(canEditBattery(role)||role==="drive")?" · "+m.battery.label:"")}),...(manage?[button("Edit",()=>editor(m)),button("Remove",()=>{if(m.battery&&!m.battery.endVoltage){message="Return or release the assigned battery before removing this match.";draw();return;}if(window.confirm("Remove "+m.label+"?")){desk.matches=desk.matches.filter(x=>x.id!==m.id);persist();draw();}},"desk-button danger")]:[]));list.append(row);
      });
      const file=h("input",{type:"file",accept:".csv,.json,text/csv,application/json",style:"display:none",onchange:async(e)=>{
        try{
          const f=e.target.files?.[0];if(!f)return;
          if(f.size>2*1024*1024)throw Error("Schedule file too large");
          importSchedule(f.name,await f.text());
        }catch(err){message=err.message;draw();}
      }});
      const scheduleWasOpen=Boolean(root.querySelector(".desk-schedule-panel:not([hidden])"));
      const schedulePanel=h("div",{class:"desk-schedule-panel",hidden:"",role:"group","aria-label":"Schedule setup"},makeInternetStatus(),
        h("div",{class:"desk-actions"},button("+ Add match",()=>editor(null),"desk-button primary"),
          button("Import CSV/JSON",()=>file.click()),button("Load TBA event",()=>importTba()),file),
        h("p",{class:"desk-message",text:"CSV columns: match,time,alliance,partners,opponents"}));
      const scheduleToggle=button("Schedule ▾",()=>{
        schedulePanel.hidden=!schedulePanel.hidden;
        scheduleToggle.setAttribute("aria-expanded",String(!schedulePanel.hidden));
      },"desk-button desk-schedule-toggle");
      scheduleToggle.setAttribute("aria-label","Schedule");
      schedulePanel.hidden=!scheduleWasOpen;
      scheduleToggle.setAttribute("aria-expanded",String(scheduleWasOpen));
      schedulePanel.addEventListener("keydown",e=>{if(e.key==="Escape"){schedulePanel.hidden=true;scheduleToggle.setAttribute("aria-expanded","false");scheduleToggle.focus();}});
      if(manage)heading.querySelector(".desk-heading-tools").append(scheduleToggle);
      root.replaceChildren(heading,...(message?[h("p",{class:"desk-message",role:"status",text:message})]:[]),...(manage?[schedulePanel]:[]),main,list);
    };
    const importSchedule=(filename,text)=>{
      if(!element.isConnected||!canManageMatch(loadRole()))return false;
      try{
        const name=String(filename||"").toLowerCase();
        if(!name.endsWith(".csv")&&!name.endsWith(".json"))throw Error("Choose a .csv or .json schedule file.");
        if(typeof text!=="string"||text.length>2*1024*1024)throw Error("Schedule file too large or unreadable.");
        const data=text.replace(/^\ufeff/,"");
        const raw=name.endsWith(".json")?JSON.parse(data)?.matches:parseCsv(data);
        validateSchedule(raw);
        if(!raw.length)throw Error("No valid matches found");
        const incoming=normalizeDesk({matches:raw}).matches;
        const previous=load();
        validateSchedule([...previous.matches,...incoming]);
        if(!window.confirm("Append "+incoming.length+" matches to the queue?")){message="Import cancelled.";desk=previous;draw();return false;}
        desk=normalizeDesk({...previous,matches:[...previous.matches,...incoming.map(m=>{
          const {battery,crew,fieldPlan,checklist,checklistState,...schedule}=m;void battery;void crew;void fieldPlan;
          return snapshotChecklist({...schedule,id:crypto.randomUUID(),checks:CHECKS.map(()=>false),signedAt:"",signedBy:"",finished:false},previous.roleChecklist);
        })]});
        if(!persist()){desk=previous;draw();return false;}
        message="Imported "+incoming.length+" matches.";draw();return true;
      }catch(err){message=err.message;draw();return false;}
    };
    window.PitCommandImportSchedule=importSchedule;
    const editor=(existing)=>{
      if(!canManageMatch(loadRole()))return;
      const draft=existing?structuredClone(existing):{id:crypto.randomUUID(),label:"",time:"",alliance:"",partners:"",opponents:"",checks:CHECKS.map(()=>false),signedBy:"",signedAt:"",finished:false};
      const sel=h("select",{"aria-label":"Alliance",onchange:(e)=>{draft.alliance=e.target.value;}},...["","red","blue"].map(v=>h("option",{value:v,text:v||"Unassigned"})));sel.value=draft.alliance;
      root.replaceChildren(h("h2",{text:existing?"Edit match":"Add match"}),input("Match number",draft.label,v=>draft.label=v,"Q12"),input("Scheduled time",draft.time,v=>draft.time=v,"10:45 AM"),h("label",{class:"desk-field"},h("span",{text:"Alliance"}),sel),input("Alliance partners",draft.partners,v=>draft.partners=v,"254, 1678"),input("Opponents",draft.opponents,v=>draft.opponents=v,""),...(existing?.battery?[h("p",{class:"desk-message",text:"Battery: "+existing.battery.label})]:[]),h("div",{class:"desk-actions"},button("Save",()=>{
        try{
          const key=matchLabelKey(draft.label);
          if(!key)throw Error("Match number is required.");
          // Allow editing at capacity and fixing old conflicting labels one at
          // a time. Do not mutate the prior match until storage has succeeded.
          if(!existing&&desk.matches.length>=MATCH_LIMIT)throw Error("Match queue limit is "+MATCH_LIMIT+". Export/archive existing records before adding more.");
          if(desk.matches.some(m=>m.id!==existing?.id&&matchLabelKey(m.label)===key))throw Error("Duplicate match "+clean(draft.label,30)+". Use a unique match number.");
          if(existing&&!existing.finished&&(existing.alliance!==draft.alliance||existing.partners!==draft.partners||existing.opponents!==draft.opponents)){
            delete draft.stations;
            clearCustomRole(draft,"drive");draft.checks[5]=false;draft.checks[6]=false;draft.signedBy="";draft.signedAt="";
            if(draft.crew){draft.crew={...draft.crew};delete draft.crew.drive;}
          }
          const previous=desk;
          desk=normalizeDesk({...previous,matches:existing?previous.matches.map(m=>m.id===existing.id?draft:m):[...previous.matches,snapshotChecklist(draft,previous.roleChecklist)]});
          if(!persist())desk=previous;
        }catch(err){message=err.message;}
        draw();
      },"desk-button primary"),button("Cancel",draw)));
    };
    const refreshBatteries=()=>{if(!element.isConnected){window.removeEventListener(NOTES_EVENT,refreshBatteries);return;}if(!root.contains(document.activeElement))draw();};
    const refreshMatchReadings=event=>{
      if(!element.isConnected){window.removeEventListener(BATTERY_MATCH_EVENT,refreshMatchReadings);return;}
      if(event.detail?.source==="roster"){desk=load();draw();}
    };
    const refreshEventName=()=>{
      if(!element.isConnected){window.removeEventListener(EVENT_NAME_CHANGED,refreshEventName);return;}
      desk.name=getEventName();
      if(!root.querySelector('[aria-label="Match number"]'))draw();
    };
    const refreshRole=()=>{if(!element.isConnected){window.removeEventListener(ROLE_EVENT,refreshRole);return;}clearPending();driveReadiness={key:null,ready:false};electricalReadiness={key:null,ready:false};desk=load();draw();};
    registerPitRefresh(element,changes=>{
      if(!changes.event&&!(canEditBattery(loadRole())&&changes.sections.includes("batteries")))return;
      const scroll=root.scrollTop;
      const scheduleOpen=Boolean(root.querySelector(".desk-schedule-panel:not([hidden])"));
      desk=load();
      if(changes.event)message="";
      draw();
      if(scheduleOpen){
        const panel=root.querySelector(".desk-schedule-panel"),toggle=root.querySelector(".desk-schedule-toggle");
        if(panel&&toggle){panel.hidden=false;toggle.setAttribute("aria-expanded","true");}
      }
      root.scrollTop=scroll;
    });
    const refreshJunctionRole=()=>{if(!element.isConnected){window.removeEventListener(JUNCTION_ROLE_EVENT,refreshJunctionRole);return;}desk=load();draw();updateFinalApproval();};
    const onSignoffRequest=event=>{if(!element.isConnected){window.removeEventListener(ROLE_SIGNOFF_REQUEST,onSignoffRequest);clearPending();return;}queueAutoSignoff(event.detail?.matchId,event.detail?.role);};
    window.addEventListener(ROLE_SIGNOFF_REQUEST,onSignoffRequest);
    window.addEventListener(JUNCTION_ROLE_EVENT,refreshJunctionRole);
    window.addEventListener(ROLE_EVENT,refreshRole);
    window.addEventListener(EVENT_NAME_CHANGED,refreshEventName);
    window.addEventListener(BATTERY_MATCH_EVENT,refreshMatchReadings);
    window.addEventListener(NOTES_EVENT,refreshBatteries);
    draw();
  }};
}
export function installBackupApi() {
  window.PitCommandBatteryCsv=currentBatteryCsv;
  window.PitCommandBackup=()=>({format:"team6344-pitcommand-v7",date:appNow().toISOString(),event:load(),notes:loadNotes()});
  window.PitCommandRestore=(backup,{silentNotes=false}={})=>{
    if(!["team6344-pitcommand-v1","team6344-pitcommand-v2","team6344-pitcommand-v3","team6344-pitcommand-v4","team6344-pitcommand-v5","team6344-pitcommand-v6","team6344-pitcommand-v7"].includes(backup?.format)||!Array.isArray(backup.event?.matches)||!backup.notes||!LEGACY_SECTIONS.every(k=>Array.isArray(backup.notes[k])))return false;
    try{
      const incoming=backup.notes,prior=loadNotes();
      // Old backups predate inventory. Preserve existing inventory instead
      // of treating omitted arrays as a command to erase the ledger.
      if(["team6344-pitcommand-v6","team6344-pitcommand-v7"].includes(backup.format)&&INVENTORY_SECTIONS.some(k=>!Array.isArray(incoming[k])))return false;
      if(backup.format==="team6344-pitcommand-v7"&&BATTERY_HEALTH_SECTIONS.some(k=>!Array.isArray(incoming[k])))return false;
      const optional=[...INVENTORY_SECTIONS,...BATTERY_HEALTH_SECTIONS];
      const sectionLimit=k=>BATTERY_HEALTH_SECTIONS.includes(k)?healthSectionLimit(k):inventorySectionLimit(k);
      const notes={version:2,...Object.fromEntries(SECTIONS.map(k=>{
        const source=incoming[k]??(optional.includes(k)?prior[k]:[]);
        if(!Array.isArray(source))throw Error("Invalid backup records");
        if(optional.includes(k)&&source.length>sectionLimit(k))throw Error("Backup exceeds record limit");
        return [k,source.slice(0,sectionLimit(k)).filter(x=>x&&typeof x==="object").map(x=>normalizeItem(k,x))];
      }))};
      // Pre-health backups retain the newer health ledger, including any
      // roster entries referenced by that ledger that did not yet exist.
      if(backup.format!=="team6344-pitcommand-v7"){
        const required=new Set([...notes.batteryHealth.map(p=>p.id),...notes.batteryTests.map(t=>t.batteryId)]);
        for(const b of prior.batteries)if(required.has(b.id)&&!notes.batteries.some(x=>x.id===b.id))notes.batteries.push(b);
      }
      validateInventory(notes);validateBatteryHealth(notes);assertRetiredPreserved(prior,notes);
      const event=normalizeDesk(backup.event);
      if(event.matches.some(m=>m.battery&&!m.battery.endVoltage&&!healthAllowsCompetition(notes,m.battery.id)))return false;
      return save(event) && saveNotes(notes,{notify:!silentNotes});
    }catch{return false;}
  };
}
