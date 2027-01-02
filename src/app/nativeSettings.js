// SPDX-License-Identifier: GPL-3.0-only
import { nativeSettingsAvailable, requestNativeSettings as request } from "./touchSize.js";

export function setupNativeSettings(panel){
  const $=id=>document.getElementById(id);
  let visible=false,state=null,timer=null,sequence=0;
  const pending=new Map();
  const values=ids=>Object.fromEntries(ids.map(id=>[id,$(id).type==="checkbox"?$(id).checked:$(id).value]));
  function feedback(message,error=false){const el=$("settingsFeedback");el.textContent=message;el.classList.toggle("settings-error",error);}
  function sendSave(key,action,fields,ids){
    if(!state||!nativeSettingsAvailable()||!visible){feedback("Settings are unavailable. Reopen Settings and retry.",true);return;}
    const previous=pending.get(key);if(previous)clearTimeout(previous.timeout);
    const requestId=++sequence,expected=values(ids);
    for(const id of ids)dirty.add(id);
    const timeout=setTimeout(()=>{if(pending.get(key)?.requestId!==requestId)return;
      pending.delete(key);if(visible)feedback("Save not confirmed. Change the setting again to retry.",true);
    },5000);
    pending.set(key,{requestId,expected,timeout,ids});
    feedback("Saving…");request(action,{...fields,requestId});
  }
  function finishSave(data){
    if(!Number.isSafeInteger(data.requestId))return;
    for(const [key,p] of pending){
      if(p.requestId!==data.requestId)continue;
      clearTimeout(p.timeout);pending.delete(key);
      const current=values(p.ids);
      for(const id of p.ids)if(current[id]===p.expected[id]){
        dirty.delete(id);
        // Canonical native state (e.g. sanitized tablet name).
        const nativeValue={tabletName:data.name,idleDimEnabled:data.dimEnabled,idleDimDelay:data.dimDelay,idleDimDrop:data.dimDrop,connectionAuto:data.auto}[id];
        if(nativeValue!==undefined&&data.saveOk===true){
          if($(id).type==="checkbox")$(id).checked=Boolean(nativeValue);else $(id).value=nativeValue;
        }
      }
      if(data.saveOk!==true)feedback(data.notice||"Could not save this setting.",true);
      else feedback(pending.size?"Saving…":"Saved.");
      return;
    }
  }
  function modeReady(){
    const mode=$("connectionMode").value,peer=$("connectionPeer").value;
    return !!state&&!!mode&&(mode==="hub"||!!peer)&&
      (mode!==(state.mode||"")||(mode!=="hub"&&peer!==(state.selected||"")));
  }

  const dirty=new Set();
  for(const id of ["tabletName","idleDimEnabled","idleDimDelay","idleDimDrop","connectionMode","connectionPeer","connectionAuto"])$(id)?.addEventListener("input",()=>dirty.add(id));
  const on=(id,fn)=>$(id)?.addEventListener("click",fn);
  let pendingConfirm=null;
  function dismissConfirm(cancel=true){
    const pending=pendingConfirm;pendingConfirm=null;panel.querySelector(".settings-confirm")?.remove();const content=panel.querySelector(".settings-content");if(content)content.inert=false;
    if(cancel)pending?.onCancel?.();try{pending?.focus?.focus()}catch{}
  }
  function confirmAction(message,action,onCancel=null){
    dismissConfirm();if(!visible)return;
    const focus=document.activeElement,box=document.createElement("div");box.className="settings-confirm";box.setAttribute("role","alertdialog");box.setAttribute("aria-label","Confirm setting change");
    const text=document.createElement("p");text.textContent=message;const actions=document.createElement("div");actions.className="settings-actions";
    for(const [label,accept] of [["Confirm",true],["Cancel",false]]){const b=document.createElement("button");b.type="button";b.className="settings-action-button"+(accept?" settings-confirm-primary":"");b.textContent=label;b.onclick=()=>{const p=pendingConfirm;dismissConfirm(!accept);if(accept&&p&&visible)p.action();};actions.append(b);}
    box.append(text,actions);panel.append(box);pendingConfirm={focus,action,onCancel};const content=panel.querySelector(".settings-content");if(content)content.inert=true;actions.lastChild.focus();
  }
  panel.addEventListener("keydown",e=>{if(e.key==="Escape"&&pendingConfirm){e.preventDefault();e.stopPropagation();dismissConfirm();}},true);

  const set=(id,value)=>{if($(id))$(id).textContent=value??"";};
  const hide=(id,value)=>{if($(id))$(id).hidden=value;};
  const assign=(id,value)=>{if($(id)&&document.activeElement!==$(id)&&!dirty.has(id))$(id).value=value??"";};
  const check=(id,value)=>{if($(id)&&!dirty.has(id))$(id).checked=Boolean(value);};
  function peers(id,list,selected){
    const el=$(id);if(!el)return;
    const choice=dirty.has(id)?el.value:selected||"";
    const signature=JSON.stringify(list.filter(p=>p.paired).map(p=>[p.address,p.label]));
    if(el.dataset.peers===signature){if(!dirty.has(id))el.value=selected||"";return;}
    el.dataset.peers=signature;
    el.replaceChildren(new Option("Choose paired tablet",""));
    for(const peer of list.filter(p=>p.paired))el.append(new Option(peer.label,peer.address));
    el.value=choice;
  }
  function render(data){
    state=data;finishSave(data);
    assign("tabletName",data.name);set("tabletIdentity",`#${data.id} · ${data.role}`);
    check("idleDimEnabled",data.dimEnabled);assign("idleDimDelay",data.dimDelay);assign("idleDimDrop",data.dimDrop);
    set("connectionSummary",data.connectionStatus||"Connection status unavailable");if(data.notice&&!Number.isSafeInteger(data.requestId))feedback(data.notice);hide("allowBluetooth",data.permitted);
    assign("connectionMode",data.mode||"");peers("connectionPeer",data.peers||[],data.selected);
    if($("connectionPeer"))$("connectionPeer").disabled=!$("connectionMode").value||$("connectionMode").value==="hub";
    if($("saveConnectionMode"))$("saveConnectionMode").disabled=!modeReady();
    hide("labBluetoothReset",data.labResetAvailable!==true);
    hide("junctionControl",data.mode!=="hub");
    if($("junctionControl")){
      set("junctionControl",data.running||data.manuallyStopped===false&&data.syncState!=="error"?"Stop Junction":"Start Junction");
      $("junctionControl").classList.toggle("settings-action-danger",$("junctionControl").textContent==="Stop Junction");
    }
    check("connectionAuto",data.auto);hide("automaticRow",data.mode!=="spoke");
    hide("approvalSection",data.mode!=="hub");hide("connectionLogSection",data.mode!=="hub");
    set("connectionDetails",data.details);set("connectionLog",data.log);
    set("recordConnectionLog",data.recording?"Stop test":data.hasLog?"Start new test":"Start test");
    if($("recordConnectionLog"))$("recordConnectionLog").disabled=!data.running&&!data.recording;
    if($("exportConnectionLog"))$("exportConnectionLog").disabled=!data.hasLog||data.recording;
    const list=$("approvedTablets");
    const signature=JSON.stringify(data.peers);
    if(list&&list.dataset.signature!==signature&&!(list.contains(document.activeElement)&&document.activeElement.tagName==="SELECT")){
      const drafts=new Map([...list.querySelectorAll("select[data-address]")].map(el=>[el.dataset.address,el.value]));list.dataset.signature=signature;
      list.replaceChildren();
      const table=data.peers||[];
      if(!table.length){const empty=document.createElement("p");empty.className="settings-description";empty.textContent="No paired devices. Pair tablets in Android Bluetooth settings.";list.append(empty);}
      for(const p of table){
        const row=document.createElement("div");row.className="settings-peer";
        const title=document.createElement("strong");title.textContent=p.displayName||p.label;
        const status=document.createElement("span");status.textContent=[p.paired?"Paired":"Not paired",p.approved?"Approved":"Not approved",p.connected?"Connected":"Disconnected"].join(" · ");
        const detail=document.createElement("span");detail.textContent=(p.role||"Role unknown")+" · Last sync: "+(p.lastSync||"Never");
        const assignment=document.createElement("select");assignment.setAttribute("aria-label","Assigned role for "+(p.displayName||p.label));assignment.dataset.address=p.address;assignment.append(new Option("Assign role",""),new Option("Mechanical","mechanical"),new Option("Electrical","electrical"),new Option("Programming","controls"));assignment.value=drafts.get(p.address)||p.assignedRole||"";
        const btn=document.createElement("button");btn.type="button";btn.className="settings-action-button";btn.textContent=p.approved?"Update role":"Approve";btn.disabled=!p.paired||!assignment.value;
        assignment.onchange=()=>{btn.disabled=!p.paired||!assignment.value;};
        btn.onclick=()=>confirmAction("Approve/assign "+(p.displayName||p.label)+" as "+assignment.options[assignment.selectedIndex].text+"? Existing records remain.",()=>request("approval",{address:p.address,allow:true,role:assignment.value}));
        row.append(title,status,detail,assignment,btn);
        const ready=document.createElement("span");ready.textContent=p.configurationReady?"Configuration received and synced":"Configuration not confirmed";row.append(ready);
        if(p.approved){const remove=document.createElement("button");remove.type="button";remove.className="settings-action-button settings-action-danger";remove.textContent="Remove approval";remove.onclick=()=>confirmAction("Remove approval for "+(p.displayName||p.label)+"? Only this tablet disconnects; pairing and records remain.",()=>request("approval",{address:p.address,allow:false}));row.append(remove);}
        list.append(row);
      }
    }

  }
  function ready(){
    const bar=$("gridSyncBar");if(bar)bar.hidden=!nativeSettingsAvailable();
    if(nativeSettingsAvailable())request("toolbar-ready");
    for(const el of panel.querySelectorAll(".native-settings"))el.hidden=!nativeSettingsAvailable();if(visible)request("state");}
  window.addEventListener("jiggagrid:native-ready",ready);
  window.addEventListener("jiggagrid:native-settings",e=>{
    const data=e.detail,btn=$("gridSyncNow");
    if(btn&&typeof data.syncLabel==="string"&&["synced","syncing","reconnecting","error","idle"].includes(data.syncState)){
      btn.dataset.syncState=data.syncState;
      btn.textContent=data.syncLabel;
      btn.setAttribute("aria-label",data.syncLabel);
      btn.title=data.mode==="hub"&&data.running?"View Junction connection details":"Sync or configure Bluetooth";
    }
    if(visible&&e.detail.kind==="settings-state")render(e.detail);
  });
  on("gridSyncNow",()=>request("sync-now"));
  on("junctionControl",()=>{
    if(state?.mode!=="hub")return;
    if($("junctionControl").textContent==="Stop Junction")confirmAction("Stop Junction? Connected Conduits will disconnect until you deliberately start the Junction again.",()=>request("junction-stop"));
    else request("junction-start");
  });
  on("gridSyncSettings",()=>window.JiggaGridOpenSettings("identity"));
  for(const [id,action] of [["gridExportBackup","backup-export"],["gridImportBackup","backup-import"],["gridExportBattery","battery-export"],["gridImportSchedule","schedule-import"]])on(id,()=>request(action));
  $("tabletName")?.addEventListener("change",()=>{const field=$("tabletName");if(field.checkValidity())sendSave("name","rename",{name:field.value},["tabletName"]);});
  for(const id of ["idleDimEnabled","idleDimDelay","idleDimDrop"]){
    $(id)?.addEventListener("change",()=>{
      const delay=$("idleDimDelay"),drop=$("idleDimDrop");
      if(!delay.checkValidity()||!drop.checkValidity()){feedback("Choose 15–600 seconds and 10–80% reduction.",true);return;}
      sendSave("dim","dimming",{enabled:$("idleDimEnabled").checked,seconds:Number(delay.value),drop:Number(drop.value)},["idleDimEnabled","idleDimDelay","idleDimDrop"]);
    });
  }
  on("allowBluetooth",()=>request("permission"));
  $("connectionMode")?.addEventListener("change",()=>{$("connectionPeer").disabled=!$("connectionMode").value||$("connectionMode").value==="hub";$("saveConnectionMode").disabled=!modeReady();});
  $("connectionPeer")?.addEventListener("change",()=>{$("saveConnectionMode").disabled=!modeReady();});
  function clearBluetoothReset(){$("resetBluetoothConfirm").value="";$("resetLabBluetooth").disabled=true;}
  $("resetBluetoothConfirm")?.addEventListener("input",()=>{$("resetLabBluetooth").disabled=$("resetBluetoothConfirm").value!=="RESET";});
  $("resetBluetoothDetails")?.querySelector("summary")?.addEventListener("click",()=>{if($("resetBluetoothDetails").open)clearBluetoothReset();});
  $("resetBluetoothDetails")?.addEventListener("toggle",()=>{if(!$("resetBluetoothDetails").open)clearBluetoothReset();});
  on("resetLabBluetooth",()=>{
    if(state?.labResetAvailable!==true||!$("resetBluetoothDetails").open||$("resetBluetoothConfirm").value!=="RESET")return;
    clearBluetoothReset();$("resetBluetoothDetails").open=false;
    for(const id of ["connectionMode","connectionPeer","connectionAuto"])dirty.delete(id);
    request("reset-lab",{confirmation:"RESET"});
  });
  on("cancelLabBluetooth",()=>{clearBluetoothReset();$("resetBluetoothDetails").open=false;});
  on("saveConnectionMode",()=>{if(!modeReady())return;const mode=$("connectionMode").value,address=$("connectionPeer").value;confirmAction("Change this tablet’s Bluetooth mode? This may change its active role and connection.",()=>{dirty.delete("connectionMode");dirty.delete("connectionPeer");request("mode",{mode,address});});});
  $("connectionAuto")?.addEventListener("change",()=>{
    const enabled=$("connectionAuto").checked,apply=()=>sendSave("auto","auto",{enabled},["connectionAuto"]);
    if(enabled)confirmAction("Enable automatic sync while JiggaGrid is open? Only use where event rules permit.",apply,()=>{dirty.delete("connectionAuto");$("connectionAuto").checked=Boolean(state?.auto);});
    else apply();
  });
  on("androidBluetoothSettings",()=>confirmAction("Opening Android Bluetooth settings may interrupt connections. An enabled Junction restarts when you return.",()=>{request("android-bluetooth");window.JiggaGridCloseSettings();}));
  on("recordConnectionLog",()=>{const apply=()=>request("log-toggle");if(state?.recording||!state?.hasLog)apply();else confirmAction("Replace the previous test log? Export it first if needed.",apply);});
  on("exportConnectionLog",()=>confirmAction("The file picker may interrupt connections. An enabled Junction restarts when you return.",()=>request("log-export")));
  on("refreshNativeSettings",()=>request("state"));
  ready();
  return {confirmAction,open(){if(visible)return;visible=true;state=null;dirty.clear();feedback("");ready();request("visible",{value:true});timer=setInterval(()=>{if(nativeSettingsAvailable()&&!document.hidden)request("state");},2000);},close(){dismissConfirm();visible=false;for(const p of pending.values())clearTimeout(p.timeout);pending.clear();clearInterval(timer);timer=null;request("visible",{value:false});}};
}
