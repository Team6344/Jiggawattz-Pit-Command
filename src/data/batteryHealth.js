// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import {loadNotes,saveNotes,newId} from "./pitNotes.js";
import {loadRole,canManageMatch,ROLES} from "../core/pitRoles.js";
import {appNow,isJunctionTablet} from "../core/junctionTime.js";
import {matchBatteryLogs,outstandingBatteryAssignments,normalizeBatteryLog} from "./batteryWorkflow.js";
import {HEALTH_LABELS,normalizeHealthProfile,normalizeBeakTest,validateBatteryHealth,healthProfile,testsForBattery,effectiveHealth,pendingBadTests} from "./batteryHealthRecords.js";
export const canViewBatteryHealth=(role=loadRole())=>role==="all"||role==="electrical";
export const canManageBatteryHealth=()=>loadRole()==="all"&&canManageMatch(loadRole())&&isJunctionTablet();
function requireRole(admin=false){if(!(admin?canManageBatteryHealth():canViewBatteryHealth()))throw Error(admin?"Only Admin at the Junction can classify or retire batteries.":"Only Electrical or Admin can record Battery Beak tests.");}
function battery(notes,id){const b=notes.batteries.find(b=>b.id===id);if(!b)throw Error("Battery no longer exists.");return b;}
function persist(notes){validateBatteryHealth(notes);if(!saveNotes(notes))throw Error("Could not save battery health record.");}
function decimal(raw,max,label,{optional=false,places=3}={}){
 const s=String(raw??"").trim();if(optional&&!s)return null;
 const expr=new RegExp("^\\d{1,4}"+(places?"(?:\\.\\d{1,"+places+"})?":"")+"$");
 if(!expr.test(s)||Number(s)>max)throw Error(label+" must be a number from 0 to "+max+".");
 return Number(s);
}
function updateProfile(notes,p){const i=notes.batteryHealth.findIndex(x=>x.id===p.id);if(i<0)notes.batteryHealth.push(p);else notes.batteryHealth[i]=p;}
function noAssignment(id){if(outstandingBatteryAssignments().has(id))throw Error("Return or release this battery before testing or changing its designation.");}
export function recordBeakTest(id,fields){
 requireRole();const notes=loadNotes(),b=battery(notes,id);noAssignment(id);
 if(effectiveHealth(notes,id)==="retired")throw Error("Retired batteries cannot be tested or returned to service.");
 const unit=fields.resistanceUnit??"mΩ";
 if(!["mΩ","Ω"].includes(unit))throw Error("Choose the resistance unit shown on the Beak.");
 const resistanceMohm=unit==="Ω"?Math.round(decimal(fields.resistance,1,"Internal resistance (Ω)",{places:6})*1e6)/1000:decimal(fields.resistance,1000,"Internal resistance (mΩ)");
 const test=normalizeBeakTest({id:newId(),batteryId:id,label:b.label,at:appNow().toISOString(),role:loadRole(),resistanceMohm,
  soc:decimal(fields.soc,999,"Reported state of charge (%)",{optional:true,places:0}),
  openVoltage:decimal(fields.openVoltage,20,"Unloaded voltage",{optional:true}),
  load1Voltage:decimal(fields.load1Voltage,20,"Voltage at 1 A",{optional:true}),
  load18Voltage:decimal(fields.load18Voltage,20,"Voltage at 18 A",{optional:true}),
  result:fields.result,reference:true,note:String(fields.note??"")});
 notes.batteryTests.push(test);persist(notes);return test;
}
export function saveBatteryHealthDetails(id,fields){
 requireRole(true);const notes=loadNotes();battery(notes,id);const p=healthProfile(notes,id);
 const ratedAh=decimal(fields.ratedAh,100,"Rated capacity (Ah)",{optional:true});
 if(ratedAh===0)throw Error("Rated capacity must be positive or left blank.");
 const rawYear=String(fields.firstUseYear??"").trim();
 if(rawYear&&!/^\d{4}$/.test(rawYear))throw Error("Enter the four-digit first-use year marked on the battery.");
 const firstUseYear=rawYear?Number(rawYear):null;
 if(firstUseYear!==null&&(firstUseYear<1900||firstUseYear>appNow().getFullYear()))throw Error("First-use year must be between 1900 and "+appNow().getFullYear()+".");
 const next=normalizeHealthProfile({...p,firstUseYear,ratedAh});
 updateProfile(notes,next);persist(notes);return next;
}
export function classifyBattery(id,designation,{confirmation="",reason="",expectedTests=null}={}){
 requireRole(true);const notes=loadNotes();battery(notes,id);noAssignment(id);
 const p=healthProfile(notes,id);
 if(p.designation==="retired")throw Error("This battery is permanently retired.");
 if(!["competition","practice","testing","retired"].includes(designation))throw Error("Choose a valid battery designation.");
 const allTests=testsForBattery(notes,id);
 // An arriving test changes the coach's evidence; never review unseen tests.
 if(expectedTests!==null&&JSON.stringify(allTests.map(t=>t.id))!==JSON.stringify(expectedTests))throw Error("New tests arrived. Review the latest history before classifying.");
 const bad=pendingBadTests(notes,id);
 if((designation==="competition"||designation==="practice")&&bad.length){
  if(allTests.at(-1)?.result==="Bad"||Date.parse(allTests.at(-1)?.at??"")<=Math.max(...bad.map(t=>Date.parse(t.at))))throw Error("A Bad Beak test is still unresolved. Retest and obtain a non-Bad result before a mentor can classify this pack for use.");
  if(confirmation!=="REVIEW")throw Error("Confirm that the new test and earlier Bad results were reviewed.");
 }
 if(designation==="retired"&&(confirmation!=="RETIRE"||!String(reason).trim()))throw Error("Type RETIRE and enter a reason to permanently retire the battery.");
 const at=appNow().toISOString();
 const reviewedBadIds=(designation==="competition"||designation==="practice")
    ?allTests.filter(t=>t.result==="Bad").map(t=>t.id):p.reviewedBadIds;
 const next=normalizeHealthProfile({...p,designation,reviewedBadIds,decisionAt:at,retiredAt:designation==="retired"?at:"",retirementReason:designation==="retired"?String(reason):""});
 updateProfile(notes,next);persist(notes);return next;
}
export function batteryHealthView(notes=loadNotes(),matches=matchBatteryLogs()){
 const outstanding=outstandingBatteryAssignments(matches);
 return notes.batteries.map(b=>{
  const profile=healthProfile(notes,b.id),tests=testsForBattery(notes,b.id),last=tests.at(-1)||null,reference=tests.filter(t=>t.reference),baseline=reference[0]||null,lastReference=reference.at(-1)||null;
  const matchReadings=matches.filter(m=>m.battery?.id===b.id).flatMap(m=>{
   const log=normalizeBatteryLog(m.battery);return log?[{matchId:String(m.id??""),matchLabel:String(m.label??m.id??"Match"),start:Number(log.startVoltage),end:log.endVoltage===""?null:Number(log.endVoltage),assignedAt:log.assignedAt,returnedAt:log.returnedAt}]:[];
  });
  // The schedule order is the fallback for old match records without timestamps.
  if(matchReadings.every(r=>Number.isFinite(Date.parse(r.assignedAt))))matchReadings.sort((a,b)=>Date.parse(a.assignedAt)-Date.parse(b.assignedAt));
  const logs=matchReadings.filter(r=>r.end!==null);
  const avgDrop=logs.length?Math.round(1000*(logs.reduce((n,l)=>n+l.start-l.end,0)/logs.length))/1000:null;
  const trend=reference.length>=2?Math.round((lastReference.resistanceMohm-baseline.resistanceMohm)*1000)/1000:null;
  const effective=effectiveHealth(notes,b.id);
  return {battery:b,profile,tests,last,baseline,lastReference,trend,matchReadings,uses:logs.length,avgDrop,effective,unreviewedBad:pendingBadTests(notes,b.id).length,assigned:outstanding.has(b.id)};
 }).sort((a,b)=>a.battery.label.localeCompare(b.battery.label));
}
function csvCell(value){
 if(value===null||value===undefined)return '""';if(typeof value==="number")return String(value);
 let s=String(value);if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';
}
export function batteryHealthCsv(){
 requireRole();const rows=[["Battery ID","Battery name","Designation","Effective designation","First-use year","Legacy purchase date","Rated capacity Ah","Match uses","Average match voltage drop V","Test ID","Test date","Role","Comparable charged/rested","Internal resistance mOhm","Beak reported state of charge percent","Unloaded V","Load 1 A V","Load 18 A V","Beak result","Test note","Retired date","Retirement reason"]];
 for(const x of batteryHealthView()){
  const p=x.profile,b=x.battery;
  const common=[b.id,b.label,HEALTH_LABELS[p.designation],HEALTH_LABELS[x.effective],p.firstUseYear,p.purchaseDate,p.ratedAh,x.uses,x.avgDrop];
  for(const t of x.tests.length?x.tests:[null])rows.push([...common,t?.id,t?.at,t?ROLES[t.role].label:"",t?t.reference?"Yes":"No":"",t?.resistanceMohm,t?.soc,t?.openVoltage,t?.load1Voltage,t?.load18Voltage,t?.result,t?.note,p.retiredAt,p.retirementReason]);
 }
 return "\ufeff"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n")+"\r\n";
}
