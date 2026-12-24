import {beforeEach,describe,expect,it,vi} from "vitest";
import {statsSelection,normalizeSeason,normalizeEvent,normalizeStandings,readStats,cacheStats,statsAge,createStatsClient,CACHE_KEY} from "../src/data/optionalStats.js";
import {createStatsCard} from "../src/cards/builtin/statsCard.js";

const selection=statsSelection(6344,2026,"2026miya");
const makeSeason=()=>({team:6344,year:2026,name:"Example Team",epa:{total_points:47.5,norm:1460,breakdown:{auto_points:0,teleop_points:38.1,endgame_points:9.4},stats:{max:52},ranks:{total:{rank:320,team_count:3600,percentile:0.9111},district:{rank:20,team_count:100,percentile:0.8}}},record:{wins:9,losses:4,ties:1}});
const makeEvent=()=>({team:6344,year:2026,event:"2026miya",event_name:"Example event",epa:makeSeason().epa,record:{qual:{wins:5,losses:3,ties:0,rank:12,num_teams:40,rps:16,rps_per_match:2}}});
const makeStandings=()=>({rankings:[{team_key:"frc254",rank:1},{team_key:"frc6344",rank:2,record:{wins:6,losses:2,ties:0},sort_orders:[2.5],extra_stats:[20]}],sort_order_info:[{name:"Ranking Score"}],extra_stats_info:[{name:"Ranking Points"}]});
const response=(data,status=200)=>({status,ok:status>=200&&status<300,json:async()=>data});

