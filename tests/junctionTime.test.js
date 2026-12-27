import { afterEach, describe, expect, it } from "vitest";
import { appNowMs, clockSource, setAppClock } from "../src/core/junctionTime.js";
import { getNow } from "../src/core/clock.js";
const epoch=1798380000000;
afterEach(()=>setAppClock({source:"local"},0));
describe("Junction app clock",()=>{
  it("uses local time before first sample and in manual two-tablet mode",()=>{
    setAppClock({source:"waiting"},10);
    expect(appNowMs(epoch+60000,20)).toBe(epoch+60000);
    expect(clockSource(20)).toBe("Local");
    setAppClock({source:"junction"},20);
    expect(appNowMs(epoch,50)).toBe(epoch);
    expect(clockSource(50)).toBe("CJ");
  });
  it("corrects either direction, advances monotonically, ignores wall-clock jumps",()=>{
    expect(setAppClock({source:"conduit",epoch,age:0},1000)).toBe(true);
    expect(appNowMs(epoch+60000,1000)).toBe(epoch);
    expect(appNowMs(epoch-60000,2500)).toBe(epoch+1500);
    expect(clockSource(2500)).toBe("CJ");
    expect(getNow({},new Date(appNowMs(epoch+60000,1000))).getTime()).toBe(epoch);
  });
  it("marks stale holdover and rejects malformed samples",()=>{
    setAppClock({source:"conduit",epoch,age:119000},0);
    expect(clockSource(2000)).toBe("CJ hold");
    expect(setAppClock({source:"conduit",epoch:"bad",age:0},2000)).toBe(false);
    expect(appNowMs(0,2000)).toBe(epoch+2000);
    setAppClock({source:"local"},2000);
    expect(appNowMs(epoch+60000,3000)).toBe(epoch+60000);
  });
});
