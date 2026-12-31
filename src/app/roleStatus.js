// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import { loadRole, ROLE_EVENT, ROLES, crewRoleSigned, preDriveReady, normalizeRole } from "../core/pitRoles.js";
import { PIT_RECORDS_EVENT, readJson } from "../core/storage.js";
import { isJunctionTablet, JUNCTION_ROLE_EVENT } from "../core/junctionTime.js";
import { EVENT_DESK_KEY } from "../data/batteryWorkflow.js";
import { normalizeDesk, isReady } from "../cards/builtin/eventDeskCard.js";
import { setNativeRoleStatus, wakeNativeSync, reportNativeCrewRole } from "./touchSize.js";

// Derive the border only from the persisted current match, not a mounted card
// or a previous match's sign-off. Admin reflects overall readiness.
export function roleSignoffStatus(desk, role, junction=isJunctionTablet()){
  const current=normalizeDesk(desk).matches.find(m=>!m.finished);
  if(!current)return "idle";
  role=normalizeRole(role);
  if((role==="all"?isReady(current):crewRoleSigned(current,role)))return "signed";
  if(junction&&(role==="all"||role==="drive")&&preDriveReady(current))return "crew-ready";
  return "pending";
}
export function installRoleStatus(){
  const refresh=()=>{
    let state="idle";
    const role=loadRole();
    reportNativeCrewRole(role);
    try{state=roleSignoffStatus(readJson(EVENT_DESK_KEY,{}),role);}catch{/* invalid data never appears green */}
    setNativeRoleStatus(state);
    const badge=document.getElementById("pitCrewRoleBadge");
    if(badge){
      const label=ROLES[role].label+": "+(state==="signed"?"signed off":state==="crew-ready"?"crew signed off; awaiting Drive Team":state==="pending"?"sign-off pending":"no upcoming match");
      badge.title=label;badge.setAttribute("aria-label",label);
    }
  };
  const onRecords=e=>{if(e.detail===EVENT_DESK_KEY)refresh();wakeNativeSync();};
  const onStorage=e=>{if(e.key===EVENT_DESK_KEY||e.key===null)refresh();};
  // In fields that save while editing, the native scheduler checks the actual
  // focus state again. Blur wakes it without bypassing its revision/backoff.
  const onBlur=()=>window.setTimeout(wakeNativeSync,0);
  window.addEventListener(ROLE_EVENT,refresh);
  window.addEventListener(JUNCTION_ROLE_EVENT,refresh);
  window.addEventListener(PIT_RECORDS_EVENT,onRecords);
  window.addEventListener("storage",onStorage);
  document.addEventListener("focusout",onBlur);
  refresh();
  return ()=>{
    window.removeEventListener(ROLE_EVENT,refresh);
    window.removeEventListener(JUNCTION_ROLE_EVENT,refresh);
    window.removeEventListener(PIT_RECORDS_EVENT,onRecords);
    window.removeEventListener("storage",onStorage);
    document.removeEventListener("focusout",onBlur);
  };
}
