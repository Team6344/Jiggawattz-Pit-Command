// SPDX-License-Identifier: GPL-3.0-only
// Team 6344: optional read-only online analytics. No pit records or keys in cache.
import {readJson,writeJson} from "../core/storage.js";

export const CACHE_KEY = "jiggagrid.optionalStats.v1";
export const REFRESH_MIN_MS = 30_000;
export const STALE_MS = 5*60_000;
const MAX_CACHE = 30;
const STATBOTICS = "https://api.statbotics.io/v3";
const TBA = "https://www.thebluealliance.com/api/v3";
const finite = v => typeof v === "number" && Number.isFinite(v) ? v : null;
const integer = v => Number.isInteger(v) && v>=0 ? v : null;
const positive = v => Number.isInteger(v) && v>0 ? v : null;
const fraction = v => finite(v)!==null && v>=0 && v<=1 ? v : null;
const text = v => typeof v==="string" ? v.slice(0,120) : "";
const object = v => v && typeof v==="object" && !Array.isArray(v);

export function statsSelection(team,year,event=""){
  const t=String(team).trim(),y=String(year).trim(),e=String(event).trim().toLowerCase();
  if(!/^[1-9]\d{0,4}$/.test(t)||!/^20\d{2}$/.test(y))throw Error("Enter a valid team and four-digit season.");
  if(e&&!/^20\d{2}[a-z0-9]{1,24}$/.test(e))throw Error("Enter a valid event key (for example 2026miya).");
  if(e&&e.slice(0,4)!==y)throw Error("The event key and season must match.");
  return {team:Number(t),year:Number(y),event:e};
}
function record(obj){
  const wins=integer(obj?.wins),losses=integer(obj?.losses),ties=integer(obj?.ties);
  return wins===null||losses===null||ties===null?null:{wins,losses,ties};
}
function epa(data){
  const total=finite(data?.total_points);
  if(total===null)throw Error("Statbotics returned no usable EPA.");
  return {total,normalized:finite(data.norm),auto:finite(data.breakdown?.auto_points),teleop:finite(data.breakdown?.teleop_points),endgame:finite(data.breakdown?.endgame_points),max:finite(data.stats?.max)};
}
function rank(value){
  return {rank:positive(value?.rank),count:positive(value?.team_count),percentile:fraction(value?.percentile)};
}
export function normalizeSeason(data,s){
  if(!object(data)||data.team!==s.team||data.year!==s.year)throw Error("Statbotics returned a different or invalid team/season.");
  return {team:s.team,year:s.year,name:text(data.name),epa:epa(data.epa),record:record(data.record),
    world:rank(data.epa?.ranks?.total),district:rank(data.epa?.ranks?.district),country:rank(data.epa?.ranks?.country),state:rank(data.epa?.ranks?.state)};
}
export function normalizeEvent(data,s){
  if(!object(data)||data.team!==s.team||data.year!==s.year||data.event!==s.event)throw Error("Statbotics returned a different or invalid team/event.");
  const qual=data.record?.qual;
  return {team:s.team,year:s.year,event:s.event,name:text(data.event_name),epa:epa(data.epa),
    record:record(qual),rank:positive(qual?.rank),count:positive(qual?.num_teams),rankingPoints:finite(qual?.rps),rankingPointsPerMatch:finite(qual?.rps_per_match)};
}
export function normalizeStandings(data,s){
  if(!Array.isArray(data?.rankings))throw Error("TBA returned invalid event rankings.");
  const row=data.rankings.find(r=>r?.team_key==="frc"+s.team);
  if(!row||positive(row.rank)===null)throw Error("No event rank is published for this team.");
  const sortOrders=Array.isArray(data.sort_order_info)?data.sort_order_info:[];
  const scores=Array.isArray(row.sort_orders)?row.sort_orders:[];
  return {team:s.team,event:s.event,rank:row.rank,count:data.rankings.length,record:record(row.record),
    scores:sortOrders.slice(0,8).map((v,i)=>({name:text(v?.name),value:finite(scores[i])})).filter(v=>v.name&&v.value!==null),
    rankingPoints:Array.isArray(data.extra_stats_info)&&Array.isArray(row.extra_stats)?finite(row.extra_stats[data.extra_stats_info.findIndex(v=>/^(total )?ranking points$/i.test(v?.name||""))]):null};
}
const cacheId=(kind,s)=>kind+":"+s.team+":"+s.year+(kind==="season"?"":":"+s.event);
export function readStats(kind,s){
  const all=readJson(CACHE_KEY,{});const item=all?.[cacheId(kind,s)];
  if(!object(item)||!object(item.data)||!Number.isFinite(item.savedAt)||item.savedAt<0||item.data.team!==s.team||
     (kind==="season"?item.data.year!==s.year:item.data.event!==s.event))return null;
  return item;
}
export function cacheStats(kind,s,data,now=Date.now()){
  const previous=readJson(CACHE_KEY,{});
  const all=object(previous)?previous:{};
  const items=Object.entries({...all,[cacheId(kind,s)]:{savedAt:now,data}})
    .filter(([,v])=>object(v)&&Number.isFinite(v.savedAt))
    .sort((a,b)=>b[1].savedAt-a[1].savedAt).slice(0,MAX_CACHE);
  return writeJson(CACHE_KEY,Object.fromEntries(items));
}
export function statsAge(item,now=Date.now()){
  if(!item)return null;
  const minutes=Math.max(0,Math.floor((now-item.savedAt)/60_000));
  return minutes<1?"less than a minute ago":minutes<60?`${minutes} min ago`:minutes<1440?`${Math.floor(minutes/60)} h ago`:`${Math.floor(minutes/1440)} d ago`;
}
function source(kind,s,key){
  if(kind==="season")return {url:`${STATBOTICS}/team_year/${s.team}/${s.year}`,normalize:normalizeSeason,headers:{}};
  if(!s.event)throw Error("Select an event to see event statistics.");
  if(kind==="event")return {url:`${STATBOTICS}/team_event/${s.team}/${s.event}`,normalize:normalizeEvent,headers:{}};
  if(kind==="standings"){
    if(typeof key!=="string"||!key.trim())throw Error("Add a TBA read key in Settings for official standings.");
    return {url:`${TBA}/event/${s.event}/rankings`,normalize:normalizeStandings,headers:{"X-TBA-Auth-Key":key.trim()}};
  }
  throw Error("Unknown stats source.");
}
export function createStatsClient({fetcher=(...args)=>fetch(...args),online=()=>navigator.onLine!==false,clock=()=>Date.now(),timeoutMs=12_000}={}){
  const attempts=new Map(),inFlight=new Map();
  async function refresh(kind,selection,tbaKey=""){
    const s=statsSelection(selection.team,selection.year,selection.event);
    const key=cacheId(kind,s);
    if(inFlight.has(key))return inFlight.get(key);
    const cached=()=>readStats(kind,s);
    const now=clock();
    if(!online())return {item:cached(),error:"Offline — saved data only."};
    if(attempts.has(key)&&now-attempts.get(key)<REFRESH_MIN_MS)return {item:cached(),error:"Refresh limited to once every 30 seconds."};
    let request;
    try{request=source(kind,s,tbaKey);}catch(e){return {item:cached(),error:e.message};}
    attempts.set(key,now);
    if(attempts.size>100)attempts.delete(attempts.keys().next().value);
    const operation=Promise.resolve().then(async()=>{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
      try{
        const response=await fetcher(request.url,{method:"GET",headers:request.headers,credentials:"omit",redirect:"error",cache:"no-store",signal:controller.signal});
        if(response.status===429)throw Error("Provider rate limit — wait before retrying.");
        if(response.status===404)throw Error("No data published for this selection.");
        if(!response.ok)throw Error(`Provider unavailable (HTTP ${response.status}).`);
        const data=request.normalize(await response.json(),s);
        const item={savedAt:clock(),data};
        const saved=cacheStats(kind,s,data,item.savedAt);
        return {item,error:saved?"":"Could not save stats offline."};
      }catch(e){
        const error=e?.name==="AbortError"?"Request timed out.":e instanceof TypeError?"Could not reach provider.":e?.name==="SyntaxError"?"Provider returned invalid JSON.":String(e?.message||"Provider unavailable.");
        return {item:cached(),error};
      }finally{clearTimeout(timer);inFlight.delete(key);}
    });
    inFlight.set(key,operation);return operation;
  }
  return {refresh};
}
export const statsClient=createStatsClient();
