// SPDX-License-Identifier: GPL-3.0-only
// Replaces inherited Match13 integration; optional TBA/Statbotics independent of pit sync.
import { config } from "../../../config.js";
import { setCardAutoScroll } from "./autoScroll.js";
import { computeEventStats } from "../../core/teamStats.js";
import { readString,writeString } from "../../core/storage.js";
import { statsSelection,statsClient,readStats,statsAge,STALE_MS } from "../../data/optionalStats.js";

const dash="–";
const format=(v,d=1)=>typeof v==="number"&&Number.isFinite(v)?v.toFixed(d).replace(/\.?0+$/,""):dash;
const record=v=>v?`${v.wins}-${v.losses}-${v.ties}`:dash;
const rank=(v,count)=>v?`#${v}${count?` of ${count}`:""}`:dash;
function h(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function section(body,title,rows){
  const block=h("section","stats-section");block.append(h("h3","stats-section-title",title));
  for(const [name,value,accent] of rows){const row=h("div","stats-row");row.append(h("span","stats-label",name),h("span",accent?"stats-value stats-accent":"stats-value",String(value??dash)));block.append(row);}
  body.append(block);return block;
}
function sourceStatus(block,item,error){
  const old=item&&(navigator.onLine===false||Date.now()-item.savedAt>STALE_MS||Boolean(error));
  block.append(h("p",error?"stats-error":"stats-message",item?`${old?"Saved snapshot":"Fetched"} ${statsAge(item)} · ${new Date(item.savedAt).toLocaleString()}${error?" · "+error:""}`:error||"Not loaded. Refresh when connected."));
}
function reportStatus(element,items,errors){
  const times=items.filter(Boolean).map(x=>x.savedAt),lastUpdate=times.length?Math.max(...times):null;
  const state=navigator.onLine===false?"offline":errors.some(Boolean)?(times.length?"stale":"failed"):lastUpdate===null?"none":Date.now()-lastUpdate>STALE_MS?"stale":"fresh";
  element._cardStatus={state,color:{fresh:"green",stale:"yellow",offline:"red",failed:"red",none:"grey"}[state],lastUpdate};
  window.dispatchEvent(new CustomEvent("pitbeacon:card-status"));
}
function epaRows(data){
  if(!data)return [];
  const e=data.epa;
  return [["Expected points added (EPA)",format(e.total),true],["Autonomous EPA",format(e.auto)],["Teleop EPA",format(e.teleop)],["Endgame EPA",format(e.endgame)],["Normalized EPA",format(e.normalized)],["Peak EPA",format(e.max)]];
}
export function createStatsCard(){
  return {id:"stats-card",label:"Team Stats",icon:"chart-bar",builtin:true,statusSource:"statbotics",
    settings:{autoScroll:{type:"checkbox",label:"Auto-scroll team stats",default:false},autoScrollSpeed:{type:"number",label:"Scroll speed",default:30,min:5,max:120,step:1},showEventStats:{type:"checkbox",label:"Show event standing and scoring",default:true}},
    render(element,state,sdk){
      const team=String(sdk.getConfig("teamNumber")||"").trim();
      const settings=sdk.getCardSettings("stats-card",{autoScroll:false,autoScrollSpeed:30,showEventStats:true});
      const currentEvent=state.currentEventData?.key||"";
      const season=state.fullDate instanceof Date?state.fullDate.getFullYear():new Date().getFullYear();
      if(!element._statsContext||element._statsContext.team!==team){
        const root=h("div","stats-shell"),body=h("div","stats-body"),controls=h("div","stats-hero");
        const heading=h("div","stats-team-heading");heading.append(h("strong",null,`Team ${team||"–"}`),h("span","stats-year","Optional online stats"));controls.append(heading);
        const yearEl=h("input",null);yearEl.type="number";yearEl.min="2000";yearEl.max="2099";yearEl.value=readString("jiggagrid.stats.year",String(currentEvent?.slice(0,4)||season));yearEl.setAttribute("aria-label","Stats season");
        const eventEl=h("input",null);eventEl.placeholder="Event key (optional)";eventEl.value=readString("jiggagrid.stats.event",currentEvent);eventEl.setAttribute("aria-label","Stats event key");
        const yearLabel=h("label","desk-field");yearLabel.append(h("span",null,"Season"),yearEl);
        const eventLabel=h("label","desk-field");eventLabel.append(h("span",null,"Event key"),eventEl);
        const refresh=h("button","desk-button primary","Refresh online stats");refresh.type="button";
        const help=h("p","stats-message","Optional internet only; pit records and Bluetooth work offline.");
        controls.append(yearLabel,eventLabel,refresh,help);body.append(controls);const results=h("div");body.append(results);root.append(body);element.replaceChildren(root);
        const ctx={team,yearEl,eventEl,refresh,results,body,errors:{},busy:false,state,settings,lastKey:"",autoEvent:readString("jiggagrid.stats.event")===null};
        element._statsContext=ctx;
        const select=()=>statsSelection(ctx.team,ctx.yearEl.value,ctx.eventEl.value);
        const changed=()=>{ctx.autoEvent=false;ctx.errors={};ctx.lastKey="";writeString("jiggagrid.stats.year",ctx.yearEl.value);writeString("jiggagrid.stats.event",ctx.eventEl.value);draw(ctx,element);};
        yearEl.addEventListener("change",changed);eventEl.addEventListener("change",()=>{if(/^20\d{2}[a-z0-9]+$/i.test(eventEl.value.trim()))yearEl.value=eventEl.value.trim().slice(0,4);changed();});
        refresh.addEventListener("click",async()=>{
          let selection;try{selection=select();}catch(e){ctx.errors={selection:e.message};draw(ctx,element);return;}
          if(ctx.busy)return;ctx.busy=true;ctx.errors={};refresh.disabled=true;refresh.textContent="Refreshing…";yearEl.disabled=true;eventEl.disabled=true;draw(ctx,element);
          const kinds=selection.event?["season","event","standings"]:["season"];
          try{
            const outcomes=await Promise.all(kinds.map(k=>statsClient.refresh(k,selection,k==="standings"?config.tbaapikey:"")));
            ctx.errors=Object.fromEntries(kinds.map((k,i)=>[k,outcomes[i].error]));
          }finally{
            ctx.busy=false;refresh.disabled=false;refresh.textContent="Refresh online stats";yearEl.disabled=false;eventEl.disabled=false;
            if(element._statsContext===ctx){ctx.lastKey="";draw(ctx,element);}
          }
        });
      }
      const ctx=element._statsContext;ctx.state=state;ctx.settings=settings;
      if(ctx.autoEvent&&!ctx.busy&&currentEvent&&!ctx.eventEl.value){ctx.eventEl.value=currentEvent;ctx.yearEl.value=currentEvent.slice(0,4);}
      const key=JSON.stringify([ctx.yearEl.value,ctx.eventEl.value,state.currentEventData?.key,state.dataStatus?.lastUpdate,navigator.onLine,settings.showEventStats,Math.floor(Date.now()/60000)]);
      if(key!==ctx.lastKey){ctx.lastKey=key;draw(ctx,element);}
      setCardAutoScroll(ctx.body,settings.autoScroll,settings.autoScrollSpeed);
    }};
}
function draw(ctx,element){
  const body=ctx.results;body.replaceChildren();
  let s;try{s=statsSelection(ctx.team,ctx.yearEl.value,ctx.eventEl.value);}catch(e){body.append(h("p","stats-error",e.message));reportStatus(element,[],[e.message]);return;}
  const season=readStats("season",s),event=s.event?readStats("event",s):null,standing=s.event?readStats("standings",s):null;
  if(ctx.settings.showEventStats!==false&&s.event){
    const v=standing?.data;
    const block=section(body,"Event standings · The Blue Alliance",v?[["Qualification rank",rank(v.rank,v.count),true],["Qualification record",record(v.record)],...v.scores.map(x=>[x.name,format(x.value)]),...(v.rankingPoints!==null?[["Ranking points",format(v.rankingPoints)]]:[])]:[]);
    // Existing TBA event snapshot still works if explicit optional rankings haven't been fetched.
    const state=ctx.state;
    if(state.currentEventData?.key===s.event&&!v){
      const rows=computeEventStats({matches:null,rankings:state.currentRankings,summary:null,teamNumber:s.team}).flatMap(x=>x.rows.map(r=>[r.label,r.value,r.accent]));
      if(rows.length){const fallback=section(body,"Current TBA dashboard snapshot",rows);sourceStatus(fallback,state.dataStatus?.lastUpdate?{savedAt:state.dataStatus.lastUpdate}:null,state.dataStatus?.stale?"Saved or stale TBA data.":"");}
    }
    sourceStatus(block,standing,ctx.errors.standings);
  }
  const seasonData=season?.data;
  const ranks=seasonData?[["Season record",record(seasonData.record)],["Global EPA rank",rank(seasonData.world.rank,seasonData.world.count),true],["Global EPA percentile",seasonData.world.percentile===null?dash:format(seasonData.world.percentile*100)+"%"],["District EPA rank",rank(seasonData.district.rank,seasonData.district.count)]]:[];
  const seasonSection=section(body,`Season ${s.year} · Statbotics estimates`,[...epaRows(seasonData),...ranks]);sourceStatus(seasonSection,season,ctx.errors.season);
  if(s.event){
    const e=event?.data;
    const reported=e&&!standing?[["Statbotics-reported qual rank",rank(e.rank,e.count)],["Reported qual record",record(e.record)],["Reported ranking points",format(e.rankingPoints)]]:[];
    const eventSection=section(body,`${s.event} · Statbotics event EPA`,[...epaRows(e),...reported]);sourceStatus(eventSection,event,ctx.errors.event);
  }
  if(!s.event)body.append(h("p","stats-message","Enter an event key to look up official event standings and event EPA."));
  body.append(h("p","stats-message","EPA estimates scoring contribution; it is not an official qualification rank. Data is stored locally."));
  reportStatus(element,[season,event,standing],Object.values(ctx.errors));
}
