// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
// Mounted cards refresh synchronously after a committed peer transaction.
// No full layout render; a disconnected/replaced card is never called.
const mounted = new Map();
export function registerPitRefresh(element, refresh){
  mounted.set(element, refresh);
  return () => { if(mounted.get(element)===refresh)mounted.delete(element); };
}
export function refreshCommittedPitData(changes){
  for(const [element, refresh] of mounted){
    if(!element.isConnected){mounted.delete(element);continue;}
    refresh(changes);
  }
}
