// SPDX-License-Identifier: GPL-3.0-only
import {beforeEach,afterEach,it,expect} from "vitest";
import {saveRole} from "../src/core/pitRoles.js";
import {createEventDeskCard,installBackupApi,setCurrentMatchTask,getCurrentMatchTasks} from "../src/cards/builtin/eventDeskCard.js";
import {createPitNotesCard} from "../src/cards/builtin/pitNotesCard.js";
import {writeJson} from "../src/core/storage.js";
import {EVENT_DESK_KEY} from "../src/data/batteryWorkflow.js";
let top,bottom;
beforeEach(()=>{
  localStorage.clear();document.body.replaceChildren();
  writeJson(EVENT_DESK_KEY,{matches:[{id:"q1",label:"Q1"},{id:"q2",label:"Q2"}]});
  top=document.createElement("div");bottom=document.createElement("div");
  document.body.append(top,bottom);
  saveRole("mechanical");installBackupApi();createEventDeskCard().render(top);
  createPitNotesCard().render(bottom,{}, {getCardSettings:()=>({})});
});
afterEach(()=>{top.remove();bottom.remove();});
const lower=()=>[...bottom.querySelectorAll(".match-task-checkbox")];
const labels=()=>lower().map(el=>el.closest("label").textContent);
const count=()=>top.querySelector(".desk-check-count").textContent;
it("keeps five shared checks in Event Desk and renders role-specific permanent tasks below",()=>{
  expect(top.querySelectorAll(".desk-checkbox")).toHaveLength(5);
  expect(top.textContent).not.toContain("Bumper Color Checked");
  expect(labels()).toEqual(["Bumper Color Checked","Guarding Checked"]);
  lower()[0].click();lower()[1].click();
  expect(count()).toBe("2 / 11 complete");
  expect(window.PitCommandBackup().event.matches[0].checks.slice(7,9)).toEqual([true,true]);
  saveRole("controls");expect(labels()).toEqual(["Drive test","Programming changes"]);
  expect(lower().every(el=>!el.checked)).toBe(true);
  lower()[0].click();expect(count()).toBe("3 / 11 complete");
  saveRole("drive");expect(labels()).toEqual(["Starting position","Auton Selected"]);
  const preview=bottom.querySelector(".crew-field-preview");
  lower()[0].click();expect(count()).toBe("4 / 11 complete");
  expect(bottom.querySelector(".crew-field-preview")).toBe(preview);
  saveRole("electrical");expect(lower()).toHaveLength(0);
});
it("rejects stale match ID and unauthorized task, and resets the lower pane when next match arrives",()=>{
  expect(setCurrentMatchTask("q1",5,true)).toBe(false);
  lower()[0].click();
  const saved=window.PitCommandBackup().event;saved.matches[0].finished=true;
  writeJson(EVENT_DESK_KEY,saved);
  expect(bottom.querySelector(".pit-match-task-heading").textContent).toContain("Q2");
  expect(lower().every(el=>!el.checked)).toBe(true);
  expect(setCurrentMatchTask("q1",7,true)).toBe(false);
  expect(window.PitCommandBackup().event.matches[0].checks[7]).toBe(true);
  expect(window.PitCommandBackup().event.matches[1].checks[7]).toBe(false);
});
it("Admin can access the matching tasks on each lower tab",()=>{
  saveRole("all");
  const choose=section=>bottom.querySelector(`[data-action="tab"][data-section="${section}"]`).click();
  choose("tasks");expect(labels()).toEqual(["Bumper Color Checked","Guarding Checked"]);
  choose("checkins");expect(labels()).toEqual(["Drive test","Programming changes"]);
  choose("field");expect(labels()).toEqual(["Starting position","Auton Selected"]);
  choose("batteries");expect(lower()).toHaveLength(0);
  expect(getCurrentMatchTasks("batteries")).toBeNull();
});
