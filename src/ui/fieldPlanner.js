// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Offline, human strategy sketches: not trajectories or robot control.
import { loadRole } from "../core/pitRoles.js";
import { config } from "../../config.js";
import { getFieldImage, getFieldImageById } from "../data/fieldImage.js";
import { allianceTeams,opponentTeams,emptyRobots,emptyFieldPlan,normalizeFieldPlan,quantizePoint,reducePath,robotFootprintPixels,rotateRobotHeading,ROBOT_ROTATION_STEP,OPPONENT_PATH_POINTS,FIELD_PLAN_POINTS,stationAnchors } from "../data/fieldPlan.js";
import { getFieldMatchState,saveMatchFieldPlan,saveMatchStations } from "../cards/builtin/eventDeskCard.js";
import { FIELD_HISTORY_KEY,reconcileFieldHistory,fieldHistoryStep,recordFieldHistory } from "../data/fieldHistory.js";
import { PIT_RECORDS_EVENT,readJson,writeJson,removeKey } from "../core/storage.js";
import { EVENT_DESK_KEY } from "../data/batteryWorkflow.js";
const COLORS=["#ff9f38","#5ce2ff","#f6ff76","#ff7799","#c4a2ff","#96ee9f"];
const same=(a,b)=>JSON.stringify(a||null)===JSON.stringify(b||null);
const clone=v=>v?structuredClone(v):null;
const svgNS="http://www.w3.org/2000/svg";
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function svgNode(tag,attrs){const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}

