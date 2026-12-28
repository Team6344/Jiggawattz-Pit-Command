import { registerPitRefresh, refreshCommittedPitData } from "../../core/pitRefresh.js";
import { appNow, isJunctionTablet, JUNCTION_ROLE_EVENT } from "../../core/junctionTime.js";
/* Jiggawattz Pit Command: local event schedule and per-match readiness. GPL-3.0. */
import { CHECK_LABELS as CHECKS, LEGACY_CHECK_COUNT, loadRole, ROLE_EVENT, ROLE_IDS, ROLES, ownsCheck, canEditBattery, canManageMatch, normalizeCrew, crewReady, crewRoleSigned, driveApprovalBlockers, setCrewCheck, ensureCrew, invalidateElectrical, signCrew } from "../../core/pitRoles.js";
import { config } from "../../../config.js";
import { readJson, writeJson } from "../../core/storage.js";
import { loadNotes, saveNotes, normalizeItem, availableBatteries, saveBatteryReadings, NOTES_EVENT, SECTIONS } from "../../data/pitNotes.js";

import { installVoltageInputGuard } from "../../ui/voltageInput.js";
import { currentBatteryCsv } from "../../data/batteryCsv.js";
import { measuredVoltage, normalizeBatteryLog, BATTERY_MATCH_EVENT, EVENT_DESK_KEY } from "../../data/batteryWorkflow.js";

