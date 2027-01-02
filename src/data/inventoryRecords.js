// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
// Catalogue entries and movement records are independent causal sync records.
// Quantities are always derived from the ledger; never merge absolute counts.
export const INVENTORY_SECTIONS=["inventory","stockMoves"];
export const MAX_INVENTORY_ITEMS=500,MAX_STOCK_MOVES=1000,MAX_STOCK_AMOUNT=999999,MAX_INVENTORY_CHARS=300000;
const ID=/^[A-Za-z0-9_.:-]{1,120}$/;
const ROLES=new Set(["all","mechanical","electrical","controls","drive"]);
const KINDS=new Set(["initial","use","restock","return","adjust"]);
const text=(x,max,required=false)=>{
 if(typeof x!=="string")throw Error("Invalid inventory text");
 const s=x.trim();
 // eslint-disable-next-line no-control-regex -- deliberately reject control characters in user input.
 if(s.length>max||(required&&!s)||/[\u0000-\u001f\u007f]/.test(s))throw Error("Invalid inventory text");
 return s;
};
function id(x){if(typeof x!=="string"||!ID.test(x))throw Error("Invalid inventory record ID");return x;}
function whole(x,max=MAX_STOCK_AMOUNT){if(!Number.isSafeInteger(x)||x<0||x>max)throw Error("Inventory quantities must be whole numbers from 0 to "+max+".");return x;}
export function inventoryIdentity(p){
 const normalized=s=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
 return p.sku?"sku:"+normalized(p.sku):"name:"+normalized(p.name);
}
export function normalizeInventoryPart(raw){
 return {id:id(raw.id),name:text(raw.name,120,true),sku:text(raw.sku??"",100),category:text(raw.category??"",100),location:text(raw.location??"",100),minimum:whole(raw.minimum)};
}
export function normalizeStockMove(raw){
 const delta=raw.delta,kind=raw.kind;
 if(!KINDS.has(kind)||!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>MAX_STOCK_AMOUNT||
    (kind==="use"&&delta>=0)||(["initial","restock","return"].includes(kind)&&delta<=0))throw Error("Invalid stock movement");
 if(!ROLES.has(raw.role))throw Error("Invalid inventory role");
 const at=text(raw.at,40,true);
 if(!Number.isFinite(Date.parse(at)))throw Error("Invalid stock movement time");
 return {id:id(raw.id),partId:id(raw.partId),kind,delta,at,role:raw.role,event:text(raw.event??"",120),match:text(raw.match??"",30),note:text(raw.note??"",120)};
}
export const sectionLimit=section=>section==="inventory"?MAX_INVENTORY_ITEMS:section==="stockMoves"?MAX_STOCK_MOVES:1000;
export function validateInventory(notes){
 const parts=notes.inventory??[],moves=notes.stockMoves??[];
 if(!Array.isArray(parts)||!Array.isArray(moves)||parts.length>MAX_INVENTORY_ITEMS||moves.length>MAX_STOCK_MOVES)throw Error("Pit inventory limit reached; export and review stock records.");
 if(JSON.stringify([parts,moves]).length>MAX_INVENTORY_CHARS)throw Error("Pit inventory storage limit reached; export and review stock records.");
 const keys=new Set(),ids=new Set(),moveIds=new Set();
 for(const raw of parts){
  const p=normalizeInventoryPart(raw),key=inventoryIdentity(p);
  if(ids.has(p.id)||keys.has(key))throw Error("Duplicate inventory part: "+p.name+". Review catalogue before syncing.");
  ids.add(p.id);keys.add(key);
 }
 for(const raw of moves){
  const m=normalizeStockMove(raw);
  if(moveIds.has(m.id)||!ids.has(m.partId))throw Error("Stock movement has a duplicate ID or unknown part.");
  moveIds.add(m.id);
 }
 return true;
}
export function inventoryCounts(notes){
 const counts=new Map((notes.inventory??[]).map(p=>[p.id,0]));
 for(const m of notes.stockMoves??[])if(counts.has(m.partId))counts.set(m.partId,counts.get(m.partId)+m.delta);
 return counts;
}
