// Regression: removing an unrelated dialog must never remove the dashboard
// or notification mount, and startup must actually render both pit cards.
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
it("loads the actual entry point with the complete HTML and draws the offline pit dashboard", async () => {
  localStorage.clear();
  const page = new DOMParser().parseFromString(readFileSync("index.html","utf8"),"text/html");
  document.body.innerHTML=page.body.innerHTML;
  expect(document.querySelectorAll("#container")).toHaveLength(1);
  expect(document.querySelectorAll("#errorcontainer")).toHaveLength(1);
  localStorage.setItem("team6344-event-desk-v1",JSON.stringify({matches:[{id:"q1",label:"Q1"}]}));
  const listeners=vi.spyOn(window,"addEventListener");
  await import("../src/main.js");
  if(document.readyState==="loading")document.dispatchEvent(new Event("DOMContentLoaded"));
  await vi.waitFor(()=>{
    expect(document.querySelector(".event-desk .desk-checkbox")).not.toBeNull();
    expect(document.querySelector(".pit-notes .pit-notes-tabs")).not.toBeNull();
    // The actual startup also runs two IndexedDB reads asynchronously. Wait
    // for the offline report and polling initialization before jsdom teardown.
    expect(document.querySelectorAll("#offlineReady li")).toHaveLength(3);
    expect(listeners.mock.calls.filter(([type])=>type==="online").length).toBeGreaterThanOrEqual(4);
  });
  const {getData,stopPolling}=await import("../src/app/polling.js");
  await getData();
  stopPolling();
  listeners.mockRestore();
});
