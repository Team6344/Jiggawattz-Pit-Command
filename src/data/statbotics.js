/* SPDX-License-Identifier: GPL-3.0-only
 * Optional, explicit-only Statbotics event EPA reference. Never sends or reads scouting records.
 * API contract: https://api-statbotics.popcornpenguins.com/openapi.json — GET /v3/team_events.
 * EPA describes an estimated scoring contribution, not an official score or scout observation.
 */
const root=globalThis;
const API='https://api-statbotics.popcornpenguins.com/v3/team_events';
const CACHE_KEY='jiggagrid.statbotics.cache.v1';
const PAGE=250, MAX_TEAMS=1000, MAX_PAGES=5, MAX_BYTES=2*1024*1024, MAX_CACHE_EVENTS=8;
const STALE_MS=30*60*1000, TIMEOUT_MS=20000;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const validTeam=n=>Number.isInteger(n)&&n>0&&n<100000;
const validRating=n=>n===null||(typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1e6);
const validTimestamp=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
function eventKey(s){
 if(typeof s!=='string'||!/^20\d{2}[a-z0-9]{1,36}$/i.test(s.trim()))throw Error('Enter an exact FRC event code (e.g. 2026MIBEL).');
 return s.trim().toUpperCase();
}
function clock(now){
 const n=typeof now==='function'?now():now===undefined?Date.now():now;
 return Number.isFinite(n)?n:Date.now();
}
function storageOf(storage){
 if(storage!==undefined)return storage;
 try{return root.localStorage||null;}catch{return null;}
}
function metric(v){
 // V3 total_points is mean/sd in the current entity schema. Some historical
 // response fixtures use a scalar point estimate; per-phase breakdowns are nullable.
 if(v===undefined||v===null)return null;
 if(object(v)){if(!Object.prototype.hasOwnProperty.call(v,'mean'))throw Error('Invalid Statbotics EPA value.');v=v.mean;}
 if(!validRating(v))throw Error('Invalid Statbotics EPA value.');
 return v;
}
function parsePage(rows,key){
 if(!Array.isArray(rows)||rows.length>PAGE)throw Error('Invalid Statbotics response.');
 return rows.map(row=>{
  if(!object(row)||!validTeam(row.team)||typeof row.event!=='string'||row.event.toUpperCase()!==key
    ||(row.year!==undefined&&row.year!==Number(key.slice(0,4))))throw Error('Statbotics response event or team mismatch.');
  const epa=row.epa;
  if(epa!==undefined&&epa!==null&&!object(epa))throw Error('Invalid Statbotics EPA response.');
  const b=epa?.breakdown;
  if(b!==undefined&&b!==null&&!object(b))throw Error('Invalid Statbotics EPA breakdown.');
  return {teamNumber:row.team,total:metric(epa?.total_points),auto:metric(b?.auto_points),teleop:metric(b?.teleop_points),endgame:metric(b?.endgame_points)};
 });
}
function cacheRead(storage){
 try{
  const raw=storage?.getItem(CACHE_KEY);
  if(typeof raw!=='string'||raw.length>MAX_BYTES)return [];
  const data=JSON.parse(raw);
  if(!object(data)||data.version!==1||!Array.isArray(data.events)||data.events.length>MAX_CACHE_EVENTS)return [];
  const seen=new Set();
  return data.events.filter(item=>{
   if(!object(item)||typeof item.eventCode!=='string')return false;
   try{if(eventKey(item.eventCode)!==item.eventCode||seen.has(item.eventCode))return false;}catch{return false;}
   if(!(item.fetchedAt===null||validTimestamp(item.fetchedAt))||!Array.isArray(item.teams)||item.teams.length>MAX_TEAMS
      ||!(item.lastError===null||typeof item.lastError==='string'&&item.lastError.length<=200))return false;
   if((item.fetchedAt===null)!==(item.teams.length===0))return false;
   const teams=new Set();
   for(const t of item.teams){
    if(!object(t)||!validTeam(t.teamNumber)||teams.has(t.teamNumber)||!['total','auto','teleop','endgame'].every(k=>validRating(t[k])))return false;
    teams.add(t.teamNumber);
   }
   seen.add(item.eventCode);return true;
  }).map(item=>({eventCode:item.eventCode,fetchedAt:item.fetchedAt,lastError:item.lastError,teams:item.teams.map(t=>({teamNumber:t.teamNumber,total:t.total,auto:t.auto,teleop:t.teleop,endgame:t.endgame}))}));
 }catch{return [];}
}
function cacheWrite(storage,item){
 if(!storage)return false;
 try{
  const events=[item,...cacheRead(storage).filter(v=>v.eventCode!==item.eventCode)].slice(0,MAX_CACHE_EVENTS);
  const raw=JSON.stringify({version:1,events});
  if(raw.length>MAX_BYTES)return false;
  storage.setItem(CACHE_KEY,raw);
  return storage.getItem(CACHE_KEY)===raw;
 }catch{return false;}
}
function status(item,time){
 const fetched=item.fetchedAt===null?NaN:Date.parse(item.fetchedAt);
 return {...item,stale:!Number.isFinite(fetched)||time<fetched||time-fetched>STALE_MS||item.lastError!==null};
}
function read(eventCode,storage,now){
 const key=eventKey(eventCode), item=cacheRead(storageOf(storage)).find(v=>v.eventCode===key);
 return status(item||{eventCode:key,fetchedAt:null,teams:[],lastError:null},clock(now));
}
function path(key,offset){
 return API+'?event='+key.toLowerCase()+'&metric=team&ascending=true&limit='+PAGE+'&offset='+offset;
}
async function jsonBody(r){
 const length=r.headers?.get?.('content-length');
 if(length&&Number(length)>MAX_BYTES)throw Error('Statbotics response too large.');
 const enc=new TextEncoder();
 // A real fetch response is bounded while streaming. Android native adapter
 // enforces an equivalent byte bound before producing a Response-like object.
 if(r.body?.getReader){
  const reader=r.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0,raw='';
  try{
   for(;;){
    const result=await reader.read();if(result.done)break;
    if(!(result.value instanceof Uint8Array))throw Error('Invalid Statbotics response.');
    size+=result.value.byteLength;if(size>MAX_BYTES)throw Error('Statbotics response too large.');
    raw+=decoder.decode(result.value,{stream:true});
   }
   raw+=decoder.decode();return JSON.parse(raw);
  }catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
 }
 if(typeof r.text==='function'){
  const raw=await r.text();if(typeof raw!=='string'||raw.length>MAX_BYTES||enc.encode(raw).length>MAX_BYTES)throw Error('Statbotics response too large.');
  return JSON.parse(raw);
 }
 if(typeof r.json!=='function')throw Error('Invalid Statbotics response.');
 const rows=await r.json();
 if(!Array.isArray(rows)||rows.length>PAGE||enc.encode(JSON.stringify(rows)).length>MAX_BYTES)throw Error('Invalid Statbotics response.');
 return rows;
}

