// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Offline, human strategy sketches: not trajectories or robot control.
import { loadRole } from "../core/pitRoles.js";
import { config } from "../../config.js";
import { getFieldImage, getFieldImageById } from "../data/fieldImage.js";
import { allianceTeams,emptyFieldPlan,normalizeFieldPlan,quantizePoint,reducePath,robotFootprintPixels,rotateRobotHeading,ROBOT_ROTATION_STEP } from "../data/fieldPlan.js";
import { getFieldMatchState,saveMatchFieldPlan } from "../cards/builtin/eventDeskCard.js";
import { PIT_RECORDS_EVENT } from "../core/storage.js";
import { EVENT_DESK_KEY } from "../data/batteryWorkflow.js";
const COLORS=["#ff9f38","#5ce2ff","#f6ff76"];
const same=(a,b)=>JSON.stringify(a||null)===JSON.stringify(b||null);
const clone=v=>v?structuredClone(v):null;
const svgNS="http://www.w3.org/2000/svg";
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function svgNode(tag,attrs){const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}

export function mountFieldPlanner(panel,label,image,credit){
  const toolbar=el("div","field-plan-toolbar");
  const matchSelect=el("select","field-plan-match");matchSelect.setAttribute("aria-label","Match plan history");
  const teamsRow=el("div","field-plan-team-row");
  const tools=el("div","field-plan-tools");
  const status=el("p","field-plan-status");status.setAttribute("role","status");
  const stage=el("div","field-plan-stage");
  const overlay=svgNode("svg",{class:"field-plan-overlay",role:"img","aria-label":"Alliance starting positions and drawn paths"});
  const startMode=button("Set start",()=>setMode("start"));
  const drawMode=button("Draw path",()=>setMode("draw"));
  const rotateLeft=button("⟲ 15°",()=>editRobot(r=>rotateRobotHeading(r,-ROBOT_ROTATION_STEP)));
  rotateLeft.setAttribute("aria-label","Rotate robot left 15 degrees");
  const rotateRight=button("⟳ 15°",()=>editRobot(r=>rotateRobotHeading(r,ROBOT_ROTATION_STEP)));
  rotateRight.setAttribute("aria-label","Rotate robot right 15 degrees");
  const headingText=el("span","field-plan-angle");headingText.setAttribute("aria-label","Selected robot heading");
  const undoButton=button("Undo",undo);
  const clearRobot=button("Clear robot",()=>editRobot(r=>{r.start=null;r.path=[];delete r.heading;}));
  const clearAll=button("Clear plan",()=>{
    if(selectedId||!view||!plan||!window.confirm("Clear this match’s entire field plan?"))return;
    commit(null);
  });
  function button(text,action){const b=el("button","desk-button",text);b.type="button";b.addEventListener("click",action);return b;}
  tools.append(startMode,drawMode,rotateLeft,rotateRight,headingText,undoButton,clearRobot,clearAll);
  toolbar.append(matchSelect,teamsRow,tools,status);
  stage.append(image,overlay);panel.append(toolbar,stage,credit);
  let selectedId="",selectedRobot=0,mode="start",view=null,plan=null,field=null,currentField=null;
  let editable=false,disposed=false,generation=0,fingerprint="",undoStack=[],saving=false,gesture=null,notice="";
  const teamButtons=COLORS.map((color,i)=>{
    const b=button("",()=>{selectedRobot=i;notice="";renderControls();renderOverlay();});
    b.classList.add("field-plan-team");b.style.setProperty("--robot-color",color);teamsRow.append(b);return b;
  });
  function setMode(next){mode=next;notice="";renderControls();}
  function renderControls(){
    const labels=plan?.robots.map(r=>r.team)||allianceTeams(view,config.teamNumber);
    const historical=Boolean(selectedId);
    for(let i=0;i<3;i++){
      teamButtons[i].textContent=(i===0?"Us":("Partner "+i))+(labels[i]?" · "+labels[i]:"");
      teamButtons[i].setAttribute("aria-pressed",String(selectedRobot===i));
      teamButtons[i].disabled=!editable;
    }
    startMode.setAttribute("aria-pressed",String(mode==="start"));
    drawMode.setAttribute("aria-pressed",String(mode==="draw"));
    startMode.disabled=drawMode.disabled=clearRobot.disabled=!editable;
    clearAll.disabled=historical||!view||!plan;
    undoButton.disabled=!editable||!undoStack.length;
    const placed=plan?.robots[selectedRobot]?.start;
    rotateLeft.disabled=rotateRight.disabled=!editable||!placed;
    headingText.textContent=placed?(plan.robots[selectedRobot].heading||0)+"°":"—";
    overlay.classList.toggle("field-plan-editable",editable);
    const hint=historical?"Saved match plan · read-only":!view?"No upcoming match":!field?"Loading field…":!editable?"Plan uses a different field image or alliance. Clear it to start over.":mode==="start"?"Tap the field to place "+(labels[selectedRobot]||"the selected robot")+".":"Drag on the field to draw "+(labels[selectedRobot]||"the selected robot")+"’s path.";
    status.textContent=notice||hint;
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
    const robots=plan?.robots||emptyFieldPlan(field,allianceTeams(view,config.teamNumber),view?.alliance).robots;
    for(let i=0;i<3;i++){
      const r=robots[i],color=COLORS[i],path=gesture&&gesture.robot===i&&gesture.mode==="draw"?gesture.points:r.path;
      if(path?.length>1){
        const points=path.map(p=>coord(p).join(",")).join(" ");
        overlay.append(svgNode("polyline",{points,fill:"none",stroke:"#171629","stroke-width":7,"stroke-linecap":"round","stroke-linejoin":"round"}),
          svgNode("polyline",{points,fill:"none",stroke:color,"stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round"}));
        const [x,y]=coord(path.at(-1));overlay.append(svgNode("circle",{cx:x,cy:y,r:4,fill:color,stroke:"#171629","stroke-width":1.5}));
      }
      const start=gesture&&gesture.robot===i&&gesture.mode==="start"?gesture.points.at(-1):r.start;
      if(start){
        const [x,y]=coord(start);
        const rect=svgNode("rect",{class:"field-robot-footprint","data-robot-slot":i,x:x-footprint.width/2,y:y-footprint.height/2,width:footprint.width,height:footprint.height,fill:color,"fill-opacity":.85,stroke:"#171629","stroke-width":Math.min(2.5,footprint.width*.12)});
        const heading=r.heading||0;
        const group=svgNode("g",{class:"field-robot-heading","data-heading":heading,transform:"rotate("+heading+" "+x+" "+y+")"});
        const title=svgNode("title",{});title.textContent=(r.team||"Robot "+(i+1))+" · 24 × 24 in "+(footprint.calibrated?"scaled footprint":"approximate footprint")+" · "+heading+"° from field top";rect.append(title);group.append(rect);
        const frontY=y-footprint.height/2, half=footprint.width*.23;
        group.append(svgNode("path",{class:"field-robot-front",d:"M "+x+" "+(frontY+footprint.height*.05)+" L "+(x-half)+" "+(frontY+footprint.height*.26)+" L "+(x+half)+" "+(frontY+footprint.height*.26)+" Z",fill:"#171629"}));
        overlay.append(group);
        const font=Math.min(14,footprint.height*.5);
        const text=svgNode("text",{x,y:y+font*.48,"text-anchor":"middle",fill:"#171629","font-size":font,"font-weight":"bold"});text.textContent=String(i+1);overlay.append(text);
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
    panel.classList.remove("field-planning-drawing");renderOverlay();
  }
  async function refresh(force=false){
    if(disposed)return;
    const next=getFieldMatchState();
    if(selectedId&&!next.history.some(m=>m.id===selectedId))selectedId="";
    const nextView=selectedId?next.history.find(m=>m.id===selectedId):next.current;
    const nextPlan=nextView?.fieldPlan||null;
    const key=JSON.stringify([next.current?.id,nextView?.id,nextView?.label,nextView?.partners,nextView?.alliance,nextPlan,next.history.map(m=>[m.id,m.label])]);
    if(!force&&key===fingerprint)return;
    if(!saving&&(view?.id!==nextView?.id||!same(plan,nextPlan))){cancelGesture();undoStack=[];notice="";}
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
    const teamsMatch=!plan||(plan.alliance===(view?.alliance||"")&&plan.robots.every((r,i)=>r.team===expectedTeams[i]));
    editable=Boolean(!selectedId&&view&&actual&&teamsMatch&&["drive","all"].includes(loadRole()));
    if(plan&&!actual)notice="Saved field image unavailable on this tablet. Import the matching image to view the sketch.";
    else if(!selectedId&&plan&&!teamsMatch)notice="Alliance teams changed. Clear the current plan and redraw for this alliance.";
    label.textContent=(view?.label?view.label+" · ":"")+(view?.alliance?view.alliance.toUpperCase()+" · ":"")+(plan?.fieldTitle||field.title);
    credit.textContent=field.credit+" · 24 × 24 in robot footprints"+(robotFootprintPixels(field.id,1,1).calibrated?"":" (custom image scale approximate)");
    if(image.getAttribute("src")!==field.src)image.src=field.src;
    renderControls();positionOverlay();
  }
  function commit(value,{fromUndo=false}={}){
    if(!view||selectedId)return;
    const normalized=normalizeFieldPlan(value);
    const before=clone(plan);
    if(same(before,normalized))return;
    // Ignore synchronous local storage events while saving; refresh once
    // when durable, so a pointer-up never overwrites a newer match.
    saving=true;
    const result=saveMatchFieldPlan(view.id,before,normalized||null);
    if(result.ok){
      if(!fromUndo){undoStack.push(before);if(undoStack.length>12)undoStack.shift();}
      notice=normalized?"Plan saved · review starting position and auton checks.":"Plan cleared · ready for a new sketch.";
      plan=normalized||null;
    }else{notice=result.message;undoStack=[];}
    refresh(true);saving=false;
  }
  function editRobot(fn){
    if(!editable||!field)return;
    const value=clone(plan)||emptyFieldPlan(field,allianceTeams(view,config.teamNumber),view?.alliance);
    fn(value.robots[selectedRobot]);commit(value);
  }
  function undo(){
    if(!editable||!undoStack.length)return;
    const before=undoStack.pop();commit(before,{fromUndo:true});
  }
  matchSelect.addEventListener("change",()=>{selectedId=matchSelect.value;matchSelect.blur();notice="";undoStack=[];refresh(true);});
  overlay.addEventListener("pointerdown",event=>{
    if(!editable||gesture||event.button>0)return;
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
    const next=clone(plan)||emptyFieldPlan(field,allianceTeams(view,config.teamNumber),view?.alliance);
    const robot=next.robots[drawn.robot];
    if(drawn.mode==="start")robot.start=drawn.points.at(-1);
    else {const path=reducePath(drawn.points);if(path.length<2)return;robot.path=path;}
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
