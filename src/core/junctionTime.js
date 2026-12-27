// SPDX-License-Identifier: GPL-3.0-only
// App-only clock. A native trusted-origin message conveys Junction UTC;
// performance.now keeps it independent of subsequent Android wall-clock changes.
let anchor=null;
const STALE_MS=120000;
export function setAppClock(sample, monotonic=performance.now()) {
  const source=sample?.source;
  if (source==="local" || source==="junction" || source==="waiting") {
    anchor={source,monotonic};return true;
  }
  if(source!=="conduit"||!Number.isSafeInteger(sample.epoch)||sample.epoch<946684800000||
      sample.epoch>4102444800000||!Number.isFinite(sample.age)||sample.age<0)return false;
  anchor={source,epoch:sample.epoch,age:sample.age,monotonic};return true;
}
export function appNowMs(wall=Date.now(),monotonic=performance.now()) {
  return anchor?.source==="conduit"?anchor.epoch+Math.max(0,Math.floor(monotonic-anchor.monotonic)):wall;
}
export function appNow(){return new Date(appNowMs());}
export function clockSource(monotonic=performance.now()) {
  if(anchor?.source==="conduit")return anchor.age+Math.max(0,monotonic-anchor.monotonic)>STALE_MS?"CJ hold":"CJ";
  if(anchor?.source==="junction")return "CJ";
  if(anchor?.source==="waiting")return "Local";
  return "";
}

export const isJunctionTablet=()=>anchor?.source==="junction";
