import { expect, it } from "vitest";
import { buildBatteryCsv } from "../src/data/batteryCsv.js";
import { installBackupApi } from "../src/cards/builtin/eventDeskCard.js";

function parse(csv) {
  // RFC-style parser for quoted cells (including embedded newlines).
  const rows=[];let row=[],cell="",quoted=false;
  const text=csv.replace(/^\ufeff/,"");
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){cell+='"';i++;}
      else quoted=!quoted;
    }else if(c===","&&!quoted){row.push(cell);cell="";}
    else if(c==="\r"&&text[i+1]==="\n"&&!quoted){row.push(cell);rows.push(row);row=[];cell="";i++;}
    else cell+=c;
  }
  const header=rows.shift();
  expect(rows.every(r=>r.length===header.length)).toBe(true);
  return rows.map(r=>Object.fromEntries(header.map((c,i)=>[c,r[i]])));
}
const mk=(id,label,start,end,assigned,returned="")=>({id,label,startVoltage:start,endVoltage:end,assignedAt:assigned,returnedAt:returned});
it("exports chronological actual measurements, blanks for pending readings, and unused/removed batteries",()=>{
  const event={name:'Yale, "Demo"',matches:[
    {id:"q2",label:"Q2",finished:true,time:"10:30 AM",alliance:"red",battery:mk("doc","Doc","12.75","12.125","2026-12-27T15:00:00Z","2026-12-27T15:15:00Z")},
    {id:"q1",label:"Q1",finished:true,battery:mk("doc","Doc","12.8","12.9","2026-12-27T14:00:00Z","2026-12-27T14:15:00Z")},
    {id:"q3",label:"Q3",battery:mk("doc","Doc renamed","12.4","","2026-12-27T16:00:00Z")},
    {id:"q4",label:"Q4",battery:mk("retired","Retired","12.6","0","2026-12-27T17:00:00Z","2026-12-27T17:15:00Z")},
    {id:"none",label:"Q5"}
  ]};
  const notes={batteries:[{id:"doc",label:"Doc renamed",voltage:"12.4",status:"ready",flagged:true,cycles:"12"},{id:"unused",label:"Marty",voltage:"12.7",status:"ready",cycles:"0"}]};
  const snapshot=JSON.stringify({event,notes});
  const csv=buildBatteryCsv(event,notes,"2026-12-27T19:00:00Z");
  const rows=parse(csv);
  expect(rows.map(r=>r.match_id)).toEqual(["q1","q2","q3","q4",""]);
  expect(rows[0]).toMatchObject({event_name_at_export:'Yale, "Demo"',starting_voltage_v:"12.8",ending_voltage_v:"12.9",voltage_drop_v:"-0.1",recorded_uses_through_row:"1",recorded_uses_in_export:"2",battery_name_at_match:"Doc",current_battery_name:"Doc renamed",currently_flagged:"true"});
  expect(rows[1]).toMatchObject({voltage_drop_v:"0.625",recorded_uses_through_row:"2",assigned_at_utc:"2026-12-27T15:00:00Z",returned_at_utc:"2026-12-27T15:15:00Z",scheduled_time:"10:30 AM"});
  expect(rows[2]).toMatchObject({ending_voltage_v:"",voltage_drop_v:"",returned_at_utc:"",recorded_uses_through_row:"2"});
  expect(rows[3]).toMatchObject({ending_voltage_v:"0",voltage_drop_v:"12.6",current_status:"not_in_roster"});
  expect(rows[4]).toMatchObject({record_type:"roster_only",starting_voltage_v:"",ending_voltage_v:"",last_measured_voltage_v:"12.7",recorded_uses_in_export:"0"});
  expect(JSON.stringify({event,notes})).toBe(snapshot);
});
it("neutralizes spreadsheet formulas and preserves quoted/Unicode names",()=>{
  const rows=parse(buildBatteryCsv({name:" =SUM(1,2)",matches:[]},{batteries:[{id:"-1",label:'@Doc "Δ", Brown\npack',voltage:"12.7",status:"ready"}]}));
  expect(rows[0]).toMatchObject({event_name_at_export:"' =SUM(1,2)",battery_id:"'-1",current_battery_name:"'@Doc \"Δ\", Brown\npack"});
  expect(parse(buildBatteryCsv({},{}))).toEqual([]);
});
it("native export API reads existing data without changing any stored records",()=>{
  localStorage.clear();
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"Lab",matches:[{id:"q1",label:"Q1",battery:mk("doc","Doc","12.8","12.1","2026-12-27T14:00:00Z") }]}));
  localStorage.setItem("pitNotes",JSON.stringify({version:2,batteries:[{id:"doc",label:"Doc",voltage:"12.1",status:"charging"}],tasks:[],parts:[],checkins:[]}));
  const before=localStorage.getItem("pitNotes"),event=localStorage.getItem("team6344-event-desk-v1");
  installBackupApi();
  expect(parse(window.PitCommandBatteryCsv())[0]).toMatchObject({battery_id:"doc",match_label:"Q1",voltage_drop_v:"0.7",current_status:"charging"});
  expect(localStorage.getItem("pitNotes")).toBe(before);
  expect(localStorage.getItem("team6344-event-desk-v1")).toBe(event);
});
