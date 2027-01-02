// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import {batteryHealthView,canViewBatteryHealth,canManageBatteryHealth,recordBeakTest,saveBatteryHealthDetails,classifyBattery,batteryHealthCsv} from "../data/batteryHealth.js";
import {batteryTrendChart,matchVoltageChart} from "./batteryTrendChart.js";
import {HEALTH_LABELS} from "../data/batteryHealthRecords.js";
import {BATTERY_MATCH_EVENT} from "../data/batteryWorkflow.js";
import {NOTES_EVENT} from "../data/pitNotes.js";
import {ROLE_EVENT} from "../core/pitRoles.js";
import {JUNCTION_ROLE_EVENT} from "../core/junctionTime.js";
import {registerPitRefresh} from "../core/pitRefresh.js";
import {nativeSettingsAvailable,requestNativeSettings} from "../app/touchSize.js";
const h=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
function button(label,fn,cls="desk-button"){const b=h("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
function field(label,value="",type="text",mode=""){
 const wrap=h("label","desk-field"),input=h("input");input.type=type;input.value=String(value??"");input.setAttribute("aria-label",label);if(mode)input.inputMode=mode;
 wrap.append(h("span","",label),input);return [wrap,input];
}
function selectField(label,options,value=""){
 const wrap=h("label","desk-field"),select=h("select");select.setAttribute("aria-label",label);select.append(...options.map(([v,t])=>new Option(t,v)));select.value=value;wrap.append(h("span","",label),select);return [wrap,select];
}
function fmt(v,suffix=""){return v===null||v===undefined?"—":String(v)+suffix;}
export function mountBatteryHealth(panel){
 let alive=true,dialog=null,statusText="",statusError=false,filterValue="active";const expanded=new Set();
 const current=()=>alive&&panel.isConnected&&canViewBatteryHealth();
 const body=h("div","health-body"),toolbar=h("div","health-toolbar"),search=h("input","health-search"),filter=h("select","health-filter");
 search.type="search";search.placeholder="Find battery";search.setAttribute("aria-label","Search batteries");filter.setAttribute("aria-label","Health designation filter");
 filter.append(new Option("Active batteries","active"),new Option("All batteries","all"),...Object.entries(HEALTH_LABELS).map(([v,t])=>new Option(t,v)));filter.value=filterValue;
 const status=h("p","desk-message health-status"),summary=h("div","health-summary"),list=h("div","health-list");
 status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 function exportCsv(){if(!current()||!canManageBatteryHealth())return;
  if(nativeSettingsAvailable()){requestNativeSettings("battery-health-export");return;}
  try{const url=URL.createObjectURL(new Blob([batteryHealthCsv()],{type:"text/csv;charset=utf-8"})),a=h("a");a.href=url;a.download="jiggagrid-battery-health.csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setStatus(e.message,true);}
 }
 const exportButton=button("Export health CSV",exportCsv);
 toolbar.append(search,filter,exportButton);
 const guidance=h("details","health-guidance");guidance.append(h("summary","","How to test a battery"),h("p","desk-message","Use the CTR Electronics Battery Beak. Fully charge the pack, disconnect it from the charger and let it rest before testing. Keep chemistry, capacity setting, rest interval and temperature as consistent as possible. Never test a visibly damaged pack; ask a mentor. Record every value exactly as the tester displays it. A Beak reading is not a direct measure of remaining amp-hours."),h("p","desk-message","Watch resistance rise and loaded voltage fall over time. A single reading is not a diagnosis; verify a concerning result with a rested retest and mentor review."));
 body.append(toolbar,guidance,summary,status,list);panel.append(body);
 function setStatus(text,error=false){statusText=text;statusError=error;status.textContent=text;status.classList.toggle("health-error",error);}
 function closeDialog(){if(!dialog)return;const d=dialog;dialog=null;if(d.open&&typeof d.close==="function")d.close();d.remove();}
 function openDialog(title){
  if(!current()||dialog)return null;
  const d=h("dialog","desk-end-dialog health-dialog");d.setAttribute("aria-label",title);d.append(h("h3","",title));panel.append(d);dialog=d;
  d.addEventListener("cancel",e=>{e.preventDefault();closeDialog();});if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");
  return d;
 }
 function actions(d,label,submit,destructive=false){
  const feedback=h("p","desk-message health-error");feedback.setAttribute("role","status");const row=h("div","desk-actions");
  const ok=button(label,()=>{if(!current())return;try{const m=submit();closeDialog();setStatus(m||"Saved.");draw();}catch(e){feedback.textContent=e.message||"Could not save.";}},destructive?"desk-button danger":"desk-button primary");
  row.append(ok,button("Cancel",closeDialog));d.append(feedback,row);
 }
 function testDialog(x){
  const b=x.battery,d=openDialog("Record Beak test · "+b.label);if(!d)return;d.classList.add("health-test-dialog");
  d.append(h("p","desk-message","Use the CTR Electronics Battery Beak. Test only after the battery has been fully charged and rested off the charger. Use the same battery chemistry, capacity setting and test conditions each time. Copy the actual readings; do not estimate. Resistance and Beak result are required. Leave unavailable readings blank."));
  const [resWrap,res]=field("Internal resistance","","text","decimal"),[unitWrap,unit]=selectField("Resistance unit",[["mΩ","mΩ (milliohms)"],["Ω","Ω (ohms)"]],"mΩ");
  const resistanceRow=h("div","health-test-pair");resistanceRow.append(resWrap,unitWrap);d.append(resistanceRow,h("p","health-help","Internal resistance: lower is better. WPILib guidance for FRC packs is to aim below 15 mΩ and review competition use above 20 mΩ. Rising resistance can indicate decline. Check the unit on the tester."));
  const fields=[["State of charge (%)","soc","numeric","Beak estimate of charge, not battery health or capacity. Enter the displayed value even above 100%."],["Unloaded voltage (V)","openVoltage","decimal","Voltage with no load. Useful for charge, but does not prove the battery is healthy."],["Load voltage at 1 A (V)","load1Voltage","decimal","Voltage under a light load."],["Load voltage at 18 A (V)","load18Voltage","decimal","Voltage under a heavier load. A falling result over comparable tests may indicate declining performance."]];
  const measurementGrid=h("div","health-test-grid"),inputs={};
  for(const [label,key,mode,help] of fields){const [w,i]=field(label,"","text",mode);const hint=h("span","health-help",help);hint.id="beak-help-"+key;i.setAttribute("aria-describedby",hint.id);w.append(hint);inputs[key]=i;measurementGrid.append(w);}d.append(measurementGrid);
  const [resultWrap,result]=selectField("Beak result",[["","Choose result"],["Good","Good"],["Fair","Fair"],["Bad","Bad"]],"");d.append(resultWrap,h("p","health-help","Good/Fair/Bad is the Beak’s assessment. A Bad result holds the pack for a physical retest and mentor review; Fair merits review."));
  const [noteWrap,note]=field("Notes (optional)");note.maxLength=120;d.append(noteWrap);
  actions(d,"Save Beak test",()=>{
    if(!canViewBatteryHealth())throw Error("Role changed");
    const t=recordBeakTest(b.id,{resistance:res.value,resistanceUnit:unit.value,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),result:result.value,note:note.value});
    expanded.add(b.id);
    return t.result==="Bad"?"Bad test saved. Battery held for retest and mentor review.":"Beak test saved.";
  });
  res.focus();
 }
 function detailDialog(x){
  if(!canManageBatteryHealth())return;const d=openDialog("Battery details · "+x.battery.label);if(!d)return;
  const [dw,year]=field("First-use year",x.profile.firstUseYear??"","text","numeric"),[rw,rated]=field("Rated capacity (Ah, optional)",x.profile.ratedAh??"","text","decimal");
  year.maxLength=4;year.placeholder="e.g. 2026";d.append(dw,rw,h("p","desk-message","Enter the year marked on the battery. Rated capacity is the manufacturer's label, not measured remaining capacity."));
  actions(d,"Save details",()=>{saveBatteryHealthDetails(x.battery.id,{firstUseYear:year.value,ratedAh:rated.value});return "Battery details saved.";});
 }
 function classDialog(x){
  if(!canManageBatteryHealth())return;const d=openDialog("Classify battery · "+x.battery.label);if(!d)return;
  d.append(h("p","desk-message","Competition is a mentor decision. Practice only, Needs testing and Retired are excluded from competition selection."));
  const [wrap,choose]=selectField("Designation",[["","Choose designation"],["competition","Competition"],["practice","Practice only"],["testing","Needs testing"]],x.profile.designation==="unrated"?"":x.profile.designation);d.append(wrap);
  let check=null;
  if(x.unreviewedBad){
   const label=h("label","health-reference");check=h("input");check.type="checkbox";check.setAttribute("aria-label","Reviewed earlier Bad results and new retest");
   label.append(check,h("span","","I reviewed the earlier Bad result(s) and the new physical retest."));d.append(label);
  }
  actions(d,"Save designation",()=>{classifyBattery(x.battery.id,choose.value,{confirmation:check?.checked?"REVIEW":"",expectedTests:x.tests.map(t=>t.id)});return "Battery designation saved.";});
 }
 function retireDialog(x){
  if(!canManageBatteryHealth())return;const d=openDialog("Permanently retire · "+x.battery.label);if(!d)return;
  d.append(h("p","health-error","Retirement is permanent. The pack will be excluded from competition and charged-ready rotation. All measurements and match history are kept."));
  const [rw,reason]=field("Retirement reason"),[cw,confirm]=field("Type RETIRE to confirm");reason.maxLength=120;d.append(rw,cw);
  actions(d,"Retire battery",()=>{classifyBattery(x.battery.id,"retired",{reason:reason.value,confirmation:confirm.value,expectedTests:x.tests.map(t=>t.id)});return "Battery permanently retired.";},true);
 }
 function history(x){
  const d=h("details","health-history");d.open=expanded.has(x.battery.id);d.addEventListener("toggle",()=>{if(d.open)expanded.add(x.battery.id);else expanded.delete(x.battery.id);});
  d.append(h("summary","health-graphs-link", "View graphs & test history · "+x.tests.length+" Beak / "+x.matchReadings.length+(x.matchReadings.length===1?" match":" matches")));
  const graphs=h("div","health-graphs");
  let rendered=false;
  const drawGraphs=()=>{if(!d.open||rendered)return;rendered=true;
   const tests=x.tests.filter(t=>t.reference);
   
   graphs.append(batteryTrendChart(tests,"resistanceMohm","Beak: internal resistance (mΩ)","Rising resistance may indicate battery decline.","#ffbb75"),
    batteryTrendChart(tests,"load18Voltage","Beak: 18 A loaded voltage (V)","Falling loaded voltage may indicate battery decline.","#89d6ff"));
   graphs.append(matchVoltageChart(x.matchReadings));
   if(x.tests.some(t=>!t.reference))graphs.append(h("p","health-help health-chart-group","Older tests without confirmed conditions remain in history but are excluded from trends."));
  };d.append(graphs);d.addEventListener("toggle",drawGraphs);drawGraphs();
  d.append(h("h4","health-chart-group","Battery Beak test history"));
  if(!x.tests.length)d.append(h("p","desk-message","No Battery Beak tests recorded."));
  for(const t of x.tests.slice(-30).reverse()){
   const row=h("div","health-history-row");
   row.append(h("strong","",new Date(t.at).toLocaleString()+" · "+t.result+" · "+fmt(t.resistanceMohm," mΩ")),
     h("span","", "SOC "+fmt(t.soc,"%")+" · Unloaded "+fmt(t.openVoltage," V")+" · 1 A "+fmt(t.load1Voltage," V")+" · 18 A "+fmt(t.load18Voltage," V")+(t.reference?"":" · Earlier test: conditions not confirmed")+(t.note?" · "+t.note:"")));
   d.append(row);
  }
  if(x.tests.length>30)d.append(h("p","desk-message","Showing the latest 30 tests. Export health CSV for all records."));
  d.append(h("h4","health-chart-group","Match voltage history"));
  if(!x.matchReadings.length)d.append(h("p","desk-message","No match voltages recorded for this battery."));
  for(const m of x.matchReadings.slice(-30).reverse()){
   const row=h("div","health-history-row");
   row.append(h("strong","",m.matchLabel+(m.assignedAt&&Number.isFinite(Date.parse(m.assignedAt))?" · "+new Date(m.assignedAt).toLocaleString():"")),
     h("span","", "Starting "+fmt(m.start," V")+" · Ending "+(m.end===null?"Pending":fmt(m.end," V"))+(m.end===null?"":" · Drop "+fmt(Math.round((m.start-m.end)*1000)/1000," V"))));
   d.append(row);
  }
  if(x.matchReadings.length>30)d.append(h("p","desk-message","Showing the latest 30 match readings; the graph contains all retained matches."));
  return d;
 }
 function draw(){
  if(!current())return;
  const all=batteryHealthView(),term=search.value.trim().toLocaleLowerCase();
  const counts=Object.keys(HEALTH_LABELS).map(k=>[k,all.filter(x=>x.effective===k).length]);
  summary.textContent=all.length+" batteries · "+counts.filter(([,n])=>n).map(([k,n])=>n+" "+HEALTH_LABELS[k].toLowerCase()).join(" · ");
  exportButton.hidden=!canManageBatteryHealth();setStatus(statusText,statusError);
  const shown=all.filter(x=>(filterValue==="all"||filterValue==="active"&&x.effective!=="retired"||filterValue===x.effective)&&(!term||x.battery.label.toLocaleLowerCase().includes(term)));
  list.replaceChildren();
  if(!shown.length){list.append(h("p","desk-message",all.length?"No batteries match this filter.":"Register battery names in the Electrical roster first."));return;}
  for(const x of shown){
   const b=x.battery,retired=x.effective==="retired",card=h("article","health-card health-"+x.effective);card.dataset.batteryId=b.id;
   const header=h("div","health-card-head"),title=h("div","health-card-name");title.append(h("h3","",b.label),h("p","desk-message",x.profile.firstUseYear?"First used "+x.profile.firstUseYear:"First-use year not recorded"));
   header.append(title,h("span","health-designation",HEALTH_LABELS[x.effective]));card.append(header);
   const info=h("p","desk-message",x.uses+" recorded match uses · Avg drop "+fmt(x.avgDrop," V")+(x.profile.ratedAh===null?"":" · Rated "+x.profile.ratedAh+" Ah"));card.append(info);
   if(x.last){
    const metrics=h("div","health-metrics"),res=h("div","health-metric"),rating=h("div","health-metric");
    res.append(h("span","","Internal resistance"),h("strong","",fmt(x.last.resistanceMohm," mΩ")));
    rating.append(h("span","","Latest Beak result"),h("strong","health-result-"+x.last.result.toLowerCase(),x.last.result));metrics.append(res,rating);card.append(metrics);
    card.append(h("p","desk-message","SOC "+fmt(x.last.soc,"%")+" · Unloaded "+fmt(x.last.openVoltage," V")+" · 1 A "+fmt(x.last.load1Voltage," V")+" · 18 A "+fmt(x.last.load18Voltage," V")));
    const trend=x.trend!==null?"Resistance trend: "+x.baseline.resistanceMohm+" → "+x.lastReference.resistanceMohm+" mΩ ("+(x.trend>0?"+":"")+x.trend+" mΩ)":"Record at least two charged and rested tests for a trend.";
    card.append(h("p","desk-message",trend));
    if(x.unreviewedBad&&!retired)card.append(h("p","health-error","Bad result not yet reviewed. Held from competition until a new retest and mentor review."));
    else if(x.last.result==="Fair"||x.last.resistanceMohm>=20)card.append(h("p","health-warn","Review this result with a mentor; repeat the Beak test after charging and resting."));
   }else card.append(h("p","desk-message","No Battery Beak test recorded."+(x.effective==="unrated"?" Existing charged/ready rules apply until classified.":"")));
   if(retired)card.append(h("p","health-error","Retired "+new Date(x.profile.retiredAt).toLocaleDateString()+" · "+x.profile.retirementReason));
   else if(x.assigned)card.append(h("p","health-warn","In use: return or release before testing/classifying."));
   const controls=h("div","health-actions");
   if(!retired){const test=button("Record Beak test",()=>testDialog(x),"desk-button primary");test.disabled=x.assigned;controls.append(test);}
   if(canManageBatteryHealth()){
    controls.append(button("Details",()=>detailDialog(x)));
    if(!retired){const classBtn=button("Classify",()=>classDialog(x)),ret=button("Retire",()=>retireDialog(x),"desk-button danger");classBtn.disabled=ret.disabled=x.assigned;controls.append(classBtn,ret);}
   }
   card.append(controls,history(x));list.append(card);
  }
 }
 search.addEventListener("input",draw);filter.addEventListener("change",()=>{filterValue=filter.value;draw();});
 window.PitCommandBatteryHealthCsv=()=>current()&&canManageBatteryHealth()?batteryHealthCsv():null;
 const refresh=()=>{if(current()&&!dialog)draw();};
 const unregister=registerPitRefresh(panel,changes=>{if(changes.event||changes.sections.some(k=>["batteries","batteryHealth","batteryTests"].includes(k)))refresh();});
 for(const event of [NOTES_EVENT,BATTERY_MATCH_EVENT,ROLE_EVENT,JUNCTION_ROLE_EVENT])window.addEventListener(event,refresh);
 draw();
 return ()=>{alive=false;unregister();closeDialog();delete window.PitCommandBatteryHealthCsv;for(const event of [NOTES_EVENT,BATTERY_MATCH_EVENT,ROLE_EVENT,JUNCTION_ROLE_EVENT])window.removeEventListener(event,refresh);};
}
