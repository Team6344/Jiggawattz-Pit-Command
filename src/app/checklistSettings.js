// SPDX-License-Identifier: GPL-3.0-only
import {editableChecklist,newChecklist,normalizeChecklist,DEFAULT_CHECKLIST} from "../core/roleChecklists.js";
import {ROLE_IDS,ROLES,canManageMatch,loadRole,ROLE_EVENT} from "../core/pitRoles.js";
import {isJunctionTablet,JUNCTION_ROLE_EVENT} from "../core/junctionTime.js";
import {getScoutingDesk,saveRoleChecklist} from "../cards/builtin/eventDeskCard.js";
const canEdit=()=>isJunctionTablet()&&canManageMatch(loadRole());
export function setupChecklistEditor(){
 const host=document.getElementById("roleChecklistSettings"),open=document.getElementById("openRoleChecklists");
 if(!host||!open)return;
 let draft=null,role="mechanical",review=null,original="",message="";
 const h=(tag,text,props={})=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;for(const [k,v] of Object.entries(props)){if(k==="class")el.className=v;else if(k==="disabled")el.disabled=v;else el.setAttribute(k,v);}return el;};
 const button=(label,fn,disabled=false)=>{const b=h("button",label,{type:"button",class:"settings-action-button",disabled});b.onclick=fn;return b;};
 const update=()=>{
  open.hidden=!canEdit();
  if(!canEdit()){host.hidden=true;draft=review=null;host.replaceChildren();}
 };
 const render=()=>{
  if(!draft||!canEdit()){update();return;}
  host.replaceChildren(h("h4","Role checklists"),h("p","Changes apply only to future, untouched matches. The current match and completed history keep their existing checklist. Electrical may have zero additional checks, but always requires a measured battery.",{class:"settings-description"}));
  const status=h("p",message,{class:"settings-feedback",role:"status"});
  if(review){
   host.append(h("h4","Review before saving"));
   for(const r of ROLE_IDS){const list=h("ol");for(const c of review.roles[r])list.append(h("li",c.label));if(r==="electrical")list.append(h("li","Battery assigned + start voltage (required automatically)"));host.append(h("strong",ROLES[r].label),list);}
   host.append(status,button("Save checklist for future matches",()=>{
    if(!canEdit()){update();return;}
    if(JSON.stringify(getScoutingDesk().roleChecklist||null)!==original){message="Checklist changed. Close and reopen to review the latest version.";render();return;}
    try{if(!saveRoleChecklist(review))throw Error("Could not save. Check Junction mode and storage.");host.hidden=true;draft=review=null;open.textContent="Role checklists · saved";}catch(e){message=e.message;render();}
   }),button("Back to editing",()=>{review=null;message="";render();}),button("Cancel",()=>{host.hidden=true;draft=review=null;}));return;
  }
  const select=h("select",undefined,{"aria-label":"Checklist role"});for(const r of ROLE_IDS){const o=h("option",ROLES[r].label,{value:r});select.append(o);}select.value=role;select.onchange=()=>{role=select.value;message="";render();};
  host.append(select);
  const rows=draft.roles[role];
  for(let i=0;i<rows.length;i++){
   const row=h("div",undefined,{class:"checklist-settings-row"});
   const label=h("label","Check "+String(i+1)),input=h("input",undefined,{type:"text",maxlength:"64","aria-label":"Check "+String(i+1),autocomplete:"off"});input.value=rows[i].label;input.oninput=()=>{rows[i].label=input.value;};
   label.append(input);
   const controls=h("div",undefined,{class:"checklist-settings-actions"});
   const move=delta=>{const j=i+delta;[rows[i],rows[j]]=[rows[j],rows[i]];render();};
   controls.append(button("↑ Up",()=>move(-1),i===0),button("↓ Down",()=>move(1),i===rows.length-1),button("Remove",()=>{rows.splice(i,1);render();},role!=="electrical"&&rows.length===1));row.append(label,controls);host.append(row);
  }
  host.append(status,button("Add check",()=>{rows.push({id:"custom-"+crypto.randomUUID(),label:""});render();host.querySelectorAll("input")[rows.length-1]?.focus();},rows.length>=6),
   button("Restore default checklists",()=>{draft=editableChecklist(DEFAULT_CHECKLIST);message="Defaults loaded for review; nothing saved yet.";render();}),
   button("Review changes",()=>{try{review=newChecklist(draft.roles);message="";render();}catch(e){message=e.message;status.textContent=message;}}),
   button("Cancel",()=>{host.hidden=true;draft=review=null;}));
 };
 open.onclick=()=>{
  if(!canEdit())return;
  if(!host.hidden){host.hidden=true;draft=review=null;return;}
  const saved=getScoutingDesk().roleChecklist;original=JSON.stringify(saved||null);draft=editableChecklist(saved);review=null;role="mechanical";message="";host.hidden=false;render();host.scrollIntoView({block:"nearest"});
 };
 window.addEventListener(ROLE_EVENT,update);window.addEventListener(JUNCTION_ROLE_EVENT,update);update();
}
