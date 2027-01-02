// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import {canViewInventory,canManageInventory,inventoryView,inventoryStatus,previewInventoryImport,commitInventoryImport,addInventoryPart,updateInventoryPart,recordStockMovement,inventoryCsv} from "../data/inventory.js";
import {parseInventoryFile} from "../data/inventoryImport.js";
import {loadNotes,NOTES_EVENT} from "../data/pitNotes.js";
import {ROLE_EVENT,ROLES} from "../core/pitRoles.js";
import {JUNCTION_ROLE_EVENT} from "../core/junctionTime.js";
import {registerPitRefresh} from "../core/pitRefresh.js";
import {nativeSettingsAvailable,requestNativeSettings} from "../app/touchSize.js";
const MAX_BYTES=2*1024*1024;
const h=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
function button(label,fn,cls="desk-button"){const b=h("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
function field(label,value="",type="text"){
 const wrap=h("label","desk-field"),caption=h("span","",label),input=h("input");
 input.type=type;input.value=String(value??"");input.setAttribute("aria-label",label);
 if(type==="number"){input.min="0";input.max="999999";input.step="1";input.inputMode="numeric";}
 wrap.append(caption,input);return [wrap,input];
}
export function mountInventoryPanel(panel){
 let alive=true,busy=false,transfer=null,category="",history=false,statusText="",statusError=false,dialog=null;
 const current=()=>alive&&panel.isConnected&&canViewInventory();
 const body=h("div","inventory-body"),toolbar=h("div","inventory-toolbar"),summary=h("div","inventory-summary"),status=h("p","desk-message inventory-status");
 status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const search=h("input","inventory-search");search.type="search";search.placeholder="Search part, number or bin";search.setAttribute("aria-label","Search inventory");
 const filter=h("select","inventory-filter");filter.setAttribute("aria-label","Inventory category");
 const file=h("input");file.type="file";file.accept=".csv,.xlsx,application/vnd.team6344.inventory+spreadsheet";file.hidden=true;
 const admin=h("div","inventory-admin-actions"),list=h("div","inventory-list");
 const historyToggle=button("Movement history",()=>{history=!history;draw();});
 const add=button("Add part",()=>editPart(),"desk-button primary");
 const choose=button("Import CSV / Excel",()=>{if(canManageInventory()&&!busy){file.value="";file.click();}},"desk-button primary");
 function exportFile(mode){
  if(!current()||!canManageInventory())return;
  if(nativeSettingsAvailable()){requestNativeSettings("inventory-export",{mode});return;}
  try{const url=URL.createObjectURL(new Blob([inventoryCsv(mode)],{type:"text/csv;charset=utf-8"}));const a=h("a");a.href=url;a.download="jiggagrid-inventory-"+mode+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setStatus(e.message,true);}
 }
 admin.append(add,choose,button("Export stock CSV",()=>exportFile("stock")),button("Export history CSV",()=>exportFile("history")),file);
 toolbar.append(search,filter,historyToggle);body.append(toolbar,admin,summary,status,list);panel.append(body);
 function setStatus(message,error=false){statusText=message;statusError=error;status.textContent=message;status.classList.toggle("inventory-error",error);}
 function closeDialog(){if(!dialog)return;const d=dialog;dialog=null;if(d.open&&typeof d.close==="function")d.close();d.remove();}
 function openDialog(title){
  if(!current()||dialog)return null;
  const d=h("dialog","desk-end-dialog inventory-dialog"),heading=h("h3","",title);d.setAttribute("aria-label",title);d.append(heading);
  panel.append(d);dialog=d;
  d.addEventListener("cancel",e=>{e.preventDefault();closeDialog();});
  if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");
  return d;
 }
 function dialogActions(d,submit,label="Save"){
  const feedback=h("p","desk-message inventory-error");feedback.setAttribute("role","status");
  const ok=button(label,()=>{if(!current())return;try{const result=submit();closeDialog();if(result)setStatus(result);draw();}catch(e){feedback.textContent=e.message||"Could not save inventory.";}},"desk-button primary");
  const actions=h("div","desk-actions");actions.append(ok,button("Cancel",closeDialog));d.append(feedback,actions);
  d.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("input:not([type=file])")){e.preventDefault();ok.click();}});
 }
 function editPart(part=null){
  if(!canManageInventory())return;
  const d=openDialog(part?"Edit part details":"Add inventory part");if(!d)return;
  const fields=[["Part name","name",part?.name??""],["Part number (optional)","sku",part?.sku??""],["Category","category",part?.category??""],["Bin / location","location",part?.location??""],["Minimum stock","minimum",part?.minimum??0,"number"]];
  if(!part)fields.push(["Starting quantity","quantity",0,"number"]);
  const inputs={};
  for(const [label,key,value,type] of fields){const [wrap,input]=field(label,value,type);inputs[key]=input;d.append(wrap);}
  dialogActions(d,()=>{const row=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]));
    if(part){ // use rendered catalogue snapshot, not the latest record
      const {quantity,...old}=part;updateInventoryPart(part.id,row,old);return "Part details saved.";}
    addInventoryPart(row);return "Part added.";
  },part?"Save details":"Add part");
  inputs.name.focus();
 }
 function movement(part,kind,one=false){
  const perform=(qty,note="")=>recordStockMovement(part.id,kind,qty,{expectedQuantity:part.quantity,note}).message;
  if(one){try{setStatus(perform(1));draw();}catch(e){setStatus(e.message,true);}return;}
  const label={use:"Use stock",restock:"Restock",return:"Return stock",adjust:"Correct count"}[kind];
  const d=openDialog(label+" · "+part.name);if(!d)return;
  d.append(h("p","desk-message",part.quantity+" currently recorded · "+(part.location||"No bin set")));
  const [qtyWrap,qty]=field(kind==="adjust"?"Actual physical count":"Quantity",kind==="adjust"?Math.max(0,part.quantity):1,"number");d.append(qtyWrap);
  let note=null;if(kind==="adjust"){const [w,n]=field("Reason for correction");note=n;d.append(w);}
  else{const [w,n]=field("Note (optional)");note=n;d.append(w);}
  dialogActions(d,()=>perform(qty.value,note?.value||""),kind==="adjust"?"Confirm count":label);
  qty.focus();qty.select();
 }
 function showPreview(rows){
  if(!canManageInventory())return;
  const plan=previewInventoryImport(rows),d=openDialog("Review inventory import");if(!d)return;
  d.append(h("p","",plan.add.length+" new parts · "+plan.skip.length+" existing parts skipped. Existing quantities and movements will not be changed."));
  const preview=h("div","inventory-import-preview");
  for(const [items,kind] of [[plan.add,"Add"],[plan.skip,"Skip"]]){
    for(const p of items)preview.append(h("p","inventory-preview-row",kind+" · "+p.name+(p.sku?" ("+p.sku+")":"")+" · "+p.quantity+" qty · min "+p.minimum+(p.location?" · "+p.location:"")));
  }
  d.append(preview);
  if(plan.add.length)dialogActions(d,()=>{const r=commitInventoryImport(rows,plan);return "Imported "+r.added+" parts; skipped "+r.skipped+" existing.";}, "Add "+plan.add.length+" parts");
  else d.append(button("Close",closeDialog));
 }
 async function importBytes(name,bytes){
  if(!current()||!canManageInventory()||busy)return false;
  busy=true;choose.disabled=true;setStatus("Checking the spreadsheet…");
  try{
    const rows=await parseInventoryFile(name,bytes);
    if(!current()||!canManageInventory())return false;
    setStatus("Review the validated spreadsheet before adding parts.");showPreview(rows);return true;
  }catch(e){if(current())setStatus(e.message||"Could not read the spreadsheet.",true);return false;}
  finally{busy=false;if(current())choose.disabled=false;}
 }
 file.addEventListener("change",async()=>{
  const selected=file.files?.[0];if(!selected||!canManageInventory())return;
  try{if(selected.size>MAX_BYTES)throw Error("Choose a spreadsheet no larger than 2 MiB.");await importBytes(selected.name,new Uint8Array(await selected.arrayBuffer()));}
  catch(e){if(current())setStatus(e.message,true);}
  finally{file.value="";}
 });
 // The native document picker sends bounded ordered bytes; the WebView
 // retains file/content access disabled. Nothing is installed until review.
 window.PitCommandInventoryFileTransfer=(kind,id,data,extra)=>{
  if(!current()||!canManageInventory())return false;
  if(kind==="start"){
    if(busy||dialog||typeof id!=="string"||id.length>80||typeof data!=="string"||!/\.(csv|xlsx)$/i.test(data)||!Number.isInteger(extra)||extra<1||extra>MAX_BYTES)return false;
    transfer={id,name:data,bytes:new Uint8Array(extra),offset:0};setStatus("Reading selected spreadsheet…");return true;
  }
  const t=transfer;if(!t||id!==t.id){transfer=null;return false;}
  if(kind==="chunk"){
    if(typeof data!=="string"||data.length>65536||extra!==t.offset){transfer=null;return false;}
    try{const decoded=atob(data);if(!decoded.length||t.offset+decoded.length>t.bytes.length)throw Error("Invalid file chunk");for(let i=0;i<decoded.length;i++)t.bytes[t.offset+i]=decoded.charCodeAt(i);t.offset+=decoded.length;return true;}catch{transfer=null;return false;}
  }
  transfer=null;if(kind!=="finish"||t.offset!==t.bytes.length)return false;
  void importBytes(t.name,t.bytes);return true;
 };
 window.PitCommandInventoryCsv=mode=>current()&&canManageInventory()?inventoryCsv(mode):null;
 function draw(){
  if(!current())return;
  const notes=loadNotes(),parts=inventoryView(notes),categories=[...new Set(parts.map(p=>p.category).filter(Boolean))].sort();
  const old=category;
  filter.replaceChildren(new Option("All categories",""),...categories.map(c=>new Option(c,c)));
  category=categories.includes(old)?old:"";filter.value=category;
  admin.hidden=!canManageInventory();choose.disabled=busy;
  historyToggle.textContent=history?"Back to stock":"Movement history";
  const review=parts.filter(p=>p.quantity<0).length,low=parts.filter(p=>p.quantity>0&&p.quantity<=p.minimum).length,out=parts.filter(p=>p.quantity===0).length;
  summary.textContent=parts.length+" parts · "+low+" low · "+out+" out"+(review?" · "+review+" need a count correction":"");
  setStatus(statusText,statusError);
  const term=search.value.trim().toLocaleLowerCase();
  const shown=parts.filter(p=>(!category||p.category===category)&&(!term||[p.name,p.sku,p.location,p.category].some(v=>v.toLocaleLowerCase().includes(term))));
  list.replaceChildren();
  if(history){
    const byId=new Map(shown.map(p=>[p.id,p])),moves=notes.stockMoves.filter(m=>byId.has(m.partId)).slice().sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||a.id.localeCompare(b.id));
    list.append(h("h3","","Movement history ("+moves.length+")"));
    for(const m of moves.slice(0,100)){
      const p=byId.get(m.partId),card=h("div","inventory-history-row");
      card.append(h("strong","",p.name+" · "+(m.delta>0?"+":"")+m.delta+" ("+m.kind+")"),h("span","",ROLES[m.role]?.label+" · "+new Date(m.at).toLocaleString()+(m.event?" · "+m.event:"")+(m.match?" · "+m.match:"")+(m.note?" · "+m.note:"")));list.append(card);
    }
    if(moves.length>100)list.append(h("p","desk-message","Showing 100 recent movements. Export history CSV for the complete ledger."));
    if(!moves.length)list.append(h("p","desk-message","No stock movements in this selection."));
    return;
  }
  if(!shown.length){list.append(h("p","desk-message",parts.length?"No parts match this search.":"No inventory yet. Ask Admin at the Junction to import a spreadsheet or add a part."));return;}
  for(const p of shown){
    const state=inventoryStatus(p),card=h("article","inventory-card inventory-"+state.key);
    card.dataset.partId=p.id;
    const head=h("div","inventory-card-head"),info=h("div","inventory-part-info");
    info.append(h("h3","",p.name),h("p","", [p.sku,p.category,p.location].filter(Boolean).join(" · ")||"No location set"));
    const count=h("div","inventory-count"),n=h("strong","",String(p.quantity));count.append(n,h("span","",state.label+" · min "+p.minimum));head.append(info,count);card.append(head);
    const controls=h("div","inventory-movement-actions"),used=button("Used 1",()=>movement(p,"use",true),"desk-button primary"),use=button("Use…",()=>movement(p,"use")),restock=button("Restock",()=>movement(p,"restock")),returnBtn=button("Return",()=>movement(p,"return"));
    used.disabled=p.quantity<1;use.disabled=p.quantity<1;restock.disabled=returnBtn.disabled=p.quantity<0;
    controls.append(used,use,restock,returnBtn);
    if(canManageInventory()){controls.append(button("Correct count",()=>movement(p,"adjust")),button("Edit details",()=>editPart(p)));}
    card.append(controls);list.append(card);
  }
 }
 search.addEventListener("input",draw);filter.addEventListener("change",()=>{category=filter.value;draw();});
 const refresh=()=>{if(current()&&!dialog)draw();};
 const unregister=registerPitRefresh(panel,changes=>{if(changes.sections.some(k=>k==="inventory"||k==="stockMoves")||changes.event)refresh();});
 window.addEventListener(NOTES_EVENT,refresh);window.addEventListener(ROLE_EVENT,refresh);window.addEventListener(JUNCTION_ROLE_EVENT,refresh);
 draw();
 return ()=>{alive=false;transfer=null;unregister();closeDialog();delete window.PitCommandInventoryFileTransfer;delete window.PitCommandInventoryCsv;window.removeEventListener(NOTES_EVENT,refresh);window.removeEventListener(ROLE_EVENT,refresh);window.removeEventListener(JUNCTION_ROLE_EVENT,refresh);};
}
