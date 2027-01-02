// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
// Health disposition is separate from physical charging/use status.
// Test readings are individual immutable records, not a guessed capacity score.
export const BATTERY_HEALTH_SECTIONS=["batteryHealth","batteryTests"];
export const HEALTH_LIMITS={batteryHealth:500,batteryTests:800};
export const HEALTH_MAX_CHARS=220000;
export const HEALTH_LABELS={unrated:"Not classified",competition:"Competition",practice:"Practice only",testing:"Needs testing",retired:"Retired"};
const VALID=new Set(Object.keys(HEALTH_LABELS)),RESULTS=new Set(["Good","Fair","Bad"]);
const text=(x,max,required=false)=>{
 if(typeof x!=="string")throw Error("Invalid battery health text");
 // eslint-disable-next-line no-control-regex -- deliberately reject control characters in user input.
 const s=x.trim();if(s.length>max||(required&&!s)||/[\u0000-\u001f\u007f]/.test(s))throw Error("Invalid battery health text");return s;
};
const id=x=>text(x,120,true);
function number(x,max,optional=false){if(optional&&x===null)return null;if(typeof x!=="number"||!Number.isFinite(x)||x<0||x>max||Math.abs(x*1000-Math.round(x*1000))>1e-6)throw Error("Invalid battery measurement");return x;}
function date(x,optional=false){
 if(optional&&x==="")return "";const s=text(x,10,true);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s+"T00:00:00Z"))||new Date(s+"T00:00:00Z").toISOString().slice(0,10)!==s)throw Error("Invalid date");return s;
}
function time(x,optional=false){if(optional&&x==="")return "";const s=text(x,40,true);if(!Number.isFinite(Date.parse(s)))throw Error("Invalid test timestamp");return s;}
export function normalizeHealthProfile(raw){
 const designation=raw.designation;
 if(!VALID.has(designation))throw Error("Invalid battery designation");
 if(!Array.isArray(raw.reviewedBadIds)||raw.reviewedBadIds.length>HEALTH_LIMITS.batteryTests)throw Error("Invalid reviewed test IDs");
 const reviewedBadIds=[...new Set(raw.reviewedBadIds.map(id))].sort();
 const retired=designation==="retired";
 const firstUseYear=raw.firstUseYear??null;
 if(firstUseYear!==null&&(!Number.isInteger(firstUseYear)||firstUseYear<1900||firstUseYear>9999))throw Error("Invalid first-use year");
 return {id:id(raw.id),designation,firstUseYear,purchaseDate:date(raw.purchaseDate??"",true),ratedAh:number(raw.ratedAh??null,100,true),
  reviewedBadIds,decisionAt:time(raw.decisionAt??"",true),retiredAt:retired?time(raw.retiredAt):"",retirementReason:retired?text(raw.retirementReason,120,true):""};
}
export function normalizeBeakTest(raw){
 if(!RESULTS.has(raw.result)||!["all","electrical"].includes(raw.role)||typeof raw.reference!=="boolean")throw Error("Invalid Battery Beak result");
 const soc=number(raw.soc??null,999,true);if(soc!==null&&!Number.isInteger(soc))throw Error("State of charge must be a whole percentage");
 return {id:id(raw.id),batteryId:id(raw.batteryId),label:text(raw.label,80,true),at:time(raw.at),role:raw.role,
  resistanceMohm:number(raw.resistanceMohm,1000),soc,openVoltage:number(raw.openVoltage??null,20,true),
  load1Voltage:number(raw.load1Voltage??null,20,true),load18Voltage:number(raw.load18Voltage??null,20,true),
  result:raw.result,reference:raw.reference,note:text(raw.note??"",120)};
}
export function defaultHealthProfile(batteryId){
 return normalizeHealthProfile({id:batteryId,designation:"unrated",purchaseDate:"",ratedAh:null,reviewedBadIds:[],decisionAt:"",retiredAt:"",retirementReason:""});
}
export const healthSectionLimit=(section)=>HEALTH_LIMITS[section]??1000;
export function healthProfile(notes,id){return (notes.batteryHealth??[]).find(p=>p.id===id)??defaultHealthProfile(id);}
export function testsForBattery(notes,id){return (notes.batteryTests??[]).filter(t=>t.batteryId===id).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)||a.id.localeCompare(b.id));}
export function pendingBadTests(notes,id){
 const p=healthProfile(notes,id),reviewed=new Set(p.reviewedBadIds);
 return testsForBattery(notes,id).filter(t=>t.result==="Bad"&&!reviewed.has(t.id));
}
export function effectiveHealth(notes,id){
 const p=healthProfile(notes,id);
 if(p.designation==="retired")return "retired";
 return pendingBadTests(notes,id).length?"testing":p.designation;
}
export const healthAllowsCompetition=(notes,id)=>["unrated","competition"].includes(effectiveHealth(notes,id));
export const healthAllowsCharged=(notes,id)=>!["testing","retired"].includes(effectiveHealth(notes,id));
export function validateBatteryHealth(notes){
 const profiles=notes.batteryHealth??[],tests=notes.batteryTests??[];
 if(!Array.isArray(profiles)||!Array.isArray(tests)||profiles.length>HEALTH_LIMITS.batteryHealth||tests.length>HEALTH_LIMITS.batteryTests||JSON.stringify([profiles,tests]).length>HEALTH_MAX_CHARS)throw Error("Battery health history limit reached. Export records and review with a mentor.");
 const batteries=new Set((notes.batteries??[]).map(b=>b.id)),byTest=new Map(),seen=new Set();
 for(const raw of tests){const t=normalizeBeakTest(raw);if(byTest.has(t.id)||!batteries.has(t.batteryId))throw Error("Battery test has a duplicate ID or unknown battery.");byTest.set(t.id,t);}
 for(const raw of profiles){
  const p=normalizeHealthProfile(raw);
  if(seen.has(p.id)||!batteries.has(p.id))throw Error("Battery health profile has a duplicate ID or unknown battery.");
  if(p.reviewedBadIds.some(id=>byTest.get(id)?.batteryId!==p.id||byTest.get(id)?.result!=="Bad"))throw Error("Battery review refers to an unknown test.");
  seen.add(p.id);
 }
 return true;
}
// No silent downgrade of a retired pack, even through an old backup.
export function assertRetiredPreserved(prior,next){
 for(const old of prior.batteryHealth??[])if(old.designation==="retired"){
  const p=(next.batteryHealth??[]).find(x=>x.id===old.id);
  if(!p||p.designation!=="retired")throw Error("Cannot restore over a retired battery. Retain its retirement record.");
 }
}
