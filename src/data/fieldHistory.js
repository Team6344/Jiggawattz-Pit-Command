// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Local editing journal for the current match. Only its selected snapshot is
// committed to the existing synced field plan; the journal is never synced.
import {normalizeFieldPlan} from "./fieldPlan.js";
export const FIELD_HISTORY_KEY="jiggagrid:field-history-v1";
export const FIELD_HISTORY_LIMIT=30;
const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const copy=plan=>plan?structuredClone(plan):null;
const canonical=plan=>normalizeFieldPlan(plan)||null;
export function reconcileFieldHistory(raw,identity,plan){
  const current=canonical(plan);
  if(!identity)return null;
  if(raw?.identity===identity&&Array.isArray(raw.snapshots)&&raw.snapshots.length>0&&raw.snapshots.length<=FIELD_HISTORY_LIMIT+1&&Number.isInteger(raw.index)&&raw.index>=0&&raw.index<raw.snapshots.length&&same(raw.snapshots[raw.index],current)&&raw.snapshots.every(s=>s===null||same(s,canonical(s)))){
    return raw;
  }
  return {identity,index:0,snapshots:[copy(current)]};
}
export function fieldHistoryStep(history,direction){
  if(!history||![-1,1].includes(direction))return null;
  const index=history.index+direction;
  if(index<0||index>=history.snapshots.length)return null;
  return {...history,index};
}
export function recordFieldHistory(history,plan){
  if(!history)return null;
  const next=canonical(plan);
  if(same(history.snapshots[history.index],next))return history;
  const snapshots=[...history.snapshots.slice(0,history.index+1),copy(next)].slice(-(FIELD_HISTORY_LIMIT+1));
  return {...history,index:snapshots.length-1,snapshots};
}
