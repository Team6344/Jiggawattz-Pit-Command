// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Human-readable strategy sketches only. Coordinates are normalized integer
// thousandths of the field image, never robot-control trajectories.
export const FIELD_PLAN_POINTS=48;
const int=v=>Number.isInteger(v)&&v>=0&&v<=1000;
const point=v=>Array.isArray(v)&&v.length===2&&v.every(int)?[...v]:null;
const team=v=>typeof v==="string"?v.trim().slice(0,24):"";
export function normalizeFieldPlan(raw){
  if(!raw||typeof raw!=="object"||typeof raw.fieldId!=="string"||!/^[a-zA-Z0-9:_-]{1,100}$/.test(raw.fieldId)||!Array.isArray(raw.robots)||raw.robots.length!==3)return undefined;
  const robots=raw.robots.map(r=>({
    team:team(r?.team),
    start:point(r?.start),
    path:Array.isArray(r?.path)?r.path.slice(0,FIELD_PLAN_POINTS).map(point).filter(Boolean):[],
  }));
  for(const r of robots)if(r.path.length<2)r.path=[];
  if(!robots.some(r=>r.start||r.path.length))return undefined;
  return {fieldId:raw.fieldId,alliance:["red","blue"].includes(raw.alliance)?raw.alliance:"",fieldTitle:typeof raw.fieldTitle==="string"?raw.fieldTitle.slice(0,100):"",robots};
}
export function allianceTeams(match,ownTeam){
  const partners=String(match?.partners||"").match(/\d{1,6}/g)||[];
  return [String(ownTeam||""),partners[0]||"",partners[1]||""];
}
export function emptyFieldPlan(field,teams,alliance=""){
  return {fieldId:field.id,alliance:["red","blue"].includes(alliance)?alliance:"",fieldTitle:field.title,robots:[0,1,2].map(i=>({team:teams[i]||"",start:null,path:[]}))};
}
export function quantizePoint(x,y,rect){
  if(!rect||rect.width<=0||rect.height<=0||!Number.isFinite(x)||!Number.isFinite(y))return null;
  const q=v=>Math.round(Math.max(0,Math.min(1,v))*1000);
  return [q((x-rect.left)/rect.width),q((y-rect.top)/rect.height)];
}
// Distance-spaced reduction bounds match history size while retaining
// a continuous hand-drawn sketch's endpoints and overall route.
export function reducePath(points,limit=FIELD_PLAN_POINTS){
  const clean=points.map(point).filter(Boolean).filter((p,i,a)=>!i||p[0]!==a[i-1][0]||p[1]!==a[i-1][1]);
  if(clean.length<=limit)return clean;
  const lengths=[0];
  for(let i=1;i<clean.length;i++)lengths.push(lengths[i-1]+Math.hypot(clean[i][0]-clean[i-1][0],clean[i][1]-clean[i-1][1]));
  const total=lengths.at(-1),out=[clean[0]];
  let j=1;
  for(let i=1;i<limit-1;i++){
    const target=total*i/(limit-1);
    while(j<lengths.length-1&&lengths[j]<target)j++;
    const k=target-lengths[j-1]<lengths[j]-target?j-1:j;
    if(out.at(-1)!==clean[k])out.push(clean[k]);
  }
  out.push(clean.at(-1));return out;
}
