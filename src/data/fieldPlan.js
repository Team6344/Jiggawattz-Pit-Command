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
    ...(point(r?.start)&&Number.isInteger(r?.heading)&&r.heading>0&&r.heading<360?{heading:r.heading}:{}),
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


// Scale using WPILib v2026.2.1 REBUILT field metadata, including image
// margins. The original 4196 × 2035 image is resized without cropping.
// https://github.com/wpilibsuite/allwpilib/blob/v2026.2.1/fieldImages/src/main/native/resources/edu/wpi/first/fields/2026-rebuilt.json
export const REBUILT_FIELD_ID="wpilib:2026-rebuilt-0c71ae120187c1480";
export const ROBOT_FOOTPRINT_INCHES=24;
export function robotFootprintPixels(fieldId,width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return {width:0,height:0,calibrated:false};
  if(fieldId===REBUILT_FIELD_ID)return {
    width:width*(3942-245)/4196*ROBOT_FOOTPRINT_INCHES/(54.269*12),
    height:height*(1914-118)/2035*ROBOT_FOOTPRINT_INCHES/(26.474*12),
    calibrated:true,
  };
  // Imported images do not carry field corners/dimensions. Approximate a
  // standard-size field using the longer image axis; no calibration claim.
  const size=Math.max(width,height)*ROBOT_FOOTPRINT_INCHES/(54.269*12);
  return {width:size,height:size,calibrated:false};
}


export const ROBOT_ROTATION_STEP=15;
export function rotateRobotHeading(robot,delta){
  if(!robot?.start||!Number.isInteger(delta))return false;
  const heading=((Number(robot.heading||0)+delta)%360+360)%360;
  if(heading)robot.heading=heading;else delete robot.heading;
  return true;
}