beforeEach(()=>{localStorage.clear();});
describe("optional provider data",()=>{
 it("accepts valid team and optional event; rejects input injection or mismatch",()=>{
  expect(statsSelection("6344","2026","2026MIYA")).toEqual(selection);
  expect(statsSelection("6344","2026")).toEqual({team:6344,year:2026,event:""});
  for(const bad of [["6344/../../","2026",""],["0","2026",""],["6344","2026","2025miya"],["6344","2026","2026/x"]])expect(()=>statsSelection(...bad)).toThrow();
 });
 it("normalizes documented Statbotics fields; zero is real, missing is null",()=>{
  const data=normalizeSeason(makeSeason(),selection);
  expect(data.epa).toEqual({total:47.5,normalized:1460,auto:0,teleop:38.1,endgame:9.4,max:52});
  expect(data.world).toEqual({rank:320,count:3600,percentile:0.9111});
  expect(data.record).toEqual({wins:9,losses:4,ties:1});
  const older=makeSeason();delete older.epa.breakdown;expect(normalizeSeason(older,selection).epa.auto).toBeNull();
  expect(normalizeEvent(makeEvent(),selection).rank).toBe(12);
  expect(normalizeStandings(makeStandings(),selection)).toMatchObject({rank:2,count:2,rankingPoints:20,scores:[{name:"Ranking Score",value:2.5}]});
 });
 it("rejects invalid, mismatched or absent data rather than inventing stats",()=>{
  for(const bad of [{},{...makeSeason(),team:254},{...makeSeason(),epa:{total_points:null}},{...makeSeason(),epa:{total_points:"42"}}])expect(()=>normalizeSeason(bad,selection)).toThrow();
  expect(()=>normalizeEvent({...makeEvent(),event:"2026other"},selection)).toThrow();
  expect(()=>normalizeStandings({rankings:[]},selection)).toThrow();
 });
 it("sends only read-only official API requests and preserves source separation",async()=>{
  const fetcher=vi.fn(async url=>response(url.includes("/team_year/")?makeSeason():url.includes("/team_event/")?makeEvent():makeStandings()));
  const client=createStatsClient({fetcher,online:()=>true,clock:()=>100000});
  await client.refresh("season",selection,"never-send-this");
  await client.refresh("event",selection,"never-send-this");
  await client.refresh("standings",selection,"example-tba-key");
  expect(fetcher.mock.calls.map(c=>c[0])).toEqual(["https://api.statbotics.io/v3/team_year/6344/2026","https://api.statbotics.io/v3/team_event/6344/2026miya","https://www.thebluealliance.com/api/v3/event/2026miya/rankings"]);
  expect(fetcher.mock.calls[0][1]).toMatchObject({method:"GET",headers:{},redirect:"error",credentials:"omit"});
  expect(fetcher.mock.calls[2][1].headers).toEqual({"X-TBA-Auth-Key":"example-tba-key"});
  expect(readStats("season",selection).data.epa.total).toBe(47.5);
  expect(readStats("standings",selection).data.rank).toBe(2);
  expect(localStorage.getItem(CACHE_KEY)).not.toContain("example-tba-key");
  expect(localStorage.getItem(CACHE_KEY)).not.toContain("never-send-this");
 });
 it("serves cache offline without issuing any fetch or changing pit data",async()=>{
  cacheStats("season",selection,normalizeSeason(makeSeason(),selection),1000);
  localStorage.setItem("pitNotes",'{"tasks":[{"task":"Test"}]}');
  const fetcher=vi.fn();
  const client=createStatsClient({fetcher,online:()=>false,clock:()=>91000});
  const result=await client.refresh("season",selection);
  expect(result.item.savedAt).toBe(1000);expect(result.error).toMatch(/Offline/);expect(fetcher).not.toHaveBeenCalled();
  expect(statsAge(result.item,91000)).toBe("1 min ago");
  expect(localStorage.getItem("pitNotes")).toBe('{"tasks":[{"task":"Test"}]}');
 });
 it("preserves cached data through HTTP 500, 429 and malformed responses",async()=>{
  cacheStats("season",selection,normalizeSeason(makeSeason(),selection),1000);
  let now=40000;const fetcher=vi.fn().mockResolvedValueOnce(response({},500)).mockResolvedValueOnce(response({},429)).mockResolvedValueOnce(response({}));
  const client=createStatsClient({fetcher,online:()=>true,clock:()=>now});
  for(const regex of [/500/,/rate limit/,/different or invalid/]){const r=await client.refresh("season",selection);expect(r.error).toMatch(regex);expect(r.item.savedAt).toBe(1000);now+=31000;}
 });
 it("coalesces requests and enforces a cooldown",async()=>{
  let now=100000;const fetcher=vi.fn(async()=>response(makeSeason()));
  const client=createStatsClient({fetcher,online:()=>true,clock:()=>now});
  await Promise.all([client.refresh("season",selection),client.refresh("season",selection)]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const limited=await client.refresh("season",selection);expect(limited.error).toMatch(/30 seconds/);
  now+=31000;await client.refresh("season",selection);expect(fetcher).toHaveBeenCalledTimes(2);
 });
 it("does not leak one team's or event's cached response into another selection",()=>{
  cacheStats("event",selection,normalizeEvent(makeEvent(),selection),1000);
  expect(readStats("event",statsSelection(6344,2026,"2026other"))).toBeNull();
  expect(readStats("event",statsSelection(123,2026,"2026miya"))).toBeNull();
 });
 it("renders cached event standing and EPA independently, without any automatic request",()=>{
  const sdk={getConfig:()=>6344,getCardSettings:()=>({showEventStats:true,autoScroll:false})};
  cacheStats("season",selection,normalizeSeason(makeSeason(),selection),Date.now());
  cacheStats("standings",selection,normalizeStandings(makeStandings(),selection),Date.now());
  const div=document.createElement("div");document.body.append(div);
  const fetch=vi.spyOn(globalThis,"fetch");
  try{createStatsCard().render(div,{currentEventData:{key:"2026miya"},fullDate:new Date("2026-04-01")},sdk);
   expect(div.textContent).toContain("The Blue Alliance");expect(div.textContent).toContain("#2 of 2");
   expect(div.textContent).toContain("Statbotics estimates");expect(div.textContent).toContain("47.5");
   expect(fetch).not.toHaveBeenCalled();
  }finally{fetch.mockRestore();div.remove();}
 });
});
