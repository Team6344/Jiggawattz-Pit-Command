// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
import {expect,it} from "vitest";
import {FIELD_HISTORY_LIMIT,reconcileFieldHistory,recordFieldHistory,fieldHistoryStep} from "../src/data/fieldHistory.js";
import {emptyFieldPlan,emptyRobots} from "../src/data/fieldPlan.js";
const make=(x)=>{const p=emptyFieldPlan({id:"example",title:"Practice"},["6344","254","1678"],"blue");p.robots[0].start=[x,10];p.robots[0].heading=15;p.robots[0].path=[[x,10],[x+1,20]];p.opponents=emptyRobots(["118","2056","1323"]);p.opponents[0].start=[600,600];return p;};
const id="current-q1";
it("undo/redo handles multiple edits and a full clear as an ordinary reversible edit",()=>{
  const a=make(1),b=make(2);
  let h=reconcileFieldHistory(null,id,null);
  h=recordFieldHistory(h,a);h=recordFieldHistory(h,b);h=recordFieldHistory(h,null);
  h=fieldHistoryStep(h,-1);expect(h.snapshots[h.index]).toEqual(b);
  h=fieldHistoryStep(h,-1);expect(h.snapshots[h.index]).toEqual(a);
  h=fieldHistoryStep(h,1);expect(h.snapshots[h.index]).toEqual(b);
  h=fieldHistoryStep(h,1);expect(h.snapshots[h.index]).toBeNull();
  expect(fieldHistoryStep(h,1)).toBeNull();
});
it("preserves journal across serialization and unrelated records, resets on remote plan or changed match/roster",()=>{
  const a=make(1),b=make(2),c=make(3);
  let h=recordFieldHistory(recordFieldHistory(reconcileFieldHistory(null,id,null),a),b);
  h=fieldHistoryStep(h,-1);
  expect(reconcileFieldHistory(JSON.parse(JSON.stringify(h)),id,a)).toEqual(h);
  expect(reconcileFieldHistory(h,id,c)).toEqual({identity:id,index:0,snapshots:[c]});
  expect(reconcileFieldHistory(h,"q2",a).snapshots).toEqual([a]);
  expect(reconcileFieldHistory(h,"",null)).toBeNull();
  expect(reconcileFieldHistory({...h,index:99},id,a).snapshots).toEqual([a]);
});
it("truncates redo on new edits, avoids no-op entries, and bounds snapshots",()=>{
  let h=reconcileFieldHistory(null,id,null);
  for(let i=0;i<100;i++)h=recordFieldHistory(h,make(i));
  expect(h.snapshots).toHaveLength(FIELD_HISTORY_LIMIT+1);
  h=fieldHistoryStep(h,-1);
  expect(recordFieldHistory(h,h.snapshots[h.index])).toBe(h);
  const next=recordFieldHistory(h,make(200));
  expect(fieldHistoryStep(next,1)).toBeNull();
  expect(next.snapshots[next.index]).toEqual(make(200));
});
