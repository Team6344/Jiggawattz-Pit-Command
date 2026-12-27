// SPDX-License-Identifier: GPL-3.0-only
// Local appearance only; never synchronize this preference with pit records.
import { readString, writeString } from "../core/storage.js";

const KEY = "pitCommand.touchSize.v1";
let nativePort = null;
let fullscreen=false;
let roleStatus="idle";
export function setNativeRoleStatus(value){
  const next=["pending","signed","idle"].includes(value)?value:"idle";
  if(roleStatus===next&&document.documentElement.dataset.roleSignoff===next)return;
  roleStatus=next;
  document.documentElement.dataset.roleSignoff=roleStatus;
  try{nativePort?.postMessage("signoff:"+roleStatus);}catch{/* native display optional */}
}
export function wakeNativeSync(){
  try{nativePort?.postMessage("records:changed");}catch{/* periodic fallback remains */}
}
export function setNativeFullscreen(value){
  fullscreen=Boolean(value);
  try{nativePort?.postMessage(fullscreen?"fullscreen:on":"fullscreen:off");}catch{/* native layout is optional */}
}
const OPTIONS = new Set(["standard", "large", "extra-large"]);

export function normalizeTouchSize(value) {
  return OPTIONS.has(value) ? value : "standard";
}

function applyTouchSize(value) {
  const size = normalizeTouchSize(value);
  document.documentElement.dataset.touchSize = size;
  try { nativePort?.postMessage(size); } catch { /* Native layout is optional. */ }
  return size;
}

export function loadTouchSize() {
  return applyTouchSize(readString(KEY));
}

export function saveTouchSize(value) {
  const size = applyTouchSize(value);
  writeString(KEY, size);
  return size;
}

// Android transfers a message port only to its bundled page. This channel
// accepts UI presentation hints and a local-record-change wake hint only.
if (window.location.hostname === "appassets.androidplatform.net") {
  window.addEventListener("message", (event) => {
    if (event.data !== "jiggagrid:touch-size" || event.ports.length !== 1) return;
    if (event.source && event.source !== window) return;
    nativePort?.close();
    nativePort = event.ports[0];
    document.documentElement.dataset.nativeSignoffBorder="true";
    nativePort.postMessage(normalizeTouchSize(document.documentElement.dataset.touchSize));
    nativePort.postMessage(fullscreen?"fullscreen:on":"fullscreen:off");
    nativePort.postMessage("signoff:"+roleStatus);
    wakeNativeSync();
  });
}
