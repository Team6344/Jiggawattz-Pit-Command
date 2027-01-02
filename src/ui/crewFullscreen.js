// SPDX-License-Identifier: GPL-3.0-only. Team 6344.
// Local UI only. Field/CAD views stay mounted through sync; session state also survives recovery reloads.
import { mountFieldPlanner } from "./fieldPlanner.js";
import { getFieldImage, DEFAULT_FIELD, saveFieldImage, resetFieldImage } from "../data/fieldImage.js";
import { loadRole, ROLE_EVENT } from "../core/pitRoles.js";
import { isJunctionTablet, JUNCTION_ROLE_EVENT } from "../core/junctionTime.js";
import {mountBatteryHealth} from "./batteryHealthPanel.js";
import {canViewBatteryHealth} from "../data/batteryHealth.js";
import {mountInventoryPanel} from "./inventoryPanel.js";
import {canViewInventory} from "../data/inventory.js";
import { mountScoutingPanel } from "./scoutingPanel.js";
import { createRobotViewerCard } from "../cards/builtin/robotViewerCard.js";
import { setNativeFullscreen } from "../app/touchSize.js";
const KEY="jiggagrid.fullscreenPanel";
let active=null,priorFocus=null;
const canField=()=>["drive","all"].includes(loadRole());
const canRobot=()=>["mechanical","all"].includes(loadRole());
export const canViewScouting=()=>canField()&&isJunctionTablet();
function remember(kind){try{if(kind)sessionStorage.setItem(KEY,kind);else sessionStorage.removeItem(KEY);}catch{/* private mode */}}
function imageElement(className){const image=document.createElement("img");image.className=className;image.alt="Top-down competition game field";image.src=DEFAULT_FIELD.src;return image;}
function element(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node;}
export function closeCrewFullscreen(){
  if(!active)return false;
  active._dispose?.();active.remove();active=null;remember("");setNativeFullscreen(false);
  for(const id of ["header","container","nextMatchBanner"])document.getElementById(id)?.removeAttribute("inert");
  if(priorFocus?.isConnected)priorFocus.focus();priorFocus=null;return true;
}
function openPanel(kind,title){
  if(active)closeCrewFullscreen();
  priorFocus=document.activeElement;
  const panel=element("section","crew-fullscreen crew-fullscreen-"+kind);panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label",title);
  const top=element("div","crew-fullscreen-top"),back=element("button","desk-button primary","← Back");back.type="button";back.setAttribute("aria-label","Back");back.addEventListener("click",closeCrewFullscreen);
  const label=element("h2","crew-fullscreen-title",title);top.append(back,label);panel.append(top);
  for(const id of ["header","container","nextMatchBanner"])document.getElementById(id)?.setAttribute("inert","");
  document.body.append(panel);active=panel;remember(kind==="scouting"?"":kind);setNativeFullscreen(true);back.focus();return {panel,label};
}
export function openFieldFullscreen(){
  if(!canField())return false;
  const {panel,label}=openPanel("field",DEFAULT_FIELD.title),image=imageElement("crew-fullscreen-image");
  const credit=element("p","crew-field-credit",DEFAULT_FIELD.credit);
  panel._dispose=mountFieldPlanner(panel,label,image,credit);return true;
}
export function openScoutingFullscreen({getDesk,config}){
  if(!canViewScouting())return false;
  const {panel}=openPanel("scouting","Match scouting");
  panel._dispose=mountScoutingPanel(panel,{getDesk,config,canAccess:canViewScouting});
  return true;
}
export function openBatteryHealthFullscreen(){
  if(!canViewBatteryHealth())return false;
  const {panel}=openPanel("battery-health","Battery Health");
  panel._dispose=mountBatteryHealth(panel);return true;
}
export function openInventoryFullscreen(){
  if(!canViewInventory())return false;
  const {panel}=openPanel("inventory","Pit Inventory");
  panel._dispose=mountInventoryPanel(panel);return true;
}
export function openRobotFullscreen(partId){
  if(!canRobot())return false;
  const {panel}=openPanel("robot","3D Robot Viewer");
  const container=element("div","crew-robot-container");panel.append(container);
  createRobotViewerCard().render(container);
  if(partId){
    const frame=container.querySelector("iframe");
    frame?.addEventListener("load",()=>container._robotViewer?.post({type:"focus-part",partId}),{once:true});
  }
  return true;
}
export function installCrewFullscreen(){
  window.PitCommandCloseFullscreen=closeCrewFullscreen;
  window.addEventListener("keydown",e=>{if(e.key==="Escape"&&active){e.preventDefault();closeCrewFullscreen();}});
  window.addEventListener(ROLE_EVENT,()=>{if(active&&((active.classList.contains("crew-fullscreen-field")&&!canField())||(active.classList.contains("crew-fullscreen-robot")&&!canRobot())||(active.classList.contains("crew-fullscreen-scouting")&&!canViewScouting())||(active.classList.contains("crew-fullscreen-inventory")&&!canViewInventory())||(active.classList.contains("crew-fullscreen-battery-health")&&!canViewBatteryHealth())))closeCrewFullscreen();});
  window.addEventListener(JUNCTION_ROLE_EVENT,()=>{if(active?.classList.contains("crew-fullscreen-scouting")&&!canViewScouting())closeCrewFullscreen();});
  let prior="";try{prior=sessionStorage.getItem(KEY)||"";}catch{/* private mode */}
  if(prior==="field"&&canField())openFieldFullscreen();
  else if(prior==="robot"&&canRobot())openRobotFullscreen();
  else if(prior==="inventory"&&canViewInventory())openInventoryFullscreen();
  else if(prior==="battery-health"&&canViewBatteryHealth())openBatteryHealthFullscreen();
  else remember("");
}
export function renderFieldPreview(body){
  const button=element("button","crew-field-preview");button.type="button";button.setAttribute("aria-label","Open game field full screen");button.addEventListener("click",openFieldFullscreen);
  const image=imageElement("crew-field-thumbnail"),label=element("strong","crew-field-title",DEFAULT_FIELD.title),hint=element("span","crew-field-hint","Tap to plan alliance starting positions and paths");
  button.append(image,label,hint);
  const credit=element("p","crew-field-credit",DEFAULT_FIELD.credit),status=element("p","desk-message");
  status.setAttribute("role","status");body.replaceChildren(button,credit,status);
  const show=field=>{if(button.isConnected){image.src=field.src;label.textContent=field.title;credit.textContent=field.credit;}};
  getFieldImage().then(show);
  if(loadRole()==="all"){
    const controls=element("div","desk-actions"),file=element("input");file.type="file";file.accept="image/png,image/jpeg,image/webp";file.hidden=true;
    const choose=element("button","desk-button","Import field image");choose.type="button";choose.addEventListener("click",()=>{if(loadRole()==="all")file.click();});
    const reset=element("button","desk-button","Use bundled field");reset.type="button";reset.addEventListener("click",async()=>{if(loadRole()!=="all")return;try{show(await resetFieldImage());status.textContent="Bundled field restored.";}catch(err){status.textContent=err.message;}});
    file.addEventListener("change",async()=>{if(loadRole()!=="all"||!file.files?.[0])return;try{show(await saveFieldImage(file.files[0]));status.textContent="Field image saved locally.";}catch(err){status.textContent=err.message;}finally{file.value="";}});
    controls.append(choose,reset,file);body.append(controls);
  }
}