export function mountFieldPlanner(panel,label,image,credit){
  const toolbar=el("div","field-plan-toolbar");
  const matchSelect=el("select","field-plan-match");matchSelect.setAttribute("aria-label","Match plan history");
  const teamsRow=el("div","field-plan-team-row");
  const stationButton=button("Stations",openStationDialog);
  stationButton.setAttribute("aria-label","Assign driver stations");
  const sideToggle=button("Opponents",()=>{
    selectedRobot=selectedRobot<3?3:0;notice="";renderControls();renderOverlay();
  });
  const tools=el("div","field-plan-tools");
  const status=el("p","field-plan-status");status.setAttribute("role","status");
  const stage=el("div","field-plan-stage");
  const overlay=svgNode("svg",{class:"field-plan-overlay",role:"img","aria-label":"Driver stations, alliance and opponent starting positions and drawn paths"});
  const startMode=button("Set start",()=>setMode("start"));
  const drawMode=button("Draw path",()=>setMode("draw"));
  const rotateLeft=button("⟲ 15°",()=>editRobot(r=>rotateRobotHeading(r,-ROBOT_ROTATION_STEP)));
  rotateLeft.setAttribute("aria-label","Rotate robot left 15 degrees");
  const rotateRight=button("⟳ 15°",()=>editRobot(r=>rotateRobotHeading(r,ROBOT_ROTATION_STEP)));
  rotateRight.setAttribute("aria-label","Rotate robot right 15 degrees");
  const headingText=el("span","field-plan-angle");headingText.setAttribute("aria-label","Selected robot heading");
  const undoButton=button("Undo",()=>travel(-1));
  const redoButton=button("Redo",()=>travel(1));
  const clearRobot=button("Clear robot",()=>editRobot(r=>{r.start=null;r.path=[];delete r.heading;}));
  const clearAll=button("Clear plan",()=>{
    if(!historyAllowed()||!plan||!window.confirm("Clear this match’s entire field plan? You can Undo this."))return;
    commit(null);
  });
  function button(text,action){const b=el("button","desk-button",text);b.type="button";b.addEventListener("click",action);return b;}
  tools.append(startMode,drawMode,rotateLeft,rotateRight,headingText,undoButton,redoButton,clearRobot,clearAll);
  toolbar.append(matchSelect,stationButton,sideToggle,teamsRow,tools,status);
  stage.append(image,overlay);panel.append(toolbar,stage,credit);
  let selectedId="",selectedRobot=0,mode="start",view=null,plan=null,field=null,currentField=null;
  let editable=false,disposed=false,generation=0,fingerprint="",history=readJson(FIELD_HISTORY_KEY),saving=false,gesture=null,notice="";
  const teamButtons=COLORS.map((color,i)=>{
    const b=button("",()=>{selectedRobot=i;notice="";renderControls();renderOverlay();});
    b.classList.add("field-plan-team");b.style.setProperty("--robot-color",color);teamsRow.append(b);return b;
  });
  function setMode(next){mode=next;notice="";renderControls();}
  const robotsFor=(value=plan)=>[...(value?.robots||emptyRobots(allianceTeams(view,config.teamNumber))),...(value?.opponents||emptyRobots(opponentTeams(view)))];
  function editPlan(){return clone(plan)||emptyFieldPlan(field,allianceTeams(view,config.teamNumber),view?.alliance);}
  function robotFor(value,index){
    if(index<3)return value.robots[index];
    if(!value.opponents)value.opponents=emptyRobots(opponentTeams(view));
    return value.opponents[index-3];
  }
  function openStationDialog(){
    if(selectedId||!view||!["red","blue"].includes(view.alliance)||panel.querySelector(".field-station-dialog"))return;
    const matchId=view.id,expected=clone(view.stations),own=allianceTeams(view,config.teamNumber),other=opponentTeams(view);
    const dialog=el("dialog","desk-end-dialog field-station-dialog");
    dialog.setAttribute("aria-label","Assign driver stations");
    const choices=el("div","field-station-grid"),fields={red:[],blue:[]};
    for(const color of ["blue","red"]){
      const side=el("div","field-station-side "+color),title=el("strong","",color.toUpperCase()+" alliance");side.append(title);
      const teams=color===view.alliance?own:other;
      for(let i=0;i<3;i++){
        const label=el("label","desk-field"),select=el("select");
        const name=(color==="blue"?"Blue":"Red")+" "+(i+1);
        select.setAttribute("aria-label",name);
        const blank=el("option","","Unassigned");blank.value="";select.append(blank);
        for(const t of [...new Set(teams.filter(Boolean))]){const option=el("option","",t+(t===String(config.teamNumber)?" · Our team":""));option.value=t;select.append(option);}
        select.value=expected?.[color]?.[i]||"";fields[color].push(select);
        label.append(el("span","",name),select);side.append(label);
      }
      choices.append(side);
    }
    const info=el("p","desk-message","Choose the published station order. Do not assume the first station belongs to our team.");info.setAttribute("role","status");
    const dismiss=()=>{if(dialog.open&&typeof dialog.close==="function")dialog.close();dialog.remove();stationButton.focus();};
    const confirm=button("Save stations",()=>{
      const result=saveMatchStations(matchId,expected,{red:fields.red.map(f=>f.value),blue:fields.blue.map(f=>f.value)});
      if(!result.ok){info.textContent=result.message;return;}
      dismiss();notice="Driver stations saved · review Drive checks.";refresh(true);
    });
    confirm.classList.add("primary");
    const actions=el("div","desk-actions");actions.append(confirm,button("Cancel",dismiss));
    dialog.append(el("h3","","Driver stations · "+view.label),choices,info,actions);
    dialog.addEventListener("cancel",e=>{e.preventDefault();dismiss();});
    panel.append(dialog);if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
  }
  const identity=m=>m?JSON.stringify([m.id,m.alliance,allianceTeams(m,config.teamNumber),opponentTeams(m)]):"";
  function persistHistory(next){
    history=next;
    if(history)writeJson(FIELD_HISTORY_KEY,history);else removeKey(FIELD_HISTORY_KEY);
  }
  const historyAllowed=()=>!selectedId&&view&&["drive","all"].includes(loadRole())&&!gesture&&!saving;
  function renderControls(){
    const robots=robotsFor(), labels=robots.map(r=>r.team);
    const historical=Boolean(selectedId);
    const opponentSide=selectedRobot>=3;
    sideToggle.textContent=opponentSide?"Alliance":"Opponents";sideToggle.setAttribute("aria-pressed",String(opponentSide));sideToggle.disabled=!view;
    stationButton.disabled=historical||!view||!["blue","red"].includes(view.alliance);
    stationButton.textContent=view?.stations?"Stations":"Assign stations";
    for(let i=0;i<6;i++){
      teamButtons[i].hidden=(i>=3)!==opponentSide;
      teamButtons[i].textContent=(i===0?"Us":i<3?"Partner "+i:"Opponent "+(i-2))+(labels[i]?" · "+labels[i]:"");
      teamButtons[i].setAttribute("aria-pressed",String(selectedRobot===i));
      teamButtons[i].disabled=!editable;
    }
    startMode.setAttribute("aria-pressed",String(mode==="start"));
    drawMode.setAttribute("aria-pressed",String(mode==="draw"));
    startMode.disabled=drawMode.disabled=clearRobot.disabled=!editable;
    clearAll.disabled=!historyAllowed()||!plan;
    undoButton.disabled=!historyAllowed()||!fieldHistoryStep(history,-1);
    redoButton.disabled=!historyAllowed()||!fieldHistoryStep(history,1);
    const placed=robots[selectedRobot]?.start;
    rotateLeft.disabled=rotateRight.disabled=!editable||!placed;
    headingText.textContent=placed?(robots[selectedRobot].heading||0)+"°":"—";
    overlay.classList.toggle("field-plan-editable",editable);
    const hint=historical?"Saved match plan · read-only":!view?"No upcoming match":!field?"Loading field…":!editable?"Plan uses a different field image or alliance. Clear it to start over.":mode==="start"?"Tap the field to place "+(labels[selectedRobot]||"the selected robot")+".":"Drag on the field to draw "+(labels[selectedRobot]||"the selected robot")+"’s path.";
    status.textContent=notice||hint+(view&&!view.stations&&!historical?" · Station order not assigned":"");
  }
  function positionOverlay(){
    const w=stage.clientWidth,h=stage.clientHeight,iw=image.naturalWidth,ih=image.naturalHeight;
    if(!w||!h||!iw||!ih)return;
    const fit=Math.min(w/iw,h/ih),width=iw*fit,height=ih*fit;
    Object.assign(overlay.style,{left:((w-width)/2)+"px",top:((h-height)/2)+"px",width:width+"px",height:height+"px"});
    overlay.setAttribute("viewBox","0 0 "+width+" "+height);
    renderOverlay();
  }
  function renderOverlay(){
    const box=overlay.getBoundingClientRect();overlay.replaceChildren();
    if(!field||!box.width||!box.height||plan&&field.id!==plan.fieldId)return;
    const coord=p=>[p[0]*box.width/1000,p[1]*box.height/1000];
    const footprint=robotFootprintPixels(field.id,box.width,box.height);
    // Physical station locations are calibrated only on the bundled field.
    for(const anchor of stationAnchors(field.id)){
      const [x,y]=coord([anchor.x,anchor.y]),team=view?.stations?.[anchor.color]?.[anchor.number-1]||"";
      const color=anchor.color==="blue"?"#284b9c":"#9a2437",own=team&&team===String(config.teamNumber);
      const font=Math.max(9,Math.min(14,box.width*.014)),w=Math.max(30,Math.min(60,box.width*.055)),h=font*2.25;
      const g=svgNode("g",{"data-station":anchor.color+anchor.number,transform:"translate("+x+" "+y+")"});
      g.append(svgNode("rect",{x:-w/2,y:-h/2,width:w,height:h,rx:4,fill:color,stroke:own?"#f47721":"#fff","stroke-width":own?2.5:1}));
      const station=svgNode("text",{x:0,y:-2,fill:"#fff","font-size":font*.82,"text-anchor":"middle","font-weight":"700"});
      station.textContent=(anchor.color==="blue"?"B":"R")+anchor.number;g.append(station);
      const name=svgNode("text",{x:0,y:font*.83,fill:"#fff","font-size":font,"text-anchor":"middle","font-weight":"bold"});
      name.textContent=team||"—";g.append(name);const title=svgNode("title",{});title.textContent=anchor.color+" "+anchor.number+": "+(team||"Unassigned");g.append(title);overlay.append(g);
    }
    const robots=robotsFor();
    for(let i=0;i<6;i++){
      const r=robots[i],color=COLORS[i],path=gesture&&gesture.robot===i&&gesture.mode==="draw"?gesture.points:r.path;
      if(path?.length>1){
        const points=path.map(p=>coord(p).join(",")).join(" ");
        overlay.append(svgNode("polyline",{points,fill:"none",stroke:"#171629","stroke-width":7,"stroke-linecap":"round","stroke-linejoin":"round"}),
          svgNode("polyline",{points,fill:"none",stroke:color,"stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round",...(i>=3?{"stroke-dasharray":"9 5"}:{})}));
        const [x,y]=coord(path.at(-1));overlay.append(svgNode("circle",{cx:x,cy:y,r:4,fill:color,stroke:"#171629","stroke-width":1.5}));
      }
      const start=gesture&&gesture.robot===i&&gesture.mode==="start"?gesture.points.at(-1):r.start;
      if(start){
        const [x,y]=coord(start);
        const rect=svgNode("rect",{class:"field-robot-footprint","data-robot-slot":i,"data-robot-side":i>=3?"opposing":"alliance",x:x-footprint.width/2,y:y-footprint.height/2,width:footprint.width,height:footprint.height,fill:color,"fill-opacity":i>=3?.65:.85,stroke:"#171629","stroke-width":Math.min(2.5,footprint.width*.12),...(i>=3?{"stroke-dasharray":"4 2"}:{})});
        const heading=r.heading||0;
        const group=svgNode("g",{class:"field-robot-heading","data-heading":heading,transform:"rotate("+heading+" "+x+" "+y+")"});
        const title=svgNode("title",{});title.textContent=(r.team||"Robot "+(i+1))+" · 24 × 24 in "+(footprint.calibrated?"scaled footprint":"approximate footprint")+" · "+heading+"° from field top";rect.append(title);group.append(rect);
        const frontY=y-footprint.height/2, half=footprint.width*.23;
        group.append(svgNode("path",{class:"field-robot-front",d:"M "+x+" "+(frontY+footprint.height*.05)+" L "+(x-half)+" "+(frontY+footprint.height*.26)+" L "+(x+half)+" "+(frontY+footprint.height*.26)+" Z",fill:"#171629"}));
        overlay.append(group);
        const font=Math.min(14,footprint.height*.5);
        const text=svgNode("text",{x,y:y+font*.48,"text-anchor":"middle",fill:"#171629","font-size":font,"font-weight":"bold"});text.textContent=i>=3?"O"+(i-2):String(i+1);if(i>=3)text.setAttribute("font-size",String(font*.8));overlay.append(text);
        if(r.team){
          const offset=footprint.width/2+5,right=x+offset+48>box.width;
          const tag=svgNode("text",{x:x+(right?-offset:offset),y:Math.max(13,Math.min(box.height-3,y+4)),"text-anchor":right?"end":"start",fill:color,stroke:"#171629","stroke-width":3,"paint-order":"stroke","font-size":12,"font-weight":"bold"});
          tag.textContent=r.team;overlay.append(tag);
        }
      }
    }
  }
  function cancelGesture(){
    if(!gesture)return;
    const pointer=gesture.pointer;gesture=null;
    try{overlay.releasePointerCapture(pointer);}catch{/* pointer already released */}
    panel.classList.remove("field-planning-drawing");renderControls();renderOverlay();
  }
  async function refresh(force=false){
    if(disposed)return;
    const next=getFieldMatchState();
    if(selectedId&&!next.history.some(m=>m.id===selectedId))selectedId="";
    const nextView=selectedId?next.history.find(m=>m.id===selectedId):next.current;
    const nextPlan=nextView?.fieldPlan||null;
    const key=JSON.stringify([next.current?.id,nextView?.id,nextView?.label,nextView?.partners,nextView?.opponents,nextView?.alliance,nextView?.stations,nextPlan,next.history.map(m=>[m.id,m.label])]);
    if(!force&&key===fingerprint)return;
    if(view?.id!==nextView?.id)selectedRobot=0;
    if(!saving&&(view?.id!==nextView?.id||!same(plan,nextPlan))){cancelGesture();notice="";}
    const nextHistory=reconcileFieldHistory(history,identity(next.current),next.current?.fieldPlan);
    if(nextHistory!==history)persistHistory(nextHistory);
    fingerprint=key;view=nextView;plan=nextPlan;editable=false;
    matchSelect.replaceChildren();
    const option=el("option","",next.current?"Current · "+next.current.label:"Current · No upcoming match");option.value="";matchSelect.append(option);
    for(const m of [...next.history].reverse()){const o=el("option","","Saved · "+m.label);o.value=m.id;matchSelect.append(o);}
    matchSelect.value=selectedId;renderControls();renderOverlay();
    const seq=++generation;
    currentField=await getFieldImage();
    if(disposed||seq!==generation)return;
    const actual=plan?await getFieldImageById(plan.fieldId):currentField;
    if(disposed||seq!==generation)return;
    field=actual||currentField;
    const expectedTeams=allianceTeams(view,config.teamNumber);
    const teamsMatch=!plan||(plan.alliance===(view?.alliance||"")&&plan.robots.every((r,i)=>r.team===expectedTeams[i])&&(!plan.opponents||plan.opponents.every((r,i)=>r.team===opponentTeams(view)[i])));
    editable=Boolean(!selectedId&&view&&actual&&teamsMatch&&["drive","all"].includes(loadRole()));
    if(plan&&!actual)notice="Saved field image unavailable on this tablet. Import the matching image to view the sketch.";
    else if(!selectedId&&plan&&!teamsMatch)notice="Alliance teams changed. Clear the current plan and redraw for this alliance.";
    label.textContent=(view?.label?view.label+" · ":"")+(view?.alliance?view.alliance.toUpperCase()+" · ":"")+(plan?.fieldTitle||field.title);
    credit.textContent=field.credit+" · 24 × 24 in robot footprints"+(robotFootprintPixels(field.id,1,1).calibrated?"":" (custom image scale approximate; station positions not calibrated"+(view?.stations?" · B1–3 "+view.stations.blue.map(t=>t||"—").join(", ")+" · R1–3 "+view.stations.red.map(t=>t||"—").join(", "):"")+")");
    if(image.getAttribute("src")!==field.src)image.src=field.src;
    renderControls();positionOverlay();
  }
  function commit(value,{travelTo=null}={}){
    if(!view||selectedId)return;
    const normalized=normalizeFieldPlan(value);
    const before=clone(plan),historyIndex=history?.index??0;
    if(same(before,normalized))return;
    // Ignore synchronous local storage events while saving; refresh once
    // when durable, so a pointer-up never overwrites a newer match.
    saving=true;
    const result=saveMatchFieldPlan(view.id,before,normalized||null);
    if(result.ok){
      persistHistory(travelTo||recordFieldHistory(reconcileFieldHistory(history,identity(view),before),normalized));
      notice=travelTo?(travelTo.index<historyIndex?"Undo":"Redo")+" saved · review Drive checks.":normalized?"Plan saved · review starting position and auton checks.":"Plan cleared · Undo to recover it.";
      plan=normalized||null;
    }else{notice=result.message;}
    saving=false;refresh(true);
  }
  function editRobot(fn){
    if(!editable||!field)return;
    const value=editPlan();
    fn(robotFor(value,selectedRobot));commit(value);
  }
  function travel(direction){
    if(!historyAllowed())return;
    const target=fieldHistoryStep(history,direction);
    if(target)commit(target.snapshots[target.index],{travelTo:target});
  }
  matchSelect.addEventListener("change",()=>{selectedId=matchSelect.value;matchSelect.blur();notice="";refresh(true);});
  overlay.addEventListener("pointerdown",event=>{
    if(!editable||gesture||event.button>0||event.target.closest("[data-station]"))return;
    const p=quantizePoint(event.clientX,event.clientY,overlay.getBoundingClientRect());if(!p)return;
    event.preventDefault();notice="";gesture={pointer:event.pointerId,mode,robot:selectedRobot,id:view.id,expected:clone(plan),points:[p]};
    panel.classList.add("field-planning-drawing");
    overlay.setPointerCapture(event.pointerId);renderControls();renderOverlay();
  });
  overlay.addEventListener("pointermove",event=>{
    if(!gesture||gesture.pointer!==event.pointerId)return;
    const p=quantizePoint(event.clientX,event.clientY,overlay.getBoundingClientRect());if(!p)return;
    if(gesture.mode==="start")gesture.points=[p];
    else{
      const previous=gesture.points.at(-1);
      if(Math.hypot(previous[0]-p[0],previous[1]-p[1])>=3)gesture.points.push(p);
      if(gesture.points.length>600)gesture.points=reducePath(gesture.points,240);
    }
    renderOverlay();
  });
  overlay.addEventListener("pointerup",event=>{
    if(!gesture||gesture.pointer!==event.pointerId)return;
    const drawn=gesture,p=quantizePoint(event.clientX,event.clientY,overlay.getBoundingClientRect());
    cancelGesture();
    if(!editable||drawn.id!==view?.id||!same(drawn.expected,plan))return;
    if(p){if(drawn.mode==="start")drawn.points=[p];else drawn.points.push(p);}
    const next=editPlan();
    const robot=robotFor(next,drawn.robot);
    if(drawn.mode==="start")robot.start=drawn.points.at(-1);
    else {const path=reducePath(drawn.points,drawn.robot>=3?OPPONENT_PATH_POINTS:FIELD_PLAN_POINTS);if(path.length<2)return;robot.path=path;}
    commit(next);
  });
  overlay.addEventListener("pointercancel",cancelGesture);
  overlay.addEventListener("lostpointercapture",cancelGesture);
  image.addEventListener("load",positionOverlay);
  const resize=new window.ResizeObserver(positionOverlay);resize.observe(stage);
  const records=e=>{if(e.detail===EVENT_DESK_KEY&&!saving)refresh();};
  window.addEventListener(PIT_RECORDS_EVENT,records);
  refresh(true);
  return ()=>{disposed=true;cancelGesture();resize.disconnect();window.removeEventListener(PIT_RECORDS_EVENT,records);image.removeEventListener("load",positionOverlay);};
}
