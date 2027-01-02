// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import {loadNotes,saveNotes,newId} from "./pitNotes.js";
import {loadRole,canManageMatch,ROLES} from "../core/pitRoles.js";
import {appNow,isJunctionTablet} from "../core/junctionTime.js";
import {readJson} from "../core/storage.js";
import {EVENT_DESK_KEY} from "./batteryWorkflow.js";
import {inventoryCounts,inventoryIdentity,normalizeInventoryPart,normalizeStockMove,validateInventory,MAX_STOCK_AMOUNT} from "./inventoryRecords.js";
export const canViewInventory=(role=loadRole())=>["all","mechanical","electrical"].includes(role);
export const canManageInventory=()=>loadRole()==="all"&&canManageMatch(loadRole())&&isJunctionTablet();
function requireAccess(manage=false){if(!(manage?canManageInventory():canViewInventory()))throw Error(manage?"Only Admin at the Junction manages inventory.":"This role cannot manage pit inventory.");}
function amount(value,{allowZero=false}={}){
 const raw=String(value??"").trim();
 if(!/^\d{1,6}$/.test(raw))throw Error("Enter a whole quantity from "+(allowZero?0:1)+" to "+MAX_STOCK_AMOUNT+".");
 const n=Number(raw);
 if(n>MAX_STOCK_AMOUNT||(!allowZero&&n===0))throw Error("Enter a valid whole quantity.");
 return n;
}
function persist(notes){validateInventory(notes);if(!saveNotes(notes))throw Error("Could not save inventory. No stock changes were recorded.");}
function movement(partId,kind,delta,note="",role=loadRole()){
 const desk=readJson(EVENT_DESK_KEY,{}),current=(desk.matches||[]).find(m=>!m.finished);
 return normalizeStockMove({id:newId(),partId,kind,delta,at:appNow().toISOString(),role,event:desk.name||"",match:kind==="use"?current?.label||"":"",note});
}
export function inventoryView(notes=loadNotes()){
 const counts=inventoryCounts(notes);
 return notes.inventory.map(p=>({...p,quantity:counts.get(p.id)||0})).sort((a,b)=>a.name.localeCompare(b.name)||a.sku.localeCompare(b.sku));
}
function normalizeDraft(row){
 const p=normalizeInventoryPart({id:"preview",name:String(row.name??""),sku:String(row.sku??""),category:String(row.category??""),location:String(row.location??""),minimum:amount(row.minimum??0,{allowZero:true})});
 const {id,...fields}=p;return {...fields,quantity:amount(row.quantity,{allowZero:true})};
}
export function previewInventoryImport(rows,notes=loadNotes()){
 requireAccess(true);
 if(!Array.isArray(rows)||!rows.length||rows.length>500)throw Error("Choose a spreadsheet with 1–500 inventory rows.");
 const existing=new Set(notes.inventory.map(inventoryIdentity)),seen=new Set(),add=[],skip=[];
 for(const raw of rows){
  const item=normalizeDraft(raw),key=inventoryIdentity(item);
  if(seen.has(key))throw Error("Duplicate part in the spreadsheet: "+item.name+". Combine the rows and retry.");
  seen.add(key);
  (existing.has(key)?skip:add).push(item);
 }
 // Use realistic record shapes for limit validation before a confirmation.
 const trial=structuredClone(notes);
 for(const row of add){
  const id=newId();trial.inventory.push(normalizeInventoryPart({...row,id}));
  if(row.quantity)trial.stockMoves.push(movement(id,"initial",row.quantity));
 }
 validateInventory(trial);
 return {add,skip};
}
export function commitInventoryImport(rows,expected){
 requireAccess(true);
 const notes=loadNotes(),plan=previewInventoryImport(rows,notes);
 if(JSON.stringify(plan)!==JSON.stringify(expected))throw Error("Catalogue changed while reviewing. Preview the spreadsheet again.");
 for(const row of plan.add){
  const id=newId();notes.inventory.push(normalizeInventoryPart({...row,id}));
  if(row.quantity)notes.stockMoves.push(movement(id,"initial",row.quantity));
 }
 if(plan.add.length)persist(notes);
 return {added:plan.add.length,skipped:plan.skip.length};
}
export function addInventoryPart(row){
 const preview=previewInventoryImport([row]);
 if(preview.skip.length)throw Error("A part with that part number or name is already registered.");
 return commitInventoryImport([row],preview);
}
export function updateInventoryPart(id,patch,expected){
 requireAccess(true);
 const notes=loadNotes(),i=notes.inventory.findIndex(p=>p.id===id);
 if(i<0||JSON.stringify(notes.inventory[i])!==JSON.stringify(expected))throw Error("Part details changed; review before saving.");
 const next=normalizeInventoryPart({...notes.inventory[i],...patch,id,minimum:amount(patch.minimum??notes.inventory[i].minimum,{allowZero:true})});
 if(notes.inventory.some(p=>p.id!==id&&inventoryIdentity(p)===inventoryIdentity(next)))throw Error("Another part already has that part number or name.");
 notes.inventory[i]=next;persist(notes);return next;
}
export function recordStockMovement(id,kind,quantity,{expectedQuantity,note=""}={}){
 requireAccess(kind==="adjust");
 if(!["use","restock","return","adjust"].includes(kind))throw Error("Unknown inventory movement.");
 const notes=loadNotes(),part=notes.inventory.find(p=>p.id===id);
 if(!part)throw Error("Part no longer exists. Refresh inventory.");
 const current=inventoryCounts(notes).get(id)||0;
 if(current<0&&kind!=="adjust")throw Error("Concurrent stock usage needs a coach count correction before another movement.");
 const qty=amount(quantity,{allowZero:kind==="adjust"});
 if(kind==="adjust"){
  if(current!==expectedQuantity)throw Error("Stock changed while counting. Review current quantity and try again.");
  if(!String(note).trim())throw Error("Enter a short reason for the count correction.");
 }
 const delta=kind==="adjust"?qty-current:kind==="use"?-qty:qty;
 if(kind==="use"&&current<qty)throw Error("Not enough stock. Recount before recording more usage.");
 if(current+delta>MAX_STOCK_AMOUNT)throw Error("Stock quantity exceeds the supported limit.");
 if(!delta)return {quantity:current,message:"Count already matches."};
 notes.stockMoves.push(movement(id,kind,delta,String(note)));
 persist(notes);return {quantity:current+delta,message:part.name+" · "+(current+delta)+" remaining"};
}
export function inventoryStatus(part){
 if(part.quantity<0)return {key:"review",label:"Count needs review"};
 if(part.quantity===0)return {key:"out",label:"Out of stock"};
 if(part.quantity<=part.minimum)return {key:"low",label:"Low stock"};
 return {key:"good",label:"In stock"};
}
function csvCell(value){
 if(typeof value==="number")return String(value);
 let s=String(value??"");
 // Never turn a part number, note or location into an executable formula.
 if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function inventoryCsv(mode="stock",notes=loadNotes()){
 if(!canViewInventory())throw Error("Inventory is unavailable for this role.");
 const parts=inventoryView(notes);
 let rows;
 if(mode==="stock")rows=[["Part","Part number","Category","Location","Quantity","Minimum","Status"],...parts.map(p=>[p.name,p.sku,p.category,p.location,p.quantity,p.minimum,inventoryStatus(p).label])];
 else if(mode==="history"){
  const byId=new Map(parts.map(p=>[p.id,p]));
  rows=[["Movement ID","Part","Part number","Type","Quantity change","Time","Role","Event","Match","Note"],...notes.stockMoves.map(m=>[m.id,byId.get(m.partId)?.name||"",byId.get(m.partId)?.sku||"",m.kind,m.delta,m.at,ROLES[m.role]?.label||m.role,m.event,m.match,m.note])];
 }else throw Error("Invalid export type.");
 return "\ufeff"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";
}