const KEY = EVENT_DESK_KEY;
const clean = (value, length = 100) => String(value ?? "").trim().slice(0, length);
export function normalizeDesk(raw,{legacyChecks=false}={}) {
  const labels=legacyChecks?CHECKS.slice(0,LEGACY_CHECK_COUNT):CHECKS;
  const matches = Array.isArray(raw?.matches) ? raw.matches.slice(0, 250).map((m, i) => ({
    id: clean(m.id || String(i), 120), label: clean(m.label, 30), time: clean(m.time, 30),
    alliance: ["red", "blue"].includes(m.alliance) ? m.alliance : "",
    partners: clean(m.partners), opponents: clean(m.opponents),
    checks: labels.map((_, n) => Boolean(m.checks?.[n])), signedBy: clean(m.signedBy, 60),
    finished: Boolean(m.finished), signedAt: clean(m.signedAt, 40),
    ...(normalizeBatteryLog(m.battery) ? { battery: normalizeBatteryLog(m.battery) } : {}),
    ...(normalizeCrew(m.crew) ? {crew:normalizeCrew(m.crew)} : {}),
  })).filter((m)=>m.label) : [];
  for(const m of matches)if(m.crew){
    m.signedBy=crewReady(m,legacyChecks)?m.crew.drive.by:"";
    m.signedAt=crewReady(m,legacyChecks)?m.crew.drive.at:"";
  }
  return {name: clean(raw?.name, 120), matches};
}
const load = () => normalizeDesk(readJson(KEY, {}));
const save = (desk) => writeJson(KEY, normalizeDesk(desk));
const EVENT_NAME_CHANGED = "jiggagrid:event-name-changed";
export const getEventName = () => load().name;
const TASK_ROLE_BY_SECTION={tasks:"mechanical",parts:"mechanical",checkins:"controls",field:"drive"};
export function getCurrentMatchTasks(section){
  const role=loadRole(), taskRole=role==="all"?TASK_ROLE_BY_SECTION[section]:role;
  if(!["mechanical","controls","drive"].includes(taskRole))return null;
  const current=load().matches.find(m=>!m.finished);
  return {matchId:current?.id||"",label:current?.label||"",tasks:ROLES[taskRole].checks.filter(i=>i>=LEGACY_CHECK_COUNT).map(i=>({index:i,label:CHECKS[i],checked:Boolean(current?.checks[i])}))};
}
// Resolve against saved current match on every interaction; a stale lower
// card may not check the next match or another crew role inadvertently.
export function setCurrentMatchTask(expectedId,index,value){
  const role=loadRole(),desk=load(),current=desk.matches.find(m=>!m.finished);
  if(!current||!expectedId||current.id!==expectedId||!Number.isInteger(index)||index<LEGACY_CHECK_COUNT||!ownsCheck(role,index))return false;
  if(Boolean(current.checks[index])===Boolean(value))return true;
  if(!setCrewCheck(current,role,index,Boolean(value))||!save(desk))return false;
  refreshCommittedPitData({event:true,sections:[]});
  return true;
}
export function setEventName(value) {
  const desk=load(), name=clean(value,120);
  if(desk.name===name)return true;
  desk.name=name;
  if(!save(desk))return false;
  window.dispatchEvent(new CustomEvent(EVENT_NAME_CHANGED));
  return true;
}
export function isReady(m) { return m?.crew?crewReady(m):Boolean(m && m.signedBy && (m.finished?m.checks?.slice(0,LEGACY_CHECK_COUNT).every(Boolean):m.checks?.length === CHECKS.length && m.checks.every(Boolean))); }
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
  const matches=lines.map((line,i)=>{const values=row(line); const get=(name)=>values[header.indexOf(name)]||"";return {id:"csv-"+i,label:get("match"),time:get("time"),alliance:get("alliance").toLowerCase(),partners:get("partners"),opponents:get("opponents")};});
  return normalizeDesk({matches}).matches;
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
    return [{id:m.key,label,time:Number.isFinite(stamp)?new Date(stamp*1000).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"",alliance,partners:own.filter(t=>t!==teamKey).map(t=>t.replace(/^frc/,"")).join(", "),opponents:other.map(t=>t.replace(/^frc/,"")).join(", "),sort:stamp??m.match_number}];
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
    const batteryPicker=match=>{
      const log=match.battery;
      const ready=log?[]:availableBatteries(loadNotes(),desk.matches);
      const measured=ready.some(b=>measuredVoltage(b.nextStartVoltage)!==null);
      const select=h("select",{"aria-label":"Match battery",disabled:!canEditBattery(loadRole())||(log?Boolean(log.endVoltage):!ready.length)},
        ...(log?[h("option",{value:log.id,text:log.label}),...(!log.endVoltage?[h("option",{value:"",text:"Release unused battery…"})]:[])]:
          [h("option",{value:"",text:ready.length?(measured?"Choose a ready battery":"Save starting voltage in Batteries"):"No ready batteries"}),...ready.map(b=>{const valid=measuredVoltage(b.nextStartVoltage)!==null;return h("option",{value:b.id,disabled:!valid,text:b.label+(valid?"":" · needs starting voltage")});})]));
      select.value=log?.id||"";
      const info=h("p",{class:"desk-message",role:"status","data-battery-message":"",hidden:""});
      const warn=text=>{info.textContent=text;info.hidden=false;select.value=log?.id||"";};
      select.addEventListener("change",()=>{
        if(!canEditBattery(loadRole())){warn("Electrical manages match batteries.");return;}
        if(log){
          if(select.value!==""||log.endVoltage){select.value=log.id;return;}
          if(!window.confirm("Release "+log.label+" only if it was NOT used in this match?")){select.value=log.id;return;}
          const before=structuredClone(match);
          if(loadRole()!=="all")ensureCrew(match);
          delete match.battery;invalidateElectrical(match);
          if(persist()){usageChanged();draw();}
          else{desk=load();Object.assign(match,before);warn(message);draw();}
          return;
        }
        if(!select.value)return;
        const b=availableBatteries(loadNotes(),desk.matches).find(b=>b.id===select.value),v=measuredVoltage(b?.nextStartVoltage);
        if(!b){warn("Choose an available Ready battery.");return;}
        if(v===null){warn("Save the starting reading in Batteries first.");return;}
        const before=structuredClone(match);
        if(loadRole()!=="all")ensureCrew(match);
        match.battery={id:b.id,label:b.label,startVoltage:v,endVoltage:"",assignedAt:appNow().toISOString(),returnedAt:""};
        invalidateElectrical(match);
        if(persist()){usageChanged();draw();}
        else{desk=load();Object.assign(match,before);warn(message);draw();}
      });
      return h("div",{class:"desk-battery-picker"},h("label",{class:"desk-field desk-battery-select"},h("span",{text:"Match battery"}),select),info);
    };
    const completionPermission=()=>canManageMatch(loadRole())&&(loadRole()!=="drive"||isJunctionTablet());
    const junctionRequired="Only Drive Team at the Central Junction advances matches. Check Sync Settings.";
    const endingRequired=match=>"Electrical must save the ending voltage for "+match.label+" ("+match.battery.label+") before Drive Team completes the match. Sync and check Ending reading status.";
    const advanceMatch=matchId=>{
      const latest=load(), current=latest.matches.find(m=>!m.finished);desk=latest;
      if(!completionPermission()){message=junctionRequired;draw();return;}
      if(!current||current.id!==matchId){message="Match changed. Review the current match.";draw();return;}
      // Recheck at commit time, not just when the confirmation opened.
      if(loadRole()==="drive"&&current.battery&&measuredVoltage(current.battery.endVoltage)===null){message=endingRequired(current);draw();return;}
      current.finished=true;
      if(!save(latest)){message="Could not complete the match. Retry.";draw();return;}
      desk=latest;message="Match "+current.label+" completed.";usageChanged();draw();
    };
    const promptEndingVoltage=match=>{
      if(root.querySelector(".desk-end-dialog"))return;
      const log=match.battery;
      const dialog=h("dialog",{class:"desk-end-dialog","aria-label":"Record ending voltage"});
      const field=h("input",{type:"number",inputmode:"decimal",min:"0",max:"20",step:"0.001",autocomplete:"off","aria-label":"Ending voltage (V)","data-end-match-voltage":"",placeholder:"Not recorded"});
      const info=h("p",{class:"desk-message",role:"status","aria-live":"polite"});
      const dismiss=()=>{if(typeof dialog.close==="function"&&dialog.open)dialog.close();dialog.remove();};
      const submit=()=>{
        const end=measuredVoltage(field.value);
        if(end===null){info.textContent="Enter the actual ending voltage (0–20 V).";field.focus();return;}
        const result=saveBatteryReadings(log.id,match.id,log.startVoltage,end,{completeMatch:true});
        if(!result.ok){info.textContent=result.message;return;}
        // The shared save writes both the reading and completion to the
        // same match log; the roster event may already have redrawn this card.
        dismiss();desk=load();message=result.message;draw();
      };
      field.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();submit();}});
      dialog.append(h("h3",{text:"Finish "+match.label+" · "+log.label}),
        h("p",{text:"Measure the battery before putting it on the charger."}),
        h("label",{class:"desk-field"},h("span",{text:"Ending voltage (V)"}),field),info,
        h("div",{class:"desk-actions"},button("Save & next match",submit,"desk-button primary"),button("Cancel",dismiss)),
        button("Record later",()=>{
          if(!window.confirm("Advance without an ending reading? The battery remains reserved until recorded in Batteries."))return;
          dismiss();advanceMatch(match.id);
        }));
      dialog.addEventListener("cancel",event=>{event.preventDefault();dismiss();});
      root.append(dialog);
      if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
      field.focus();
    };
    const confirmDriveCompletion=match=>{
      if(root.querySelector(".desk-complete-dialog"))return;
      const dialog=h("dialog",{class:"desk-end-dialog desk-complete-dialog","aria-label":"Complete match"});
      const dismiss=()=>{if(typeof dialog.close==="function"&&dialog.open)dialog.close();dialog.remove();};
      const detail=match.battery?"Ending reading saved for "+match.battery.label+".":"No battery was assigned. Complete without a battery log?";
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
      if(match.battery&&measuredVoltage(match.battery.endVoltage)===null){
        if(!canEditBattery(role)){message=endingRequired(match);draw();return;}
        draw();promptEndingVoltage(match);return;
      }
      if(role==="drive"){draw();confirmDriveCompletion(match);return;}
      if(!match.battery&&loadNotes().batteries.some(b=>b.label.trim())){
        if(!window.confirm("No battery was assigned. Complete this match without a battery log?"))return;
      }else if(!window.confirm("Mark "+match.label+" completed and advance to the next match?"))return;
      advanceMatch(match.id);
    };
    const importTba=async()=>{
      if(!canManageMatch(loadRole()))return;
      const eventCode=clean(window.prompt("Enter the TBA event code (e.g. 2027miya). Internet is needed only for this import.")||"",30);
      if(!eventCode)return;
      if(!/^\d{4}[a-z0-9]+$/i.test(eventCode)){message="Enter a valid TBA event code.";draw();return;}
      const key=String(config.tbaapikey||"").trim();
      if(!key){message="Optional TBA import needs a read API key in Settings.";draw();return;}
      message="Downloading event schedule…";draw();
      try{
        const headers={"X-TBA-Auth-Key":key}; const api="https://www.thebluealliance.com/api/v3";
        const [a,b]=await Promise.all([fetch(api+"/event/"+eventCode,{headers}),fetch(api+"/team/frc"+config.teamNumber+"/event/"+eventCode+"/matches/simple",{headers})]);
        if(!a.ok||!b.ok)throw Error("TBA returned "+a.status+"/"+b.status);
        const event=await a.json();const matches=matchesFromTba(await b.json(),config.teamNumber);
        if(!matches.length)throw Error("No Team "+config.teamNumber+" matches published. Try again once the schedule is available.");
        if(!window.confirm("Import "+matches.length+" matches? Existing match records will be kept.")){message="Import cancelled.";draw();return;}
        const ids=new Set(desk.matches.map(m=>m.id));
        const additions=matches.filter(m=>!ids.has(m.id));desk.name=event.name||eventCode;desk.matches.push(...additions);desk=normalizeDesk(desk);persist();message="Imported "+additions.length+" new matches.";draw();
      }catch(err){message="Could not import: "+err.message;draw();}
    };
    let updateFinalApproval=()=>{};
    const draw=()=>{
      updateFinalApproval=()=>{};
      const role=loadRole(), manage=canManageMatch(role);
      const current=desk.matches.find(m=>!m.finished);
      const ready=isReady(current);
      const status=h("div",{class:"desk-status "+(ready?"good":"not-ready"),role:"status",text:current?(ready?"SIGNED OFF · ROBOT READY":"ROBOT NOT READY"):"NO UPCOMING MATCH"});
      const heading=h("div",{class:"desk-heading"},
        h("div",{class:"desk-heading-name"},h("strong",{text:"Event desk"}),...(desk.name?[h("span",{class:"desk-event-name",text:desk.name,title:desk.name})]:[])),
        h("div",{class:"desk-heading-tools"},h("span",{class:"desk-offline",text:"Offline"})));
      const matchTitle=h("div",{class:"desk-match-title"},h("span",{text:current?"NEXT MATCH":"MATCH QUEUE"}),h("h2",{text:current?current.label:"Add or import a match"}));
      const matchTop=h("div",{class:"desk-match-top"},matchTitle,status);
      const matchHeader=h("div",{class:"desk-match-header"+(current?"":" no-match")},matchTop);
      const main=h("div",{class:"desk-current"},matchHeader);
      if(current) {
        const roleWorkflow=role!=="all"||Boolean(current.crew);
        const signed=h("span",{class:"desk-signed",text:ready?"Signed by "+(current.crew?.drive?.by||current.signedBy):"Not signed off"});
        const progress=h("progress",{class:"desk-progress",max:CHECKS.length,value:current.checks.filter(Boolean).length,"aria-label":"Readiness checks complete"});
        const count=h("span",{class:"desk-check-count","aria-live":"polite",text:current.checks.filter(Boolean).length+" / "+CHECKS.length+" complete"});
        const sign=h("input",{placeholder:"Student initials / name","aria-label":"Sign-off initials",value:roleWorkflow?"":current.signedBy});
        const alliance=h("span",{class:"desk-alliance "+(current.alliance||"unassigned"),text:current.alliance?current.alliance.toUpperCase()+" ALLIANCE":"ALLIANCE TBD"});
        matchTitle.append(h("div",{class:"desk-match-meta"},alliance,h("span",{class:"desk-match-time",text:current.time||"Time TBD"})));
        matchHeader.append(h("div",{class:"desk-teams"},h("div",{},h("span",{text:"Partners"}),h("strong",{text:current.partners||"TBD"})),h("div",{},h("span",{text:"Opponents"}),h("strong",{text:current.opponents||"TBD"}))));
        const checks=h("div",{class:"desk-checks"});
        CHECKS.forEach((label,index)=>{
          if(index>=LEGACY_CHECK_COUNT)return;
          checks.append(h("label",{class:"desk-check"},h("input",{type:"checkbox",class:"desk-checkbox",checked:current.checks[index],disabled:!ownsCheck(role,index),onchange:(e)=>{
          const before=structuredClone(current);
          if(!setCrewCheck(current,loadRole(),index,e.target.checked))return;
          if(before.signedBy)sign.value="";
          if(!persist()){desk=load();Object.assign(current,before);}
          // Do not rebuild an active check's DOM; keep keyboard/touch focus.
          status.className="desk-status not-ready";status.textContent="ROBOT NOT READY";signed.textContent="Not signed off";
          progress.value=current.checks.filter(Boolean).length;count.textContent=progress.value+" / "+CHECKS.length+" complete";
          if(roleWorkflow)draw();
        }}),h("span",{text:label})));});
        const progressSection=h("div",{class:"desk-readiness"},h("div",{class:"desk-section-heading"},h("h3",{text:"Robot readiness"}),count),progress,...(canEditBattery(role)?[batteryPicker(current)]:role==="drive"?[h("div",{class:"desk-battery-summary","aria-live":"polite",text:"Battery: "+(current.battery?.label||"Awaiting Electrical")+(current.battery?(measuredVoltage(current.battery.endVoltage)===null?" · Ending reading pending":" · Ending reading saved"):"")})]:[]),checks);
        if(roleWorkflow){
          const roles=h("div",{class:"crew-status","aria-label":"Pit crew sign-offs"},...ROLE_IDS.filter(r=>r!=="drive").map(r=>{
            const complete=crewRoleSigned(current,r),who=current.crew?.[r]?.by;
            return h("span",{class:complete?"crew-done":"crew-pending","data-crew-role":r,text:ROLES[r].label+": "+(complete?"✓ "+who:who?"Re-sign required":"Pending")});
          }));
          const finalStatus=h("div",{class:"crew-final-status",role:"status","aria-live":"polite","data-crew-role":"drive"});
          const finalTitle=h("strong",{text:"FINAL SIGN-OFF · DRIVE TEAM"});
          const finalDetail=h("span",{class:"crew-final-detail"});
          finalStatus.append(finalTitle,finalDetail);
          const signRoles=role==="all"?ROLE_IDS:[role];
          const signButtons=h("div",{class:"crew-sign-actions"},...signRoles.map(r=>{
            const b=button(r==="drive"?"Final sign-off · Drive Team":"Sign off "+ROLES[r].label,()=>{
              const before=structuredClone(current);
              const result=signCrew(current,loadRole(),r,sign.value,{junction:isJunctionTablet(),hasBatteries:loadNotes().batteries.some(b=>b.label.trim())});
              if(result.ok&&!persist()){desk=load();Object.assign(current,before);message="Could not save sign-off.";}else message=result.message;
              draw();
            },"desk-button primary"+(r==="drive"?" crew-final-button":""));
            if(r==="drive")b.setAttribute("aria-describedby","crew-final-detail");
            return b;
          }));
          finalDetail.id="crew-final-detail";
          updateFinalApproval=()=>{
            const blockers=driveApprovalBlockers(current,role,{junction:isJunctionTablet(),hasBatteries:loadNotes().batteries.some(b=>b.label.trim())});
            const complete=crewRoleSigned(current,"drive"), previous=Boolean(current.crew?.drive);
            finalStatus.classList.toggle("crew-final-done",complete);
            finalStatus.classList.toggle("crew-final-waiting",!complete&&blockers.length>0);
            const own=role==="drive"||role==="all";
            const detail=complete?"✓ "+current.crew.drive.by+" · Robot ready":
              (previous?"Re-sign required · ":"")+(blockers.length?blockers.join(" · "):own?"All prerequisites met. Enter initials and give final approval.":"All prerequisites met. Waiting for Drive Team at Central Junction.");
            finalDetail.textContent=detail;
            const b=signButtons.querySelector(".crew-final-button");
            if(b)b.disabled=blockers.length>0;
          };
          updateFinalApproval();
          main.append(progressSection,roles,finalStatus,h("div",{class:"desk-signoff"},h("div",{class:"desk-sign"},sign),signButtons));
        }else{
          main.append(progressSection,h("div",{class:"desk-signoff"},signed,h("div",{class:"desk-sign"},sign,button("Sign off",()=>{
            if(loadRole()!=="all")return;
            if(loadNotes().batteries.some(b=>b.label.trim())&&!current.battery){message="Save the starting reading in Batteries and select a ready battery before sign-off.";draw();return;}
            if(!current.checks.every(Boolean)||!clean(sign.value,60)){message="Complete all checks and enter initials.";draw();return;}
            current.signedBy=clean(sign.value,60);current.signedAt=appNow().toISOString();persist();message="Readiness recorded.";draw();
          },"desk-button primary"))));
        }
        if(manage)main.append(button("Match complete → next",()=>finishMatch(current),"desk-button next"));

      }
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
      const schedulePanel=h("div",{class:"desk-schedule-panel",hidden:"",role:"group","aria-label":"Schedule setup"},
        h("div",{class:"desk-actions"},button("+ Add match",()=>editor(null),"desk-button primary"),
          button("Import CSV/JSON",()=>file.click()),button("Load TBA event",importTba),file),
        h("p",{class:"desk-message",text:"CSV columns: match,time,alliance,partners,opponents"}));
      const scheduleToggle=button("Schedule ▾",()=>{
        schedulePanel.hidden=!schedulePanel.hidden;
        scheduleToggle.setAttribute("aria-expanded",String(!schedulePanel.hidden));
      },"desk-button desk-schedule-toggle");
      scheduleToggle.setAttribute("aria-label","Schedule");
      scheduleToggle.setAttribute("aria-expanded","false");
      schedulePanel.addEventListener("keydown",e=>{if(e.key==="Escape"){schedulePanel.hidden=true;scheduleToggle.setAttribute("aria-expanded","false");scheduleToggle.focus();}});
      if(manage)heading.querySelector(".desk-heading-tools").append(scheduleToggle);
      root.replaceChildren(heading,...(manage?[schedulePanel]:[]),main,...(message?[h("p",{class:"desk-message",role:"status",text:message})]:[]),list);
    };
    const importSchedule=(filename,text)=>{
      if(!element.isConnected||!canManageMatch(loadRole()))return false;
      try{
        const name=String(filename||"").toLowerCase();
        if(!name.endsWith(".csv")&&!name.endsWith(".json"))throw Error("Choose a .csv or .json schedule file.");
        if(typeof text!=="string"||text.length>2*1024*1024)throw Error("Schedule file too large or unreadable.");
        const data=text.replace(/^\ufeff/,"");
        const incoming=name.endsWith(".json")?normalizeDesk(JSON.parse(data)).matches:parseCsv(data);
        if(!incoming.length)throw Error("No valid matches found");
        if(!window.confirm("Append "+incoming.length+" matches to the queue?")){message="Import cancelled.";draw();return false;}
        const previous=desk;
        desk=normalizeDesk({...desk,matches:[...desk.matches,...incoming.map(m=>{
          const {battery,crew,...schedule}=m;void battery;void crew;
          return {...schedule,id:crypto.randomUUID(),checks:CHECKS.map(()=>false),signedAt:"",signedBy:"",finished:false};
        })]});
        if(!persist()){desk=previous;draw();return false;}
        message="Imported "+incoming.length+" matches.";draw();return true;
      }catch(err){message=err.message;draw();return false;}
    };
    window.PitCommandImportSchedule=importSchedule;
    const editor=(existing)=>{
      if(!canManageMatch(loadRole()))return;
      const draft=existing?{...existing,checks:[...existing.checks]}:{id:crypto.randomUUID(),label:"",time:"",alliance:"",partners:"",opponents:"",checks:CHECKS.map(()=>false),signedBy:"",signedAt:"",finished:false};
      const sel=h("select",{"aria-label":"Alliance",onchange:(e)=>{draft.alliance=e.target.value;}},...["","red","blue"].map(v=>h("option",{value:v,text:v||"Unassigned"})));sel.value=draft.alliance;
      root.replaceChildren(h("h2",{text:existing?"Edit match":"Add match"}),input("Match number",draft.label,v=>draft.label=v,"Q12"),input("Scheduled time",draft.time,v=>draft.time=v,"10:45 AM"),h("label",{class:"desk-field"},h("span",{text:"Alliance"}),sel),input("Alliance partners",draft.partners,v=>draft.partners=v,"254, 1678"),input("Opponents",draft.opponents,v=>draft.opponents=v,""),...(existing?.battery?[h("p",{class:"desk-message",text:"Battery: "+existing.battery.label})]:[]),h("div",{class:"desk-actions"},button("Save",()=>{if(!clean(draft.label,30)){message="Match number is required.";draw();return;}if(existing)Object.assign(existing,draft);else desk.matches.push(draft);persist();draw();},"desk-button primary"),button("Cancel",draw)));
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
    const refreshRole=()=>{if(!element.isConnected){window.removeEventListener(ROLE_EVENT,refreshRole);return;}desk=load();draw();};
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
    const refreshJunctionRole=()=>{if(!element.isConnected){window.removeEventListener(JUNCTION_ROLE_EVENT,refreshJunctionRole);return;}updateFinalApproval();};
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
  window.PitCommandBackup=()=>({format:"team6344-pitcommand-v2",date:appNow().toISOString(),event:load(),notes:loadNotes()});
  window.PitCommandRestore=(backup,{silentNotes=false}={})=>{
    if(!["team6344-pitcommand-v1","team6344-pitcommand-v2"].includes(backup?.format)||!Array.isArray(backup.event?.matches)||!backup.notes||!SECTIONS.every(k=>Array.isArray(backup.notes[k])))return false;
    const notes={version:2,...Object.fromEntries(SECTIONS.map(k=>[k,backup.notes[k].slice(0,1000).filter(x=>x&&typeof x==="object").map(x=>normalizeItem(k,x))]))};
    return save(normalizeDesk(backup.event)) && saveNotes(notes,{notify:!silentNotes});
  };
}