const safeReason=e=>{
 const m=String(e?.message||'');

 // Do not print raw server bodies, URLs, headers or transport exceptions.
 return /^Statbotics (HTTP \d{3}\.|request timed out\.|response too large\.|response event or team mismatch\.|returned duplicate teams\.|event exceeds 1000 teams\.|returned no EPA ratings\.|refresh cancelled\.)$/.test(m)||/^Invalid Statbotics (EPA value|EPA response|EPA breakdown|response)\.$/.test(m)?m:'Statbotics unavailable (network or invalid response).';
};
const generations=new Map();
async function refresh({eventCode,storage,fetchImpl,now,timeoutMs=TIMEOUT_MS,stillCurrent=()=>true}={}){
 const key=eventKey(eventCode),store=storageOf(storage);
 const old=read(key,store,now);
 const generation=(generations.get(key)||0)+1;generations.set(key,generation);
 const ctl=new AbortController();
 const current=()=>!ctl.signal.aborted&&generations.get(key)===generation&&stillCurrent();
 const ensure=()=>{if(!current())throw Error('Statbotics refresh cancelled.');};
 const timeout=Math.min(TIMEOUT_MS,Math.max(1,Number.isFinite(timeoutMs)?timeoutMs:TIMEOUT_MS));
 let timer;
 try{
  const fn=fetchImpl||root.fetch?.bind(root);
  if(typeof fn!=='function')throw Error('Statbotics unavailable.');
  const job=async()=>{
   const seen=new Set(),teams=[];
   for(let page=0;page<MAX_PAGES;page++){
    ensure();const url=path(key,page*PAGE);
    const response=await fn(url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:ctl.signal,headers:{Accept:'application/json'}});
    ensure();
    if(!response||response.redirected||(response.url&&response.url!==url))throw Error('Invalid Statbotics response.');
    if(!response.ok)throw Error('Statbotics HTTP '+(Number.isInteger(response.status)?response.status:503)+'.');
    const rows=parsePage(await jsonBody(response),key);ensure();
    if(teams.length+rows.length>MAX_TEAMS)throw Error('Statbotics event exceeds 1000 teams.');
    for(const row of rows){
     if(seen.has(row.teamNumber))throw Error('Statbotics returned duplicate teams.');
     seen.add(row.teamNumber);teams.push(row);
    }
    if(rows.length<PAGE){
     if(!teams.length||!teams.some(t=>['total','auto','teleop','endgame'].some(k=>t[k]!==null)))throw Error('Statbotics returned no EPA ratings.');
     return teams.sort((a,b)=>a.teamNumber-b.teamNumber);
    }
   }
   throw Error('Statbotics event exceeds 1000 teams.');
  };
  const teams=await Promise.race([job(),new Promise((_,reject)=>{
   timer=setTimeout(()=>{ctl.abort();reject(Error('Statbotics request timed out.'));},timeout);
  })]);
  ensure();
  const item={eventCode:key,fetchedAt:new Date(clock(now)).toISOString(),teams,lastError:null};
  if(!cacheWrite(store,item))item.lastError='Statbotics ratings downloaded; local cache could not be saved.';
  return status(item,clock(now));
 }catch(error){
  // An event/role change or superseded refresh must not touch the cache.
  const latest=read(key,store,now);
  if(generations.get(key)!==generation||!stillCurrent())return status({...latest,lastError:'Statbotics refresh cancelled.'},clock(now));
  const reason=safeReason(error);
  const base=latest.fetchedAt!==null?latest:old;
  const item={eventCode:key,fetchedAt:base.fetchedAt,teams:base.teams,lastError:reason};
  cacheWrite(store,item);return status(item,clock(now));
 }finally{clearTimeout(timer);ctl.abort();}
}
export {eventKey,read,refresh,CACHE_KEY,STALE_MS,PAGE,MAX_TEAMS,MAX_BYTES};

