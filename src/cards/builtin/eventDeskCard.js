/* Jiggawattz Pit Command: local event schedule and per-match readiness. GPL-3.0. */
import { config } from "../../../config.js";
import { readJson, writeJson } from "../../core/storage.js";
import { loadNotes, saveNotes, normalizeItem, SECTIONS } from "../../data/pitNotes.js";

const KEY = "team6344-event-desk-v1";
const CHECKS = ["Mechanical inspection", "Electrical / battery", "Software & controls", "Bumpers and inspection", "Drive team ready"];
const clean = (value, length = 100) => String(value ?? "").trim().slice(0, length);
export function normalizeDesk(raw) {
  const matches = Array.isArray(raw?.matches) ? raw.matches.slice(0, 250).map((m, i) => ({
    id: clean(m.id || String(i), 120), label: clean(m.label, 30), time: clean(m.time, 30),
    alliance: ["red", "blue"].includes(m.alliance) ? m.alliance : "",
    partners: clean(m.partners), opponents: clean(m.opponents),
    checks: CHECKS.map((_, n) => Boolean(m.checks?.[n])), signedBy: clean(m.signedBy, 60),
    finished: Boolean(m.finished), signedAt: clean(m.signedAt, 40),
  })).filter((m)=>m.label) : [];
  return {name: clean(raw?.name, 120), matches};
}
const load = () => normalizeDesk(readJson(KEY, {}));
const save = (desk) => writeJson(KEY, normalizeDesk(desk));
export function isReady(m) { return Boolean(m && m.signedBy && m.checks?.length === CHECKS.length && m.checks.every(Boolean)); }
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k,v] of Object.entries(props)) {
    if(k==="text") el.textContent=v;
    else if(k==="class") el.className=v;
    else if(k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if(k==="checked" || k==="disabled")el[k]=Boolean(v);
    else if(k==="value")el.value=v;
    else el.setAttribute(k,v);
  }
  el.append(...children);
  return el;
}
function button(text, callback, cls="desk-button") { return h("button", {text, type:"button", class:cls, onclick:callback}); }
function input(label, value, onChange, placeholder="") {
  const el=h("input",{value,placeholder, "aria-label":label, oninput:(e)=>onChange(e.target.value)});
  return h("label",{class:"desk-field"},h("span",{text:label}),el);
}
function parseCsv(text) {
  const lines=text.trim().split(/\r?\n/).filter(Boolean);
  // CSV deliberately supports quoted fields including commas. Newlines in fields are not supported.
  function row(line) { const out=[]; let item="",quoted=false; for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quoted&&line[i+1]==='"'){item+='"';i++;}else quoted=!quoted;}else if(c===","&&!quoted){out.push(item);item="";}else item+=c;}if(quoted)throw Error("Unfinished CSV quote");out.push(item);return out;}
  if(!lines.length)throw Error("Empty CSV");
  const header=row(lines.shift()).map(x=>x.trim().toLowerCase());
  if(!header.includes("match"))throw Error("CSV must have a match column");
  const matches=lines.map((line,i)=>{const values=row(line); const get=(name)=>values[header.indexOf(name)]||"";return {id:"csv-"+i,label:get("match"),time:get("time"),alliance:get("alliance").toLowerCase(),partners:get("partners"),opponents:get("opponents")};});
  return normalizeDesk({matches}).matches;
}
export function matchesFromTba(matches, team=6344) {
  const teamKey="frc"+team;
  return (Array.isArray(matches)?matches:[]).flatMap(m=>{
    const red=m.alliances?.red?.team_keys||[],blue=m.alliances?.blue?.team_keys||[];
    const alliance=red.includes(teamKey)?"red":blue.includes(teamKey)?"blue":"";
    if(!alliance)return [];
    const own=alliance==="red"?red:blue,other=alliance==="red"?blue:red;
    const label=m.comp_level==="qm"?"Q"+m.match_number:String(m.comp_level||"").toUpperCase()+" "+(m.set_number||1)+"-"+m.match_number;
    const stamp=m.predicted_time??m.time;
    return [{id:m.key,label,time:Number.isFinite(stamp)?new Date(stamp*1000).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"",alliance,partners:own.filter(t=>t!==teamKey).map(t=>t.replace(/^frc/,"")).join(", "),opponents:other.map(t=>t.replace(/^frc/,"")).join(", "),sort:stamp??m.match_number}];
  }).sort((a,b)=>a.sort-b.sort);
}
export function createEventDeskCard() {
  return {id:"event-desk-card",label:"Event Desk",icon:"tool",builtin:true,render(element) {
    if(element.querySelector(".event-desk"))return;
    const root=h("div",{class:"event-desk"});element.replaceChildren(root);
    let desk=load();
    let message="";
    const persist=()=>{if(!save(desk))message="Warning: local storage could not save. Export a backup."};
    const importTba=async()=>{
      const eventCode=clean(window.prompt("Enter the TBA event code (e.g. 2027miya). Internet is needed only for this import.")||"",30);
      if(!eventCode)return;
      if(!/^\d{4}[a-z0-9]+$/i.test(eventCode)){message="Enter a valid TBA event code.";draw();return;}
      const key=String(config.tbaapikey||"").trim();
      if(!key){message="Optional TBA import needs a read API key in Settings.";draw();return;}
      message="Downloading event schedule…";draw();
      try{
        const headers={"X-TBA-Auth-Key":key}; const api="https://www.thebluealliance.com/api/v3";
        const [a,b]=await Promise.all([fetch(api+"/event/"+eventCode,{headers}),fetch(api+"/team/frc"+config.teamNumber+"/event/"+eventCode+"/matches/simple",{headers})]);
        if(!a.ok||!b.ok)throw Error("TBA returned "+a.status+"/"+b.status);
        const event=await a.json();const matches=matchesFromTba(await b.json(),config.teamNumber);
        if(!matches.length)throw Error("No Team "+config.teamNumber+" matches published. Try again once the schedule is available.");
        if(!window.confirm("Import "+matches.length+" matches? Existing match records will be kept.")){message="Import cancelled.";draw();return;}
        const ids=new Set(desk.matches.map(m=>m.id));
        const additions=matches.filter(m=>!ids.has(m.id));desk.name=event.name||eventCode;desk.matches.push(...additions);desk=normalizeDesk(desk);persist();message="Imported "+additions.length+" new matches.";draw();
      }catch(err){message="Could not import: "+err.message;draw();}
    };
    const draw=()=>{
      const current=desk.matches.find(m=>!m.finished);
      const ready=isReady(current);
      const status=h("div",{class:"desk-status "+(ready?"good":"not-ready"),role:"status",text:current?(ready?"SIGNED OFF · ROBOT READY":"ROBOT NOT READY"):"NO UPCOMING MATCH"});
      const eventName=input("Event",desk.name,(v)=>{desk.name=v;persist();},"Competition name");
      const heading=h("div",{class:"desk-heading"},h("strong",{text:"Event desk"}),h("span",{class:"desk-offline",text:"Offline"}));
      const matchTitle=h("div",{class:"desk-match-title"},h("span",{text:current?"NEXT MATCH":"MATCH QUEUE"}),h("h2",{text:current?current.label:"Add or import a match"}));
      const main=h("div",{class:"desk-current"},h("div",{class:"desk-match-top"},matchTitle,status));
      if(current) {
        const signed=h("span",{class:"desk-signed",text:current.signedBy?"Signed by "+current.signedBy:"Not signed off"});
        const progress=h("progress",{class:"desk-progress",max:CHECKS.length,value:current.checks.filter(Boolean).length,"aria-label":"Readiness checks complete"});
        const count=h("span",{class:"desk-check-count","aria-live":"polite",text:current.checks.filter(Boolean).length+" / "+CHECKS.length+" complete"});
        const sign=h("input",{placeholder:"Student initials / name","aria-label":"Sign-off initials",value:current.signedBy});
        const invalidate=()=>{if(current.signedBy)sign.value="";current.signedBy="";current.signedAt="";persist();status.className="desk-status not-ready";status.textContent="ROBOT NOT READY";signed.textContent="Not signed off";progress.value=current.checks.filter(Boolean).length;count.textContent=progress.value+" / "+CHECKS.length+" complete";};
        const alliance=h("span",{class:"desk-alliance "+(current.alliance||"unassigned"),text:current.alliance?current.alliance.toUpperCase()+" ALLIANCE":"ALLIANCE TBD"});
        main.append(h("div",{class:"desk-match-meta"},alliance,h("span",{class:"desk-match-time",text:current.time||"Time TBD"})),h("div",{class:"desk-teams"},h("div",{},h("span",{text:"Partners"}),h("strong",{text:current.partners||"TBD"})),h("div",{},h("span",{text:"Opponents"}),h("strong",{text:current.opponents||"TBD"}))));
        const checks=h("div",{class:"desk-checks"});
        CHECKS.forEach((label,index)=>checks.append(h("label",{class:"desk-check"},h("input",{type:"checkbox",class:"desk-checkbox",checked:current.checks[index],onchange:(e)=>{current.checks[index]=e.target.checked;invalidate();}}),h("span",{text:label}))));
        const progressSection=h("div",{class:"desk-readiness"},h("div",{class:"desk-section-heading"},h("h3",{text:"Robot readiness"}),count),progress,checks);
        main.append(progressSection,h("div",{class:"desk-signoff"},signed,h("div",{class:"desk-sign"},sign,button("Sign off",()=>{if(!current.checks.every(Boolean)||!clean(sign.value,60)){message="Complete all checks and enter initials.";draw();return;} current.signedBy=clean(sign.value,60);current.signedAt=new Date().toISOString();persist();message="Readiness recorded.";draw();},"desk-button primary"))),button("Match complete → next",()=>{if(!window.confirm("Mark "+current.label+" completed and advance to the next match?"))return;current.finished=true;persist();draw();},"desk-button next"));
      }
      const list=h("div",{class:"desk-list"},h("h3",{text:"Match queue ("+desk.matches.filter(m=>m.finished).length+"/"+desk.matches.length+" complete)"}));
      desk.matches.forEach((m)=>{
        const row=h("div",{class:"desk-row"+(m===current?" current":"")+(m.finished?" finished":"")},h("span",{text:(m.finished?"✓ ":"")+m.label+" · "+(m.time||"TBD")+(m.alliance?" · "+m.alliance:"")}),button("Edit",()=>editor(m)),button("Remove",()=>{if(window.confirm("Remove "+m.label+"?")){desk.matches=desk.matches.filter(x=>x.id!==m.id);persist();draw();}},"desk-button danger"));list.append(row);
      });
      const file=h("input",{type:"file",accept:".csv,.json,text/csv,application/json",style:"display:none",onchange:async(e)=>{
        try{const f=e.target.files?.[0];if(!f)return;if(f.size>2*1024*1024)throw Error("Schedule file too large");let incoming;const data=await f.text();if(f.name.toLowerCase().endsWith(".json"))incoming=normalizeDesk(JSON.parse(data)).matches;else incoming=parseCsv(data);
          if(!incoming.length)throw Error("No valid matches found");if(!window.confirm("Append "+incoming.length+" matches to the queue?"))return;
          desk.matches.push(...incoming.map(m=>({...m,id:crypto.randomUUID(),checks:[false,false,false,false,false],signedAt:"",signedBy:"",finished:false})));desk=normalizeDesk(desk);persist();message="Imported "+incoming.length+" matches.";draw();
        }catch(err){message=err.message;draw();}
      }});
      root.replaceChildren(heading,eventName,main,h("div",{class:"desk-actions"},button("+ Add match",()=>editor(null),"desk-button primary"),button("Import CSV/JSON",()=>file.click()),button("Load TBA event",importTba),file),h("p",{class:"desk-message",text:message||"CSV columns: match,time,alliance,partners,opponents"}),list);
    };
    const editor=(existing)=>{
      const draft=existing?{...existing,checks:[...existing.checks]}:{id:crypto.randomUUID(),label:"",time:"",alliance:"",partners:"",opponents:"",checks:CHECKS.map(()=>false),signedBy:"",signedAt:"",finished:false};
      const sel=h("select",{"aria-label":"Alliance",onchange:(e)=>{draft.alliance=e.target.value;}},...["","red","blue"].map(v=>h("option",{value:v,text:v||"Unassigned"})));sel.value=draft.alliance;
      root.replaceChildren(h("h2",{text:existing?"Edit match":"Add match"}),input("Match number",draft.label,v=>draft.label=v,"Q12"),input("Scheduled time",draft.time,v=>draft.time=v,"10:45 AM"),h("label",{class:"desk-field"},h("span",{text:"Alliance"}),sel),input("Alliance partners",draft.partners,v=>draft.partners=v,"254, 1678"),input("Opponents",draft.opponents,v=>draft.opponents=v,""),h("div",{class:"desk-actions"},button("Save",()=>{if(!clean(draft.label,30)){message="Match number is required.";draw();return;}if(existing)Object.assign(existing,draft);else desk.matches.push(draft);persist();draw();},"desk-button primary"),button("Cancel",draw)));
    };
    draw();
  }};
}
export function installBackupApi() {
  window.PitCommandBackup=()=>({format:"team6344-pitcommand-v1",date:new Date().toISOString(),event:load(),notes:loadNotes()});
  window.PitCommandRestore=(backup)=>{
    if(backup?.format!=="team6344-pitcommand-v1"||!Array.isArray(backup.event?.matches)||!backup.notes||!SECTIONS.every(k=>Array.isArray(backup.notes[k])))return false;
    const notes={version:2,...Object.fromEntries(SECTIONS.map(k=>[k,backup.notes[k].slice(0,1000).filter(x=>x&&typeof x==="object").map(x=>normalizeItem(k,x))]))};
    return save(normalizeDesk(backup.event)) && saveNotes(notes);
  };
}
