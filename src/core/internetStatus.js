// SPDX-License-Identifier: GPL-3.0-only
// Android validation only. Never send a probe or conflate this with Bluetooth.
const labels={online:"Internet: connected",offline:"Internet: offline",unvalidated:"Internet: connected to network, no internet verified",unknown:"Internet: not verified"};
const normalize=s=>Object.hasOwn(labels,s)?s:"unknown";
let state=normalize(globalThis.window?.JiggaInternetNativeState);
export const internetState=()=>state;
export const internetLabel=()=>labels[state];
export function paintInternetStatus(root=document){
 for(const e of root.querySelectorAll("[data-internet-status]")){
  e.textContent=labels[state];e.dataset.internetState=state;
 }
}
export function makeInternetStatus(){
 const e=document.createElement("p");e.className="internet-status";e.dataset.internetStatus="";e.dataset.internetState=state;e.textContent=labels[state];return e;
}
export function updateInternetStatus(value){
 const next=normalize(value);state=next;
 if(typeof document!=="undefined")paintInternetStatus();
}
if(typeof window!=="undefined")window.JiggaInternetStatus=updateInternetStatus;
export function internetImportProblem(){
 if(state==="offline")return "No internet connection. Turn on Wi-Fi or another internet connection and try again. Offline pit functions still work.";
 if(state==="unvalidated")return "Network connected, but Android has not verified internet access. Check Wi-Fi/internet and try again.";
 return "";
}
export function tbaHttpProblem(code){
 if(code===401||code===403)return "TBA rejected the request (HTTP "+code+"). Check the saved read API key and network access.";
 if(code===404)return "TBA event or team data not found (HTTP 404). Check the event code and team number.";
 if(code===429)return "TBA rate limit reached (HTTP 429). Wait a moment and retry.";
 if(code>=500)return "TBA service unavailable (HTTP "+code+"). Try again later.";
 return "TBA request failed (HTTP "+code+").";
}
