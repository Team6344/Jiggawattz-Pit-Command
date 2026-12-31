// Actual candidate Scout-exported fixtures (fictional data, no Scout IDs).
import { beforeEach, describe, expect, it } from "vitest";
import confirmed from "./fixtures/scout/synthetic-confirmed.json";
import rejected from "./fixtures/scout/synthetic-rejected.json";
import corrected from "./fixtures/scout/synthetic-corrected.json";
import {
  parseScoutingText, validateScoutingSnapshot, scoutingEventCode, saveScoutingSnapshot,
  readScoutingSnapshot, clearScoutingSnapshot, summarizeScoutingTeam, scheduledScoutingTeams,
  scoutingFreshness, SCOUT_MAX_BYTES,
} from "../src/data/scouting.js";
import { idb } from "../src/core/idb.js";

const code = "2026 REBUILT PRACTICE";
const autoMetric = summary => summary.revisions[0].metrics.find(m => m.field.id === "rb26-auto-fuel");
const copy = value => structuredClone(value);
const clone = () => copy(confirmed);

describe("paired Scout snapshot import", () => {
  beforeEach(async () => {
    await idb.delete("snapshots", "scouting-confirmed-v1");
    localStorage.clear();
  });
  it("reads actual six-team confirmed Scout export, keeping zero and unobserved separate", () => {
    const value = parseScoutingText(JSON.stringify(confirmed));
    expect(value.reports).toHaveLength(6);
    expect(autoMetric(summarizeScoutingTeam(value, 90001))).toMatchObject({ observed: 1, total: 1, mean: 10 });
    expect(autoMetric(summarizeScoutingTeam(value, 90002))).toMatchObject({ observed: 1, total: 1, mean: 0 });
    expect(autoMetric(summarizeScoutingTeam(value, 90003))).toMatchObject({ observed: 0, total: 1, mean: null, recent: [] });
    expect(summarizeScoutingTeam(value, 99999)).toMatchObject({ reportCount: 0, reports: [], revisions: [] });
    const b = summarizeScoutingTeam(value, 90004).revisions[0].metrics.find(m => m.field.id === "rb26-auto-leave");
    expect(b).toMatchObject({ observed: 1, yes: 0 });
  });
  it("full snapshots replace exact confirmed rows including rejection/removal and correction, not append", async () => {
    localStorage.setItem("team6344-event-desk-v1", "untouched");
    expect(await saveScoutingSnapshot(confirmed, code)).toBe("replaced");
    expect(await saveScoutingSnapshot(confirmed, code)).toBe("same");
    expect((await readScoutingSnapshot(code)).reports).toHaveLength(6);
    expect(await saveScoutingSnapshot(rejected, code)).toBe("replaced");
    expect(summarizeScoutingTeam(await readScoutingSnapshot(code), 90002).reportCount).toBe(0);
    expect(await saveScoutingSnapshot(corrected, code)).toBe("replaced");
    const next = await readScoutingSnapshot(code);
    expect(next.reports).toHaveLength(6);
    expect(autoMetric(summarizeScoutingTeam(next, 90002)).mean).toBe(5);
    expect(localStorage.getItem("team6344-event-desk-v1")).toBe("untouched");
    expect(localStorage.getItem("pitCommand.localRevision.v1")).toBeNull();
    await saveScoutingSnapshot({...copy(corrected), exportedAt: "2027-01-01T10:19:21.000Z", reports: []}, code);
    expect((await readScoutingSnapshot(code)).reports).toEqual([]);
  });
  it("rejects wrong-event, stale, malformed, equal timestamp conflict and cancelled replacement without cache loss", async () => {
    await saveScoutingSnapshot(corrected, code);
    const original = await readScoutingSnapshot(code);
    await expect(saveScoutingSnapshot(confirmed, "NEW EVENT")).rejects.toThrow("Event mismatch");
    expect(await readScoutingSnapshot("NEW EVENT")).toBeNull();
    await expect(saveScoutingSnapshot(confirmed, code)).rejects.toThrow("Older");
    let next = copy(corrected); next.reports.pop();
    await expect(saveScoutingSnapshot(next, code)).rejects.toThrow("same timestamp");
    next = copy(corrected); next.reports[0].answers["rb26-auto-fuel"] = "0";
    await expect(saveScoutingSnapshot(next, code)).rejects.toThrow("Invalid answer");
    next = {...copy(corrected), exportedAt:"2027-01-01T10:18:21.000Z"};
    await expect(saveScoutingSnapshot(next, code, () => true, () => false)).rejects.toThrow("canceled");
    await expect(saveScoutingSnapshot(next, code, () => false)).rejects.toThrow("role changed");
    expect(await readScoutingSnapshot(code)).toEqual(original);
  });
  it("concurrent import cannot roll the cache back; local clear requires matching event", async () => {
    await saveScoutingSnapshot(confirmed, code);
    const pending = await Promise.allSettled([saveScoutingSnapshot(corrected, code), saveScoutingSnapshot(rejected, code)]);
    expect(pending.map(p => p.status)).toEqual(["fulfilled", "rejected"]);
    expect(await readScoutingSnapshot(code)).toEqual(validateScoutingSnapshot(corrected));
    expect(await clearScoutingSnapshot("OTHER")).toBe(false);
    expect(await clearScoutingSnapshot(code)).toBe(true);
    expect(await readScoutingSnapshot(code)).toBeNull();
  });
  it("validates strict schema and UTF8 limits, never imports unrelated identities", () => {
    const invalid = [
      s=>s.reports.push(copy(s.reports[0])),
      s=>s.reports[1].teamNumber=s.reports[0].teamNumber,
      s=>s.reports[0].reporter="PRIVATE",
      s=>s.reports[0].form.fields[0].id="__proto__",
      s=>s.reports[1].form.fields[0].label="conflicting",
      s=>delete s.reports[0].answers["rb26-auto-fuel"],
      s=>s.reports[0].answers["rb26-auto-fuel"]=-1,
      s=>s.reports[0].answers["rb26-auto-leave"]=0,
      s=>s.reports[0].answers["rb26-feeding"]="Unknown",
      s=>s.reports[0].notes="n".repeat(2001),
      s=>s.exportedAt="2027-02-31T12:00:00.000Z",
      s=>s.eventCode="2026 rebuilt",
      s=>s.reports[0].id="not-stable",
    ];
    for(const mutate of invalid) { const raw=clone(); mutate(raw);expect(()=>validateScoutingSnapshot(raw)).toThrow(); }
    expect(()=>parseScoutingText("x".repeat(SCOUT_MAX_BYTES+1))).toThrow("8 MiB");
    expect(()=>parseScoutingText("é".repeat(SCOUT_MAX_BYTES/2+1))).toThrow("8 MiB");
    expect(()=>parseScoutingText("bad JSON")).toThrow("Invalid scouting JSON");
  });
  it("does not average across revisions and trends use actually observed matches", () => {
    const raw=clone(), sample=raw.reports[0];
    const later=copy(sample), unobserved=copy(sample), changed=copy(sample);
    later.matchKey="Q10";later.id="Q10:R1";later.answers["rb26-auto-fuel"]=0;
    unobserved.matchKey="Q2";unobserved.id="Q2:R1";unobserved.answers["rb26-auto-fuel"]=null;
    changed.matchKey="Q20";changed.id="Q20:R1";changed.form.revision="new";changed.form.fields[0].label="Updated auto";changed.answers["rb26-auto-fuel"]=100;
    raw.reports.push(changed,later,unobserved);
    const summary=summarizeScoutingTeam(validateScoutingSnapshot(raw),90001);
    expect(summary.revisions).toHaveLength(2);
    expect(summary.revisions[0].metrics[0].mean).toBe(100);
    expect(summary.revisions[1].metrics[0]).toMatchObject({mean:5,observed:2,total:3,recent:[10,0]});
    expect(summary.reports.map(r=>r.matchKey)).toEqual(["Q1","Q2","Q10","Q20"]);
  });
  it("uses explicit event identity, rejects mixed/contradictory/import-history-only event", () => {
    expect(scoutingEventCode({name:" 2026 rebuilt practice ",matches:[]})).toBe(code);
    expect(scoutingEventCode({name:"Belleville District",matches:[{id:"2026mibel_qm1"}]})).toBe("2026MIBEL");
    expect(scoutingEventCode({name:"2026mibel",matches:[{id:"2026miwat_qm1"}]})).toBeNull();
    expect(scoutingEventCode({name:"2026mibel",matches:[{id:"2026miwat_qm1"},{id:"2026mibel_qm1"}]})).toBeNull();
    expect(scoutingEventCode({name:"New practice event",matches:[{id:"2026mibel_qm1",finished:true},{id:"manual"}]})).toBeNull();
    expect(scoutingEventCode({name:"2026mibel",matches:[{id:"2026mibel_qm1",finished:true},{id:"manual"}]})).toBe("2026MIBEL");
    expect(scoutingEventCode({name:"Old name",matches:[{id:"2026mibel_qm1",finished:true}]})).toBeNull();
  });
  it("shows six scheduled teams with explicit station order only; partial schedule does not invent robots/stations", () => {
    const match={alliance:"blue",partners:"22, 33",opponents:"44, 55, 66",stations:{red:["44","55","66"],blue:["22","11","33"]}};
    expect(scheduledScoutingTeams(match,11).map(x=>[x.teamNumber,x.station])).toEqual([[22,"B1"],[11,"B2"],[33,"B3"],[44,"R1"],[55,"R2"],[66,"R3"]]);
    const partial=scheduledScoutingTeams({alliance:"red",partners:"22",opponents:"44"},11);
    expect(partial).toHaveLength(6);
    expect(partial.filter(x=>x.teamNumber).map(x=>x.teamNumber)).toEqual([11,22,44]);
    expect(partial.every(x=>x.station===null)).toBe(true);
    expect(scoutingFreshness(confirmed,Date.parse(confirmed.exportedAt)+31*60000)).toBe("stale");
    expect(scoutingFreshness(confirmed,Date.parse(confirmed.exportedAt)-6*60000)).toBe("clock");
  });
});
