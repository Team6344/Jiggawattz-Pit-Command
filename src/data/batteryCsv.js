import { appNow } from "../core/junctionTime.js";
// SPDX-License-Identifier: GPL-3.0-only
// Analysis-only export of the existing roster and actual match measurements.
// No estimates, thresholds, or changes to the stored records.
import { readJson } from "../core/storage.js";
import { EVENT_DESK_KEY, normalizeBatteryLog, measuredVoltage } from "./batteryWorkflow.js";
import { loadNotes } from "./pitNotes.js";

const COLUMNS = [
  "schema_version", "exported_at_utc", "event_name_at_export", "record_type",
  "battery_id", "battery_name_at_match", "current_battery_name",
  "match_id", "match_label", "scheduled_time", "alliance", "match_complete",
  "assigned_at_utc", "returned_at_utc", "starting_voltage_v", "ending_voltage_v",
  "voltage_drop_v", "recorded_uses_through_row", "recorded_uses_in_export",
  "current_status", "currently_flagged", "last_measured_voltage_v", "legacy_charge_cycles",
];

// Quoting handles commas, quotes and newlines. Neutralize formula-like user
// text when the CSV is opened in a spreadsheet; numeric measurements remain
// numeric, including a genuinely negative calculated voltage drop.
function csvCell(value) {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  let text=String(value);
  if (/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
const numberOrBlank = value => {
  const n=measuredVoltage(value);
  return n===null?null:Number(n);
};
export function buildBatteryCsv(event, notes, exportedAt = appNow().toISOString()) {
  const matches=Array.isArray(event?.matches)?event.matches:[];
  const roster=Array.isArray(notes?.batteries)?notes.batteries:[];
  const byId=new Map(roster.map(b=>[b.id,b]));
  const entries=matches.map((match,index)=>({match,log:normalizeBatteryLog(match.battery),index})).filter(e=>e.log);
  // Chronological measured use when timestamps exist; fall back to queue order.
  entries.sort((a,b)=>{
    const ta=Date.parse(a.log.assignedAt),tb=Date.parse(b.log.assignedAt);
    if(Number.isFinite(ta)&&Number.isFinite(tb))return ta-tb||a.index-b.index;
    if(Number.isFinite(ta)!==Number.isFinite(tb))return Number.isFinite(ta)?-1:1;
    return a.index-b.index;
  });
  const totals=new Map(),through=new Map(),seen=new Set();
  for(const {log} of entries)if(log.endVoltage!=="")totals.set(log.id,(totals.get(log.id)||0)+1);
  const rows=[COLUMNS];
  const row=(recordType,id,match,log,item)=>{
    const a=log?numberOrBlank(log.startVoltage):null,b=log?numberOrBlank(log.endVoltage):null;
    if(b!==null)through.set(id,(through.get(id)||0)+1);
    return [
      1,exportedAt,event?.name||"",recordType,id,log?.label||"",item?.label||"",
      match?.id||"",match?.label||"",match?.time||"",match?.alliance||"",match?Boolean(match.finished):null,
      log?.assignedAt||"",log?.returnedAt||"",a,b,a!==null&&b!==null?Math.round((a-b)*1000)/1000:null,
      through.get(id)||0,totals.get(id)||0,item?.status||"not_in_roster",item?Boolean(item.flagged):null,
      item?numberOrBlank(item.voltage):null,item?.cycles||"",
    ];
  };
  for(const {match,log} of entries){
    seen.add(log.id);
    rows.push(row("match",log.id,match,log,byId.get(log.id)));
  }
  // Include registered batteries with no recorded match without inventing
  // a reading. The record_type column identifies these snapshot rows.
  for(const item of roster)if(!seen.has(item.id))rows.push(row("roster_only",item.id,null,null,item));
  return "\ufeff"+rows.map(fields=>fields.map(csvCell).join(",")).join("\r\n")+"\r\n";
}
export function currentBatteryCsv() {
  return buildBatteryCsv(readJson(EVENT_DESK_KEY,{}),loadNotes());
}
export function downloadBatteryCsv() {
  const url=URL.createObjectURL(new Blob([currentBatteryCsv()],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;
  link.download="jiggagrid-battery-history-"+appNow().toISOString().replace(/[:.]/g,"-")+".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
