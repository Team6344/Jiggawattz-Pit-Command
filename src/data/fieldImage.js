// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// The bundled field image is WPILib BSD-3-Clause; see public/fields/WPILib-LICENSE.txt.
export const FIELD_DB_NAME="jiggagrid-field-image-v1";
const DB=FIELD_DB_NAME,STORE="field",KEY="current";
export const DEFAULT_FIELD={title:"2026 REBUILT field",src:new URL("fields/2026-rebuilt.webp",document.baseURI).href,credit:"2026 field image · FIRST and WPILib contributors"};
let cached,loading;
function database(){
  return new Promise((resolve,reject)=>{
    if(typeof indexedDB==="undefined"){reject(Error("Local image storage unavailable."));return;}
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
}
async function transact(mode,fn){
  const db=await database();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,mode),req=fn(tx.objectStore(STORE));
    tx.oncomplete=()=>resolve(req.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error("Field image storage failed."));
  });}finally{db.close();}
}
export async function getFieldImage(){
  if(cached)return cached;
  if(!loading)loading=transact("readonly",s=>s.get(KEY)).then(v=>v?.src&&v?.title?v:DEFAULT_FIELD).catch(()=>DEFAULT_FIELD).then(v=>(cached=v));
  return loading;
}
export async function saveFieldImage(file){
  if(!file||(!["image/png","image/jpeg","image/webp"].includes(file.type)&&!/\.(png|jpe?g|webp)$/i.test(file.name))||file.size>6*1024*1024)throw Error("Choose a PNG, JPEG or WebP image up to 6 MB.");
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=url;await image.decode();
    if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>30_000_000)throw Error("Image is too large. Resize it before importing.");
    const canvas=document.createElement("canvas"),scale=Math.min(1,1920/image.naturalWidth,1920/image.naturalHeight);
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("Could not prepare the image.");
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const src=canvas.toDataURL("image/webp",0.86);
    if(src.length>3_000_000)throw Error("Could not store such a large image.");
    const title=(file.name.replace(/\.[^.]+$/,"").trim()||"Custom field").slice(0,100);
    const value={title,src,credit:"Local field image · loaded on this tablet"};
    await transact("readwrite",s=>s.put(value,KEY));cached=value;loading=undefined;return value;
  }finally{URL.revokeObjectURL(url);}
}
export async function resetFieldImage(){
  await transact("readwrite",s=>s.delete(KEY));cached=DEFAULT_FIELD;loading=undefined;return cached;
}
