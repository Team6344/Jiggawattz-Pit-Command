import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  tbaEventKey, readScoutingTba, refreshScoutingTba, scoutingTbaTeam,
  SCOUTING_TBA_CACHE_KEY, SCOUTING_TBA_STALE_MS,
} from "../src/data/scoutingTba.js";

const eventKey = "2026mibel", now = 1_782_000_000_000;
const config = { tbaapikey: "fictional-test-key" };
const rankings = {
  rankings:[
    {team_key:"frc6344",rank:1,record:{wins:2,losses:1,ties:0}},
    {team_key:"frc4395",rank:2,record:{wins:2,losses:0,ties:1}},
    {team_key:"frc6120",rank:3,record:null},
    {team_key:"frc1",rank:0,record:null},
  ],
};
const match = (key, redScore, blueScore, event = eventKey) => ({
  event_key:event, key:event+"_"+key, alliances:{
    red:{team_keys:["frc6344","frc4395","frc6120"],score:redScore},
    blue:{team_keys:["frc2","frc3","frc4"],score:blueScore},
  },
});
const officialMatches = [match("qm1", 0, 20), match("qm2", 40, 30), match("qm3", -1, -1)];
function response(value, { status = 200, etag = null, length = null } = {}) {
  return { ok:status >= 200 && status < 300, status,
    headers:{get:(name)=>name==="ETag"?etag:name==="Content-Length"?length:null},
    text:async()=>JSON.stringify(value),
  };
}
function api({ rank = rankings, games = officialMatches, rankEtag = null, matchEtag = null } = {}) {
  return vi.fn(async (url) => url.endsWith("/rankings") ? response(rank,{etag:rankEtag}) :
    response(games,{etag:matchEtag}));
}
function refresh(fetchImpl, opts = {}) {
  return refreshScoutingTba({eventKey,config,fetchImpl,now:()=>now,...opts});
}

beforeEach(()=>localStorage.clear());
afterEach(()=>vi.useRealTimers());

