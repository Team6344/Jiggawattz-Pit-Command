// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// The Junction owns deployment configuration; native is the approval and
// durable sync authority. Wizard progress is local UI state, not pit data.
import {readJson,readString,writeJson,writeString,markPitRevision} from "../core/storage.js";
import {saveRole,loadRole,ROLES,setConduitManaged} from "../core/pitRoles.js";
import {getScoutingDesk,getEventName,setEventName} from "../cards/builtin/eventDeskCard.js";
import {loadNotes} from "../data/pitNotes.js";
import {config,stateManager,dataSources} from "./context.js";
import {nativeSettingsAvailable,requestNativeSettings as request} from "./touchSize.js";
import {selectedTbaCode,normalizeTbaCode,saveTbaCode,saveLocalTbaReadKey,readTbaKeyFile} from "../core/tbaSetup.js";
import {makeInternetStatus} from "../core/internetStatus.js";
import {getData} from "./polling.js";
const KEY="pitCommand.setupWizard.v1";
const $=id=>document.getElementById(id);
const ASSIGN=["mechanical","electrical","controls"];
const validTeam=v=>/^\d{1,6}$/.test(String(v))&&Number(v)>0;
const h=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const btn=(text,fn,primary=false)=>{const el=h("button",text,"settings-action-button"+(primary?" wizard-primary":""));el.type="button";el.onclick=fn;return el;};
const field=(label,input)=>{const row=h("label",undefined,"wizard-field");row.append(h("span",label),input);return row;};
function syncTeam(value){
  if(!validTeam(value))throw Error("Enter a valid team number.");
  const team=String(value);
  if(readString("teamNumber")!==team){
    if(!writeString("teamNumber",team)||!markPitRevision("teamNumber"))throw Error("Could not save team number.");
  }
  if(String(config.teamNumber)!==team){
    config.teamNumber=team;stateManager.update({teamNumber:Number(team)});dataSources.updateConfig(config);getData();
  }
  return team;
}
export function setupConfigMeta(){return {version:1,team:String(config.teamNumber),event:getEventName()};}
export function setupConfigApply(meta){
  if(meta?.version!==1||!validTeam(meta.team)||!ASSIGN.includes(meta.role)||typeof meta.event!=="string"||meta.event!==getEventName())throw Error("Junction configuration does not match the saved event; retry.");
  syncTeam(meta.team);
  if(!saveRole(meta.role))throw Error("Could not save Junction-assigned role.");
  return {ok:true,value:{revision:window.PitCommandPeerInfo().value.revision}};
}
export function wizardShouldOpen(progress,mode){
  return !mode ? !progress?.deferred||progress?.mode!=="" : Boolean(progress&&!progress.done);
}
export function hubReadiness(desk,team,role,batteries,rows,running){
  const ready=rows.filter(p=>p.approved&&p.paired&&p.connected&&p.configurationReady&&ASSIGN.includes(p.assignedRole));
  const assigned=new Set(ready.map(p=>p.assignedRole));
  return [
    {ok:validTeam(team)&&Boolean(desk.name),text:"Team and event configured"},
    {ok:desk.matches.length>0,text:desk.matches.length+(desk.matches.length===1?" match loaded":" matches loaded")},
    {ok:["all","drive"].includes(role),text:"Junction pit role selected"},
    {ok:batteries.some(b=>Boolean(b.label?.trim())),text:"Battery roster populated"},
    {ok:Boolean(running),text:"Junction running"},
    {ok:assigned.size===3,text:assigned.size+"/3 Conduits ready"},
  ];
}
export function clientReadiness(data,desk){
  return [
    {ok:Boolean(data?.selected),text:"Junction selected"},
    {ok:ASSIGN.includes(data?.setupAssigned),text:data?.setupAssigned&&ROLES[data.setupAssigned]?"Assigned role: "+ROLES[data.setupAssigned].label:"Waiting for Junction approval and role"},
    {ok:Boolean(desk.name&&desk.matches.length),text:desk.name?desk.name+" · "+desk.matches.length+(desk.matches.length===1?" match":" matches"):"Waiting for event and schedule"},
    {ok:data?.setupReady===true,text:data?.setupReady?"Configuration received and synced":"Waiting for confirmed sync"},
  ];
}
export function installSetupWizard(){
  // Only the native bundled app can configure a physical Bluetooth deployment.
  // Production and Lab use separate packages/service UUIDs.
  if(location.hostname!=="appassets.androidplatform.net")return;
  window.PitCommandSetupMeta=()=>({ok:true,value:setupConfigMeta()});
  window.PitCommandSetupApply=meta=>{try{return setupConfigApply(meta);}catch(error){return {ok:false,error:error.message};}};
  let state=null,progress=readJson(KEY,null),dialog=null,step=1,mode="",timer=null,renderRows=null,autoChecked=false,pendingIdentity=null;
  const persist=extra=>{progress={mode,step,done:false,...progress,...extra};return writeJson(KEY,progress);};
  const status=(text,error=false)=>{const node=dialog?.querySelector(".wizard-status");if(node){node.textContent=text;node.classList.toggle("settings-error",error);}};
  const chooseStep=next=>{step=next;persist({step,mode,done:false,deferred:false});render();};
  function updateClientRestrictions(data){
    if(!data||!Object.hasOwn(data,"mode"))return;
    const managed=data.mode==="spoke";setConduitManaged(managed);
    for(const id of ["pitCrewRole","eventName","teamNumber","tbaapikey","tbaEventCode","importTbaKey"]){const el=$(id);if(el)el.disabled=managed||(id==="eventName"&&!["all","drive"].includes(loadRole()));}
    for(const id of ["removeTbaKey","gridImportSchedule","gridImportBackup"]){const el=$(id);if(el)el.disabled=managed;}
    const hint=$("setupRoleHint");if(hint)hint.textContent=managed?"Role and event configuration are assigned by your Junction.":"Configure the Junction and approve each Conduit.";
  }
  function shut(done=false,defer=false){
    if(!dialog)return;
    if(done||defer)persist({done,deferred:defer,mode,step});
    clearInterval(timer);timer=null;
    dialog.close();dialog.remove();dialog=null;renderRows=null;pendingIdentity=null;request("visible",{value:false});
  }
  function open(){
    if(dialog)return;
    window.JiggaGridCloseSettings?.();
    mode=state?.mode||progress?.mode||"";
    step=progress&&!progress.done?Math.min(3,Math.max(1,Number(progress.step)||1)):1;
    if(mode!==state?.mode&&state?.mode)step=1;
    persist({mode,step,done:false,deferred:false});
    dialog=h("dialog",undefined,"setup-wizard");
    dialog.setAttribute("aria-label","Setup wizard");
    document.body.append(dialog);dialog.showModal();
    dialog.addEventListener("cancel",e=>{e.preventDefault();if(state?.mode!=="spoke"||state?.setupPreviouslyConfirmed)shut(false,true);});
    request("visible",{value:true});request("state");timer=setInterval(()=>request("state"),1000);
    render();
  }
  function checklist(items){
    const list=h("ul",undefined,"wizard-checks");
    for(const item of items){const li=h("li",(item.ok?"✓ ":"○ ")+item.text,item.ok?"wizard-good":"wizard-pending");list.append(li);}
    return list;
  }
  function render(){
    if(!dialog)return;
    renderRows=null;dialog.replaceChildren();
    const title=h("div",undefined,"wizard-head");
    title.append(h("small","JIGGASUITE","wizard-eyebrow"),h("h2","Setup wizard"));dialog.append(title,h("h3",step===1?"1 · Tablet identity":step===2?(mode==="hub"?"2 · Event configuration":"2 · Connect to Junction"):"3 · Ready for competition"));
    const content=h("div",undefined,"wizard-content");dialog.append(content);
    const feedback=h("p","","wizard-status settings-feedback");feedback.setAttribute("role","status");dialog.append(feedback);
    const footer=h("div",undefined,"wizard-actions");dialog.append(footer);
    if(step===1){
      content.append(h("p","Choose this tablet’s job, then give it a name."));
      const type=h("select");type.append(new Option("Choose role",""),new Option("Central Junction","hub"),new Option("Energy Conduit","spoke"));type.value=mode;
      const name=h("input");name.maxLength=40;name.value=state?.name||"";name.placeholder="e.g. GRID-CJ or MECH-01";
      content.append(field("Tablet role",type),field("Tablet name",name));
      footer.append(btn("Next",()=>{
        const chosen=type.value;
        if(!chosen||!name.value.trim()){status("Choose a role and enter a tablet name.",true);return;}
        if(state?.mode&&state.mode!==chosen){status("Use Settings → Connections to change an existing Bluetooth role deliberately. Records remain.",true);return;}
        if(!nativeSettingsAvailable()){status("Waiting for Android settings.",true);return;}
        mode=chosen;pendingIdentity={name:name.value.trim(),mode:chosen};status("Saving tablet name…");request("rename",{name:pendingIdentity.name,requestId:170001});
      },true));
    }else if(step===2&&mode==="hub"){
      const team=h("input");team.inputMode="numeric";team.maxLength=6;team.value=String(config.teamNumber);
      const event=h("input");event.maxLength=120;event.value=getEventName();event.placeholder="Competition name";
      const code=h("input");code.maxLength=30;code.value=selectedTbaCode(getScoutingDesk());code.placeholder="e.g. 2026mibel";
      const originalName=event.value,originalCode=code.value;event.addEventListener("input",()=>{if(event.value!==originalName&&code.value===originalCode)code.value="";});
      const role=h("select");role.append(new Option("Admin (all roles)","all"),new Option("Drive Team","drive"));role.value=loadRole()==="drive"?"drive":"all";
      content.append(h("p","Set the event here once. The Junction will send it to every approved Conduit."),field("Team number",team),field("Competition event name",event),field("TBA event code (optional)",code),field("Junction pit role",role));
      const save=()=>{
        if(!validTeam(team.value)||!event.value.trim()){status("Enter team number and event name.",true);return false;}
        if(code.value.trim()&&!normalizeTbaCode(code.value)){status("Enter a valid TBA event code.",true);return false;}
        if(!setEventName(event.value)){status("Export a backup and clear the previous event schedule before changing events. Records are unchanged.",true);return false;}
        if(code.value.trim()&&!saveTbaCode(getScoutingDesk(),code.value)){status("TBA event code conflicts with the existing event or matches.",true);return false;}
        code.value=selectedTbaCode(getScoutingDesk());
        try{syncTeam(team.value);if(!saveRole(role.value))throw Error("Could not save role.");status("Configuration saved.");return true;}catch(err){status(err.message,true);return false;}
      };
      const keyFile=h("input");keyFile.type="file";keyFile.accept=".txt,text/plain";keyFile.hidden=true;
      keyFile.onchange=async()=>{const f=keyFile.files?.[0];keyFile.value="";if(!f)return;try{const key=await readTbaKeyFile(f);if(!dialog||mode!=="hub"||state?.mode==="spoke")return;saveLocalTbaReadKey(config,key);dataSources.updateConfig(config);getData();status("TBA read key imported and saved locally.");}catch(e){status(e.message,true);}};
      const summary=h("p");content.append(btn("Save event",save),summary,makeInternetStatus(),btn("Import match schedule (CSV/JSON)",()=>{if(save())request("schedule-import");}),
       btn("Load TBA event (optional)",async()=>{
         if(!save())return;
         if(!String(config.tbaapikey||"").trim()){status("Save a TBA read key in Settings first, or import a local file.",true);return;}
         if(typeof window.PitCommandImportTba!=="function"){status("Event Desk import is unavailable. Close the wizard and reopen Event Desk.",true);return;}
         const caller=dialog;
         await window.PitCommandImportTba((text,error)=>{if(dialog===caller)status(text,error);});
       }),
       btn("Import TBA read key (.txt)",()=>keyFile.click()),keyFile,btn("Configure optional TBA key",()=>{if(save()){shut(false,true);window.JiggaGridOpenSettings?.("event");}}),
       btn("Prepare battery roster",()=>{if(!save())return;if(loadRole()!=="all"){if(!confirm("Temporarily use the Admin pit role to enter the battery roster? You can select Drive Team again when setup resumes."))return;if(!saveRole("all")){status("Could not select Admin.",true);return;}}shut(false,true);document.querySelector(".pit-notes-tabs")?.scrollIntoView?.({block:"start"});}));
      const bt=h("div");content.append(bt);
      const next=btn("Start Junction",()=>{
        if(!save())return;
        if(state?.radioReady!==true){status("Allow Bluetooth and turn it on in Android settings first.",true);return;}
        if(state?.mode!=="hub")request("mode",{mode:"hub",address:""});
        else if(!state?.running)request("junction-start");
        chooseStep(3);request("state");
      },true);footer.append(btn("Back",()=>chooseStep(1)),next);
      renderRows=()=>{summary.textContent=getScoutingDesk().matches.length+" matches · "+loadNotes().batteries.filter(b=>b.label?.trim()).length+" batteries";bt.replaceChildren();if(!state?.permitted)bt.append(btn("Allow Bluetooth",()=>request("permission")));if(!state?.radioReady)bt.append(btn("Android Bluetooth settings",()=>request("android-bluetooth")));};
    }else if(step===2){
      content.append(h("p","Pair this tablet with its Central Junction. Your coach assigns the role and event."));
      const bt=h("div"),peer=h("select");content.append(bt,field("Paired Junction",peer));peer.append(new Option("Choose paired tablet",""));
      const go=btn("Request approval",()=>{
        if(!peer.value||!state?.radioReady){status("Choose a paired Junction with Bluetooth enabled.",true);return;}
        if(state?.mode==="spoke"&&state.selected!==peer.value&&!confirm("Change the paired Junction? Saved local records are retained. Review any unfinished work before approving the new partner."))return;
        if(state?.mode!=="spoke"||state.selected!==peer.value)request("mode",{mode:"spoke",address:peer.value});
        chooseStep(3);request("state");
      },true);
      footer.append(btn("Back",()=>chooseStep(1)),go);
      renderRows=()=>{bt.replaceChildren();if(!state?.permitted)bt.append(btn("Allow Bluetooth",()=>request("permission")));bt.append(btn("Android Bluetooth settings",()=>request("android-bluetooth")));const signature=JSON.stringify((state?.peers||[]).filter(p=>p.paired).map(p=>[p.address,p.label]));if(peer.dataset.sig!==signature){const selected=peer.value||state?.selected;peer.dataset.sig=signature;peer.replaceChildren(new Option("Choose paired tablet",""));for(const p of (state?.peers||[]).filter(p=>p.paired))peer.append(new Option(p.label,p.address));peer.value=selected||"";}};
    }else{
      const rows=h("div"),approvals=h("div");content.append(rows,approvals);
      if(mode==="hub")content.append(btn("Pair tablets in Android settings",()=>request("android-bluetooth")),btn("Start Junction",()=>{if(state?.mode==="hub")request("junction-start");else chooseStep(2);}));
      const finish=btn("Finish setup",()=>shut(true,false),true);finish.disabled=true;
      footer.append(btn("Back",()=>chooseStep(2)),finish);
      if(mode==="hub")footer.append(btn("Finish later",()=>shut(false,true)));
      let lastSig="";
      renderRows=()=>{
        const desk=getScoutingDesk();
        const items=mode==="hub"?hubReadiness(desk,config.teamNumber,loadRole(),loadNotes().batteries,state?.peers||[],state?.mode==="hub"&&state.running):clientReadiness(state,desk);
        rows.replaceChildren(checklist(items));finish.disabled=!items.every(r=>r.ok);
        if(mode!=="hub")return;
        const signature=JSON.stringify((state?.peers||[]).map(p=>[p.address,p.paired,p.approved,p.displayName,p.assignedRole,p.configurationReady,p.connected]));
        if(lastSig===signature||approvals.contains(document.activeElement)&&document.activeElement.tagName==="SELECT")return;
        const drafts=new Map([...approvals.querySelectorAll("select[data-address]")].map(el=>[el.dataset.address,el.value]));
        lastSig=signature;approvals.replaceChildren(h("h4","Approve tablets"));
        for(const p of state?.peers||[]){
          const card=h("div",undefined,"settings-peer");card.append(h("strong",p.displayName||p.label),h("span",p.configurationReady?"Ready":p.approved?"Approved · awaiting sync":"Not approved"));
          const select=h("select");select.dataset.address=p.address;select.append(new Option("Assign role",""));for(const role of ASSIGN)select.append(new Option(ROLES[role].label,role));select.value=drafts.get(p.address)||p.assignedRole||"";
          const apply=btn(p.approved?"Update role":"Approve",()=>{if(!select.value){status("Choose a role.",true);return;}if(confirm("Approve/assign "+(p.displayName||p.label)+" as "+ROLES[select.value].label+"? Existing records are retained."))request("approval",{address:p.address,role:select.value,allow:true});});apply.disabled=!p.paired;
          card.append(field("Role",select),apply);
          if(p.approved)card.append(btn("Remove approval",()=>{if(confirm("Remove this tablet’s approval? Saved records remain."))request("approval",{address:p.address,allow:false});}));
          approvals.append(card);
        }
      };
    }
    if(step<3&&(state?.mode!=="spoke"||state?.setupPreviouslyConfirmed))footer.append(btn("Finish later",()=>shut(false,true)));
    renderRows?.();
  }
  // Preserve the normal Settings Close path and native Android Back.
  const oldClose=window.JiggaGridCloseSettings;
  window.JiggaGridCloseSettings=()=>{if(dialog){if(state?.mode!=="spoke"||state?.setupPreviouslyConfirmed)shut(false,true);else request("visible",{value:true});return;}oldClose?.();};
  $("openSetupWizard")?.addEventListener("click",open);
  window.addEventListener("jiggagrid:native-ready",()=>request("state"));
  window.addEventListener("jiggagrid:native-settings",e=>{
    const data=e.detail;if(!data)return;updateClientRestrictions(data);
    if(data.kind==="settings-state"){
      state=data;
      if(dialog&&step===1&&pendingIdentity&&data.requestId===170001){const pending=pendingIdentity;pendingIdentity=null;if(data.saveOk===true&&data.name===pending.name){mode=pending.mode;chooseStep(2);}else status(data.notice||"Tablet name not confirmed. Retry.",true);}
      if(!autoChecked){
        autoChecked=true;
        if(wizardShouldOpen(progress,state.mode)&&(!state.mode&&!progress?!(getScoutingDesk().name||getScoutingDesk().matches.length||loadNotes().batteries.length):true))open();
      }
      if(dialog){if(data.notice)status(data.notice);renderRows?.();}
    }else if(state&&data.kind==="toolbar-status"){
      state={...state,...data};renderRows?.();
    }
  });
  // Native ready can precede this listener if a port was already delivered.
  if(nativeSettingsAvailable())request("state");
}
