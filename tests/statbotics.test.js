/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, it, expect, beforeEach, vi } from "vitest";
import {read, refresh, eventKey, CACHE_KEY} from "../src/data/statbotics.js";
const now=Date.parse("2026-11-01T12:00:00Z");
const event="2026test";
const response=(rows)=>({ok:true,status:200,json:async()=>rows});
const row=(team,total,eventCode=event)=>({team,event:eventCode,year:2026,epa:{total_points:{mean:total},breakdown:{auto_points:0,teleop_points:null,endgame_points:3.5}}});
describe("optional Statbotics EPA",()=>{
 beforeEach(()=>localStorage.removeItem(CACHE_KEY));
 it("normalizes exact event codes and rejects arbitrary paths",()=>{
  expect(eventKey("2026TEST")).toBe("2026TEST");
  expect(()=>eventKey("2026test/../bad")).toThrow();
 });
 it("explicitly fetches only public event, preserving zero and missing, with no credentials or redirect",async()=>{
  const fetchImpl=vi.fn(async()=>response([row(254,0),row(6344,43.5)]));
  const data=await refresh({eventCode:event,now,fetchImpl});
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(fetchImpl.mock.calls[0][0]).toBe("https://api-statbotics.popcornpenguins.com/v3/team_events?event=2026test&metric=team&ascending=true&limit=250&offset=0");
  const options=fetchImpl.mock.calls[0][1];
  expect(options.credentials).toBe("omit");expect(options.redirect).toBe("error");
  expect(Object.keys(options.headers)).toEqual(["Accept"]);
  expect(data.teams[0]).toEqual({teamNumber:254,total:0,auto:0,teleop:null,endgame:3.5});
  expect(read(event,localStorage,now).stale).toBe(false);
 });
 it("rejects wrong event and duplicate rows without replacing cache",async()=>{
  await refresh({eventCode:event,now,fetchImpl:async()=>response([row(6344,5)])});
  const a=await refresh({eventCode:event,now:now+1000,fetchImpl:async()=>response([row(6344,99,"2026other")])});
  expect(a.teams[0].total).toBe(5);expect(a.stale).toBe(true);
  const b=await refresh({eventCode:event,now:now+2000,fetchImpl:async()=>response([row(6344,99),row(6344,100)])});
  expect(b.teams[0].total).toBe(5);expect(b.fetchedAt).toBe(a.fetchedAt);
 });
 it("retains original timestamp after request fails",async()=>{
  await refresh({eventCode:event,now,fetchImpl:async()=>response([row(6344,5)])});
  const data=await refresh({eventCode:event,now:now+3000,fetchImpl:async()=>({ok:false,status:500})});
  expect(data.fetchedAt).toBe(new Date(now).toISOString());
  expect(data.stale).toBe(true);expect(data.lastError).toMatch(/500/);
  expect(read("2026else",localStorage,now).teams).toEqual([]);
 });
 it("does not persist a cancelled event/role change",async()=>{
  let current=true;
  const result=await refresh({eventCode:event,now,stillCurrent:()=>current,fetchImpl:async()=>{current=false;return response([row(6344,5)]);}});
  expect(result.teams).toEqual([]);expect(localStorage.getItem(CACHE_KEY)).toBeNull();
 });
 it("paginates under bounded event scope",async()=>{
  const fetchImpl=vi.fn(async url=>response(url.endsWith("offset=0")?Array.from({length:250},(_,i)=>row(i+1,i)):[row(6344,25)]));
  const result=await refresh({eventCode:event,now,fetchImpl});
  expect(result.teams).toHaveLength(251);expect(fetchImpl).toHaveBeenCalledTimes(2);
 });
});