describe("TBA event identity", () => {
  it("uses an explicit canonical code or an unambiguous upcoming imported match", () => {
    expect(tbaEventKey({name:"2026MIBEL",matches:[{id:"manual"}]})).toBe(eventKey);
    expect(tbaEventKey({name:"Belleville",matches:[{id:"2026mibel_qm2"}]})).toBe(eventKey);
    expect(tbaEventKey({name:"Belleville",matches:[{id:"2026mibel_sf3m1"}]})).toBe(eventKey);
    expect(tbaEventKey({name:"http://example.com",matches:[]})).toBeNull();
  });
  it("never guesses and rejects multiple event prefixes or conflicts", () => {
    expect(tbaEventKey({name:"2026 practice",matches:[{id:"manual"}]})).toBeNull();
    expect(tbaEventKey({name:"2026MIBEL",matches:[{id:"2026other_qm2"}]})).toBeNull();
    expect(tbaEventKey({name:"Belleville",matches:[{id:"2026mibel_qm2"},{id:"2026other_qm1"}]})).toBeNull();
    expect(tbaEventKey({name:"practice",matches:[{id:"2026mibel_qm2",finished:true},{id:"manual"}]})).toBeNull();
    expect(tbaEventKey({name:"2026mibel/x",matches:[]})).toBeNull();
  });
});
describe("read-only, event-scoped optional TBA refresh",()=>{
  it("makes only the two official GET calls after explicit refresh", async()=>{
    const fetchImpl=api();
    expect(readScoutingTba(eventKey)).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    const result=await refresh(fetchImpl);
    expect(fetchImpl.mock.calls.map(v=>v[0])).toEqual([
      "https://www.thebluealliance.com/api/v3/event/2026mibel/rankings",
      "https://www.thebluealliance.com/api/v3/event/2026mibel/matches/simple",
    ]);
    for (const [,opts] of fetchImpl.mock.calls) {
      expect(opts.method).toBe("GET");
      expect(opts.credentials).toBe("omit");
      expect(opts.redirect).toBe("error");
      expect(opts.headers["X-TBA-Auth-Key"]).toBe(config.tbaapikey);
    }
    expect(result).toMatchObject({eventKey, fetchedAt:now, stale:false,lastError:null});
    expect(localStorage.getItem(SCOUTING_TBA_CACHE_KEY)).not.toContain(config.tbaapikey);
    expect(readScoutingTba("2026MIBEL",{now})).toEqual(result);
    expect(readScoutingTba("2026other",{now})).toBeNull();
    expect(readScoutingTba(eventKey,{now:now+SCOUTING_TBA_STALE_MS}).stale).toBe(true);
  });
  it("does not fetch when key is missing, placeholder, event invalid or inactive",async()=>{
    const f=api();
    await expect(refresh(f,{config:{}})).rejects.toThrow(/read key/);
    await expect(refresh(f,{config:{tbaapikey:"your-api-key"}})).rejects.toThrow(/read key/);
    await expect(refresh(f,{eventKey:"bad/path"})).rejects.toThrow(/event code/);
    await expect(refresh(f,{isCurrent:()=>false})).rejects.toThrow(/Event changed/);
    expect(f).not.toHaveBeenCalled();
  });
  it("correctly distinguishes observed alliance score zero, unplayed and absent", async()=>{
    const data=await refresh(api());
    expect(scoutingTbaTeam(data,"6344")).toEqual({
      rank:1,rankedTeams:3,record:{wins:2,losses:1,ties:0},played:2,
      avgAllianceScore:20,avgOpponentScore:25,avgMargin:-5,
    });
    expect(scoutingTbaTeam(data,2)).toMatchObject({
      rank:null,record:null,played:2,avgAllianceScore:25,avgOpponentScore:20,avgMargin:5,
    });
    expect(scoutingTbaTeam(data,9999)).toMatchObject({rank:null,record:null,played:null,avgAllianceScore:null});
    expect(scoutingTbaTeam(data,1)).toMatchObject({rank:null,played:null});
    const onlyUnplayed=await refresh(api({games:[match("qm1",-1,-1)]}));
    expect(scoutingTbaTeam(onlyUnplayed,6344)).toMatchObject({played:0,avgAllianceScore:null});
    const zero=await refresh(api({games:[match("qm1",0,0)]}));
    expect(scoutingTbaTeam(zero,6344)).toMatchObject({played:1,avgAllianceScore:0,avgMargin:0});
  });
  it("retains last good snapshot and timestamp offline without creating Scout or pit records",async()=>{
    const previous=await refresh(api());
    const fail=vi.fn(async()=>{throw Error("fake sensitive detail "+config.tbaapikey);});
    const newer=await refresh(fail,{now:()=>now+1000});
    expect(newer).toMatchObject({stale:true,fetchedAt:previous.fetchedAt,
      rankings:previous.rankings,matches:previous.matches});
    expect(newer.lastError).not.toContain(config.tbaapikey);
    expect(readScoutingTba(eventKey,{now:now+1000})).toEqual(newer);
    expect(Object.keys(localStorage)).toEqual([SCOUTING_TBA_CACHE_KEY]);
    localStorage.clear();
    await expect(refresh(fail)).rejects.toThrow("The Blue Alliance could not be refreshed.");
  });
  it("does not mutate cache on event departure while download in flight",async()=>{
    let active=true;
    const f=api();
    const result=refresh(f,{isCurrent:()=>active});
    active=false;
    await expect(result).rejects.toThrow(/Event changed/);
    expect(readScoutingTba(eventKey)).toBeNull();
  });
  it("keeps previous data on malformed or wrong-event payloads and oversized limits",async()=>{
    const original=await refresh(api());
    for (const malformed of [
      api({games:[match("qm1",50,30,"2026other")]}),
      api({rank:{rankings:[rankings.rankings[0],rankings.rankings[0]]}}),
      api({games:[match("qm1",-2,30)]}),
      api({games:[match("qm1",20,30),match("qm1",20,30)]}),
      api({rank:{rankings:Array(251).fill(rankings.rankings[0])}}),
      vi.fn(async()=>response(rankings,{length:String(5*1024*1024)})),
    ]) {
      const failed=await refresh(malformed,{now:()=>now+100});
      expect(failed).toMatchObject({stale:true,rankings:original.rankings,matches:original.matches,fetchedAt:now});
    }
  });
  it("honors per-endpoint ETags and updates last successful refresh on 304",async()=>{
    await refresh(api({rankEtag:'"r1"',matchEtag:'"m1"'}));
    const f=vi.fn(async()=>response(null,{status:304}));
    const updated=await refresh(f,{now:()=>now+500});
    expect(f.mock.calls.map(v=>v[1].headers["If-None-Match"])).toEqual(['"r1"','"m1"']);
    expect(updated).toMatchObject({fetchedAt:now+500,stale:false});
    expect(scoutingTbaTeam(updated,6344).rank).toBe(1);
  });
  it("falls back to a nonconditional read when a browser rejects ETag headers",async()=>{
    await refresh(api({rankEtag:'"r1"',matchEtag:'"m1"'}));
    const f=vi.fn(async (url,opts)=>{
      if(opts.headers["If-None-Match"]) throw new TypeError("CORS");
      return url.endsWith("/rankings")?response(rankings):response(officialMatches);
    });
    expect((await refresh(f)).stale).toBe(false);
    expect(f).toHaveBeenCalledTimes(4);
  });
  it("does not let an older concurrent refresh overwrite the latest",async()=>{
    let resolves=[];
    const f=vi.fn(()=>new Promise(resolve=>resolves.push(resolve)));
    const older=refresh(f);
    const rejection=expect(older).rejects.toThrow(/Event changed/);
    const newest=await refresh(api(),{now:()=>now+100});
    resolves[0](response(rankings));resolves[1](response(officialMatches));
    await rejection;
    expect(readScoutingTba(eventKey,{now:now+100})).toEqual(newest);
  });
  it("bounds request duration if a remote request never settles",async()=>{
    vi.useFakeTimers();
    const f=vi.fn(()=>new Promise(()=>{}));
    const done=expect(refresh(f)).rejects.toThrow(/could not be refreshed/);
    await vi.advanceTimersByTimeAsync(12_000);
    await done;
    expect(f.mock.calls.every(v=>v[1].signal.aborted)).toBe(true);
  });
  it("ignores corrupt local cache and does not allow cross-event lookup",async()=>{
    localStorage.setItem(SCOUTING_TBA_CACHE_KEY,"{");
    expect(readScoutingTba(eventKey)).toBeNull();
    await refresh(api());
    const broken=JSON.parse(localStorage.getItem(SCOUTING_TBA_CACHE_KEY));
    broken[eventKey].eventKey="2026other";
    localStorage.setItem(SCOUTING_TBA_CACHE_KEY,JSON.stringify(broken));
    expect(readScoutingTba(eventKey)).toBeNull();
  });
});
