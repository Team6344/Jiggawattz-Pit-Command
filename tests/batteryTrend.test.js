import {it,expect} from "vitest";
import {trendPoints,batteryTrendChart,matchVoltageChart} from "../src/ui/batteryTrendChart.js";
const test=(at,value,reference=true)=>({at,resistanceMohm:value,reference,result:"Good"});
it("charts chronological actual measurements, rejects unconfirmed or missing readings, and never substitutes zero",()=>{
 const tests=[test("2027-01-03T00:00:00Z",15),test("2027-01-01T00:00:00Z",12),test("2027-01-02T00:00:00Z",100,false),test("2027-01-04T00:00:00Z",null)];
 expect(trendPoints(tests,"resistanceMohm").map(t=>t.value)).toEqual([12,15]);
 const graph=batteryTrendChart(tests,"resistanceMohm","Resistance","Rising resistance","orange");
 expect(graph.querySelectorAll("circle")).toHaveLength(2);
 expect(graph.querySelector("svg").getAttribute("aria-label")).toContain("first 12, latest 15");
 expect(batteryTrendChart(tests,"load18Voltage","Load","Falling","blue").querySelector("svg")).toBeNull();
});
it("plots repeated identical values and timestamps without invalid coordinates",()=>{
 const graph=batteryTrendChart([test("2027-01-01T00:00:00Z",12),test("2027-01-01T00:00:00Z",12)],"resistanceMohm","Resistance","Rising","orange");
 expect(graph.innerHTML).not.toMatch(/NaN|Infinity/);
});
it("shows the first Beak measurement as a dot rather than hiding it",()=>{
 const graph=batteryTrendChart([test("2027-01-01T00:00:00Z",12)],"resistanceMohm","Resistance","Rising resistance","orange");
 expect(graph.querySelectorAll("circle")).toHaveLength(1);
 expect(graph.querySelector("polyline")).toBeNull();
 expect(graph.textContent).toContain("First reading");
});
it("plots distinct match voltage series without inventing pending endings",()=>{
 const data=[{matchLabel:"Q1",start:13,end:12.1},{matchLabel:"Q2",start:12.8,end:null},{matchLabel:"Q3",start:12.9,end:12.3}];
 const graph=matchVoltageChart(data);
 expect(graph.querySelectorAll('[data-series="start"]')).toHaveLength(3);
 expect(graph.querySelectorAll('[data-series="end"]')).toHaveLength(2);
 expect(graph.querySelectorAll("polyline")).toHaveLength(1);
 expect(graph.textContent).toContain("1 pending");
 expect(graph.querySelector("svg").getAttribute("aria-label")).toContain("3 measured starts, 2 measured ends");
 expect(matchVoltageChart([]).querySelector("svg")).toBeNull();
});
