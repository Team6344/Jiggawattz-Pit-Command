// Pit Notes: robot tasks, batteries, parts and the check-in list in a single card.
// The sections shown, the default section and a few display options are card settings.

import {
  addItem,
  availableBatteries,
  registerBatteries,
  markRosterCharged,
  batteryReadingContext,
  saveBatteryReadings,
  assignBatteryToMatch,
  releaseUnusedBattery,
  returnMatchBattery,
  renameBattery,
  BATTERY_STATUSES,
  isLowStock,
  loadNotes,
  NOTES_EVENT,
  removeItem,
  sectionCounts,
  TASK_STATUSES,
  updateItem,
} from "../../data/pitNotes.js";
import { getCurrentMatchTasks,setCurrentMatchTask } from "./eventDeskCard.js";
import { registerPitRefresh } from "../../core/pitRefresh.js";
import { loadRole, ROLE_EVENT, canEditBattery, roleSections } from "../../core/pitRoles.js";
import { findRobotPart, getRobotParts, ROBOT_PARTS_EVENT } from "../../data/robotParts.js";
import { icon } from "../../lib/icons.js";
import { escapeHtml as esc } from "../../lib/html.js";
import { readString, writeString, PIT_RECORDS_EVENT } from "../../core/storage.js";
import { EVENT_DESK_KEY, BATTERY_MATCH_EVENT, outstandingBatteryAssignments, batteryUseCount, matchBatteryLogs, normalizeBatteryLog } from "../../data/batteryWorkflow.js";
import { downloadBatteryCsv } from "../../data/batteryCsv.js";
import { installVoltageInputGuard } from "../../ui/voltageInput.js";
import { renderEmptyInfo } from "../../ui/emptyState.js";

import { renderFieldPreview, openRobotFullscreen } from "../../ui/crewFullscreen.js";
export { FOCUS_PART_EVENT } from "../../data/robotParts.js";

const SECTION_META = {
  tasks: { label: "Robot", title: "Robot Health", icon: "tool", add: "＋ Task", empty: { title: "No robot tasks yet", body: "Tap ＋ Task to log a repair, or select a part in the 3D viewer and add one there." } },
  batteries: { label: "Batteries", title: "Batteries", icon: "battery", add: "Manage roster", empty: { title: "No batteries registered", body: "Manage roster to enter each battery name once, then select batteries to update their status." } },
  parts: { label: "Parts", title: "Parts Inventory", icon: "package", add: "＋ Part", empty: { title: "No spare parts tracked", body: "Add parts with a minimum stock level to keep track of low stock." } },
  checkins: { label: "Programming Changes", title: "Programming Changes", icon: "checklist", add: "＋ Change", empty: { title: "No programming changes", body: "Log code updates, configuration changes and verification tasks here." } },
  field: {label:"Field",title:"Game field",icon:"target",add:""},
};
const SHOW_KEYS = { tasks: "showTasks", batteries: "showBatteries", parts: "showParts", checkins: "showCheckins" };

const TASK_STATUS_UI = {
  pending: { label: "Pending", cls: "chip-warn" },
  "in-progress": { label: "In Progress", cls: "chip-info" },
  completed: { label: "Done", cls: "chip-ok" },
};
const BATTERY_STATUS_UI = {
  ready: { label: "Ready", cls: "chip-ok" },
  charging: { label: "Charging", cls: "chip-info" },
  dead: { label: "Dead", cls: "chip-err" },
  unverified: { label: "Check", cls: "chip-warn" },
};

export const PIT_NOTES_SETTINGS = {
  showTasks: { type: "checkbox", label: "Show Robot tasks", default: true },
  showBatteries: { type: "checkbox", label: "Show Batteries", default: true },
  showParts: { type: "checkbox", label: "Show Parts", default: true },
  showCheckins: { type: "checkbox", label: "Show Programming Changes", default: true },
  defaultSection: {
    type: "select",
    label: "Open on",
    default: "tasks",
    options: [
      { value: "tasks", label: "Robot" },
      { value: "batteries", label: "Batteries" },
      { value: "parts", label: "Parts" },
      { value: "checkins", label: "Programming Changes" },
    ],
  },
  hideCompleted: { type: "checkbox", label: "Hide finished tasks and programming changes", default: false },
  flaggedFirst: { type: "checkbox", label: "Show flagged items first", default: true },
  compact: { type: "checkbox", label: "Compact rows", default: false },
};

const DEFAULTS = Object.fromEntries(
  Object.entries(PIT_NOTES_SETTINGS).map(([key, def]) => [key, def.default]),
);

function readSettings(sdk, cardId) {
  return { ...DEFAULTS, ...sdk.getCardSettings(cardId, DEFAULTS) };
}

function visibleSections(settings) {
  const role=loadRole();
  const shown=roleSections(role).filter(section=>role!=="all"||section==="field"||settings[SHOW_KEYS[section]]!==false);
  return shown.length ? shown : ["tasks"];
}

function chips(map, current) {
  return Object.entries(map)
    .map(
      ([value, { label, cls }]) =>
        `<button type="button" class="pit-chip ${cls}${value === current ? " chip-active" : ""}" data-action="status" data-value="${esc(value)}">${esc(label)}</button>`,
    )
    .join("");
}

function flagBox(item) {
  return `<input type="checkbox" class="flag-toggle" data-action="flag" aria-label="Flag" ${item.flagged ? "checked" : ""}>`;
}

function deleteBtn() {
  return `<button type="button" class="pit-del-btn" data-action="delete" aria-label="Delete">✕</button>`;
}

const ROW = {
  tasks(item, { listId }) {
    const hasPart = Boolean(item.partId && findRobotPart(item.partId));
    return `<div class="pit-card${item.flagged ? " flagged" : ""}" data-id="${esc(item.id)}">
      <div class="pit-card-row">
        ${flagBox(item)}
        <div class="pit-card-fields">
          <input class="pit-input" data-field="task" placeholder="Task…" value="${esc(item.task)}">
          <input class="pit-input pit-sub" data-field="component" data-part-link list="${listId}" placeholder="Part / component…" value="${esc(item.component)}">
        </div>
        ${hasPart ? `<button type="button" class="pit-del-btn pn-locate" data-action="locate" title="Show on the 3D model" aria-label="Show on the 3D model">${icon("target", 14)}</button>` : ""}
        ${deleteBtn()}
      </div>
      <div class="pit-status-row">${chips(TASK_STATUS_UI, item.status)}</div>
    </div>`;
  },
  batteries(item, { active, current, readyIds } = {}) {
    const inUse=active?.get(item.id);
    const context=batteryReadingContext(item);
    const history=matchBatteryLogs().map(match=>({match,log:normalizeBatteryLog(match.battery)})).filter(entry=>entry.log?.id===item.id);
    const matchId=context?.match.id||"";
    const start=context?.log.startVoltage||item.nextStartVoltage||"";
    const end=context?.log.endVoltage||"";
    const canAssign=Boolean(current&&!current.battery&&readyIds?.has(item.id));
    const canReturn=Boolean(inUse);
    const canCorrect=Boolean(context?.log.endVoltage);
    const stage=Boolean(!current&&!context&&item.status==="ready"&&!item.flagged);
    const mayStart=canAssign||canCorrect||stage;
    const mayEnd=canReturn||canCorrect;
    const action=canAssign?"assign-match-battery":canReturn?"return-match-battery":"save-readings";
    const actionLabel=canAssign?"Assign to "+current.label:canReturn?"Return to charger":canCorrect?"Correct readings":"Save readings";
    const actionMatch=canAssign?current.id:matchId;
    const label=inUse?"Match "+inUse.match.label+" · measure ending voltage before charging":
      context?"Match "+context.match.label+" · recorded":
      canAssign?"Ready for "+current.label+" · measure starting voltage":
      item.status==="ready"?"Ready · select and measure for the next match":"Mark Ready once physically charged";
    return `<div class="pit-card${item.flagged ? " flagged" : ""}${canReturn?" battery-in-use":""}" data-id="${esc(item.id)}">
      <div class="pit-card-row">
        <label class="battery-flag" title="Flag for attention; exclude from available rotation">${flagBox(item)}<span>Flag</span></label>
        <div class="pit-card-fields">
          <div class="batt-top-row">
            <button type="button" class="pit-input batt-id battery-name" data-action="rename-battery" aria-label="Rename battery ${esc(item.label || "unnamed battery")}">${esc(item.label || "Name this battery")}</button>
            <div class="battery-voltage-pair">
              <label class="desk-field"><span>Starting voltage (V)</span><input class="pit-input" data-start-voltage type="number" inputmode="decimal" min="0" max="20" step="0.001" autocomplete="off" aria-label="Battery starting voltage (V)" value="${esc(start)}" placeholder="Not recorded" ${mayStart?"":canReturn?"readonly":"disabled"}></label>
              <label class="desk-field"><span>Ending voltage (V)</span><input class="pit-input" data-end-voltage type="number" inputmode="decimal" min="0" max="20" step="0.001" autocomplete="off" aria-label="Battery ending voltage (V)" value="${esc(end)}" placeholder="Not recorded" ${mayEnd?"":"disabled"}></label>
            </div>
            <button type="button" class="desk-button primary battery-save" data-action="${action}" data-match-id="${esc(actionMatch)}" ${mayStart||mayEnd?"":"disabled"}>${esc(actionLabel)}</button>
            ${canReturn&&current?.id===matchId?'<button type="button" class="desk-button battery-save" data-action="release-match-battery" data-match-id="'+esc(matchId)+'">Release unused battery</button>':""}
          </div>
        </div>
        ${inUse ? "" : deleteBtn()}
      </div>
      <p class="desk-message">${esc(label)} · ${!context && item.voltage && !item.nextStartVoltage ? "Last measured "+esc(item.voltage)+" V · " : ""}${inUse ? "In use · " : ""}${batteryUseCount(item.id)} recorded match uses</p>
      ${inUse ? "" : `<div class="pit-status-row">${chips(BATTERY_STATUS_UI, item.status)}</div>`}
      ${history.length ? `<details class="battery-history"><summary>Match history (${history.length})</summary><ul>${history.map(({match,log})=>`<li>${esc(match.label)} · ${esc(log.startVoltage)} → ${esc(log.endVoltage||"Pending")} V</li>`).join("")}</ul></details>` : ""}
    </div>`;
  },
  parts(item) {
    const qty = parseInt(item.quantity, 10) || 0;
    const min = parseInt(item.minStock, 10) || 0;
    const low = isLowStock(item);
    return `<div class="pit-card part-card${low ? " part-card-low" : ""}${item.flagged ? " flagged" : ""}" data-id="${esc(item.id)}">
      <div class="part-card-top">
        ${flagBox(item)}
        <input class="pit-input" data-field="name" placeholder="Part name…" value="${esc(item.name)}">
        ${deleteBtn()}
      </div>
      <div class="part-qty-row">
        <div class="part-qty-block"><span class="part-qty-num ${low ? "qty-low" : "qty-ok"}">${qty}</span><span class="part-qty-label">have</span></div>
        <span class="part-divider">/</span>
        <div class="part-qty-block"><span class="part-qty-num part-qty-min">${min}</span><span class="part-qty-label">min</span></div>
      </div>
      ${low ? `<div class="part-low-badge">${icon("warning", 14)} LOW STOCK</div>` : `<div class="part-ok-badge">${icon("check", 14)} OK</div>`}
      <div class="part-inputs-row">
        <label class="part-micro-label">Qty<input class="pit-input" data-field="quantity" data-restock type="number" min="0" value="${esc(item.quantity)}"></label>
        <label class="part-micro-label">Min<input class="pit-input" data-field="minStock" data-restock type="number" min="0" value="${esc(item.minStock)}"></label>
      </div>
    </div>`;
  },
  checkins(item) {
    return `<div class="checkin-row${item.completed ? " checkin-done" : ""}${item.flagged ? " flagged" : ""}" data-id="${esc(item.id)}">
      <input type="checkbox" class="checkin-check" data-action="complete" aria-label="Done" ${item.completed ? "checked" : ""}>
      <input class="pit-input" data-field="task" placeholder="Programming change…" value="${esc(item.task)}">
      <input class="pit-input checkin-assignee" data-field="assignedTo" placeholder="Who…" value="${esc(item.assignedTo)}">
      ${flagBox(item)}
      ${deleteBtn()}
    </div>`;
  },
};

function sortItems(section, items, settings) {
  let list = items;
  if (settings.hideCompleted) {
    if (section === "tasks") list = list.filter((item) => item.status !== "completed");
    if (section === "checkins") list = list.filter((item) => !item.completed);
  }
  if (settings.flaggedFirst) {
    // Stable: flagged items move up, everything else keeps its order.
    list = [...list.filter((item) => item.flagged), ...list.filter((item) => !item.flagged)];
  }
  return list;
}

export function createPitNotesCard() {
  return {
    id: "pit-notes-card",
    label: "Pit Notes",
    icon: "tool",
    builtin: true,
    statusSource: "local",
    settings: PIT_NOTES_SETTINGS,
    render(element, state, sdk, cardId = "pit-notes-card") {
      const ctx = (element._pitNotes ??= mount(element, sdk, cardId));
      ctx.sdk = sdk;
      ctx.cardId = cardId;
      // A data refresh must not rebuild rows while someone is typing in one.
      if (ctx.isEditing()) ctx.dirty = true;
      else ctx.draw();
    },
  };
}

function mount(element, sdk, cardId) {
  const listId = `pn-parts-${cardId}`;
  const ctx = {
    sdk,
    cardId,
    dirty: false,
    selfSaving: false,
    active: null,
    batterySelection: "all",
    batteryMatchKey: "",
    batteryMatchId: null,
    rosterMode: null,
    rosterMessage: "",
    isEditing: () => {
      const focused = document.activeElement;
      return Boolean(focused && element.contains(focused) && focused.matches("input:not([type=checkbox]), select, textarea"));
    },
    settings: () => readSettings(ctx.sdk, ctx.cardId),
    draw,
  };

  element.innerHTML = `<div class="pit-notes">
    <div class="pit-notes-tabs" role="tablist" data-tabs></div>
    <div class="pit-header"><span class="pit-title" data-title></span><button type="button" class="pit-add-btn" data-action="robot-model" hidden>3D model</button><button type="button" class="pit-add-btn" data-action="add"></button></div>
    <section class="pit-match-tasks" data-match-tasks hidden aria-label="Current match tasks"></section>
    <div class="pit-body" data-body></div>
    <datalist id="${listId}"></datalist>
  </div>`;
  const root = element.querySelector(".pit-notes");

  function save(fn) {
    ctx.selfSaving = true;
    try {
      return fn();
    } finally {
      ctx.selfSaving = false;
    }
  }

  function activeSection(sections, settings) {
    const stored = readString("pitNotesSection");
    const wanted = ctx.active ?? (loadRole()==="electrical"?"batteries":stored) ?? settings.defaultSection;
    return sections.includes(wanted) ? wanted : sections[0];
  }

  function refreshMatchTasks(force=false) {
    const area=root.querySelector("[data-match-tasks]");
    const view=getCurrentMatchTasks(ctx.active);
    const key=JSON.stringify(view);
    if(!force&&area.dataset.matchState===key)return;
    area.dataset.matchState=key;
    area.hidden=!view;
    if(!view){area.replaceChildren();return;}
    const heading=document.createElement("div");heading.className="pit-match-task-heading";
    const title=document.createElement("strong");title.textContent=view.label?"Match "+view.label+" tasks":"Match tasks";
    const count=document.createElement("span");count.textContent=view.matchId?view.tasks.filter(t=>t.checked).length+" / "+view.tasks.length+" complete":"No upcoming match";
    heading.append(title,count);
    const grid=document.createElement("div");grid.className="pit-match-task-grid";
    for(const task of view.tasks){
      const label=document.createElement("label"),input=document.createElement("input"),text=document.createElement("span");
      input.type="checkbox";input.className="match-task-checkbox";input.checked=task.checked;input.disabled=!view.matchId;
      input.dataset.taskIndex=String(task.index);text.textContent=task.label;label.append(input,text);grid.append(label);
      input.addEventListener("change",()=>{
        if(!setCurrentMatchTask(view.matchId,task.index,input.checked)){
          refreshMatchTasks(true);
          const msg=document.createElement("p");msg.className="desk-message";msg.setAttribute("role","status");msg.textContent="Task was not saved. Check the current match and try again.";area.append(msg);
        }
      });
    }
    area.replaceChildren(heading,grid);
  }

  function draw() {
    ctx.dirty = false;
    const settings = ctx.settings();
    const sections = visibleSections(settings);
    const section = (ctx.active = activeSection(sections, settings));
    refreshMatchTasks();
    const notes = loadNotes();
    const counts = sectionCounts(notes);
    root.classList.toggle("pit-notes-compact", Boolean(settings.compact));

    root.querySelector("[data-tabs]").innerHTML = sections
      .map((name) => {
        const { open, flagged } = counts[name]||{};
        return `<button type="button" class="pit-notes-tab${name === section ? " active" : ""}" role="tab" aria-selected="${name === section}" data-action="tab" data-section="${name}">
          ${icon(SECTION_META[name].icon, 14)}<span>${SECTION_META[name].label}</span>
          ${open ? `<span class="pit-notes-count">${open}</span>` : ""}${flagged ? `<span class="pit-notes-flag" title="${flagged} flagged">${icon("flag", 11)}</span>` : ""}
        </button>`;
      })
      .join("");

    root.querySelector("[data-title]").textContent = SECTION_META[section].title;
    root.querySelector("[data-action=add]").textContent = SECTION_META[section].add;
    root.querySelector("[data-action=add]").disabled = section==="batteries"&&!canEditBattery(loadRole());
    root.querySelector("[data-action=add]").hidden=section==="field";
    root.querySelector("[data-action=robot-model]").hidden=section!=="tasks"||!["all","mechanical"].includes(loadRole());

    root.querySelector("datalist").innerHTML = getRobotParts()
      .map((part) => `<option value="${esc(part.name)}"></option>`)
      .join("");

    const body = root.querySelector("[data-body]");
    body.dataset.section = section;
    if(section==="field"){renderFieldPreview(body);return;}
    let items = sortItems(section, notes[section], settings);
    if (section === "batteries") {
      const matches=matchBatteryLogs(), current=matches.find(m=>!m.finished);
      const active = outstandingBatteryAssignments(matches);
      const available = availableBatteries(notes,matches);
      const newId=current?.id||"";
      if(ctx.batteryMatchId!==null&&ctx.batteryMatchId!==newId)ctx.batterySelection="all";
      ctx.batteryMatchId=newId;
      ctx.batteryMatchKey=JSON.stringify([current?.id,current?.label,current?.battery,[...active].map(([id,{match,log}])=>[id,match.id,log])]);
      const readyIds = new Set(available.map(b => b.id));
      const others = notes.batteries.filter(b => !readyIds.has(b.id));
      const option = b => `<option value="id:${esc(b.id)}">${esc(b.label || "Unnamed battery")} · ${esc(active.has(b.id)?"In use":BATTERY_STATUS_UI[b.status].label)}${b.flagged ? " · Flagged" : ""}</option>`;
      const picker = `<label class="battery-picker"><span>Select battery · ${available.length} available</span><select aria-label="Select battery" data-battery-picker>
        <option value="all">All batteries (${notes.batteries.length})</option>
        <option value="ready">Available batteries (${available.length})</option>
        <optgroup label="Available — Ready">${available.map(option).join("")}</optgroup>
        <optgroup label="Other batteries">${others.map(option).join("")}</optgroup>
      </select></label><button type="button" class="desk-button" data-action="roster-charged">Mark charged batteries Ready</button>${location.hostname!=="appassets.androidplatform.net"?'<button type="button" class="desk-button" data-action="export-battery-csv">Export battery history (CSV)</button>':""}`;
      if (ctx.batterySelection.startsWith("id:") && !notes.batteries.some(b => "id:"+b.id === ctx.batterySelection)) ctx.batterySelection = "all";
      if (ctx.batterySelection === "ready") items = items.filter(b => readyIds.has(b.id));
      else if (ctx.batterySelection.startsWith("id:")) items = items.filter(b => "id:"+b.id === ctx.batterySelection);
      // Assigned packs always stay visible (even when the Ready filter would
      // otherwise hide them). Pending returns from earlier matches stay visible.
      const pinned=notes.batteries.filter(b=>active.has(b.id)).sort((a,b)=>Number(b.id===current?.battery?.id)-Number(a.id===current?.battery?.id));
      items=[...pinned,...items.filter(b=>!active.has(b.id))];
      const matchLabel=current?current.battery
        ? "Match "+current.label+" · "+current.battery.label+(current.battery.endVoltage?" · Returned":" · Assigned")
        : "Match "+current.label+" · Select a Ready battery, measure and assign"
        : "No upcoming match";
      const rename = ctx.rosterMode?.id ? notes.batteries.find(b => b.id === ctx.rosterMode.id) : null;
      const form = ctx.rosterMode ? `<div class="battery-roster-form">
        <strong>${rename ? "Rename battery" : "Register battery names"}</strong>
        <label>${rename ? "Battery name" : "One name per line"}
        <textarea data-battery-names rows="${rename ? 1 : 4}" aria-label="Battery names" placeholder="Doc Brown&#10;Marty McFly">${rename ? esc(rename.label) : ""}</textarea></label>
        <div class="desk-actions"><button type="button" class="desk-button primary" data-action="save-roster">${rename?"Save name":"Add to roster"}</button><button type="button" class="desk-button" data-action="close-roster">Cancel</button></div>
      </div>` : "";
      body.innerHTML = '<div class="battery-match-banner" role="status">'+esc(matchLabel)+'</div>'+picker + form + `<p class="desk-message" role="status">${esc(ctx.rosterMessage || (ctx.rosterMode ? "New batteries require a readiness check." : ""))}</p>` + (items.length ? items.map(item => ROW.batteries(item,{active,current,readyIds})).join("") : '<p class="pit-empty">No batteries in this selection.</p>');
      body.querySelector("[data-battery-picker]").value = ctx.batterySelection;
      if(!canEditBattery(loadRole())){
        body.querySelectorAll("input,textarea,button").forEach(el=>{if(el.dataset.action!=="export-battery-csv")el.disabled=true;});
        body.querySelector(".desk-message[role=status]").textContent="Battery records are read-only. Electrical manages measurements and rotation.";
      }
      return;
    }
    if (!items.length) {
      const hiddenByFilter = settings.hideCompleted && notes[section].length > 0;
      renderEmptyInfo(body, hiddenByFilter
        ? { reason: "filtered", title: "Everything here is finished", body: "Finished items are hidden. Turn off \"Hide finished tasks and programming changes\" in this card's settings to see them." }
        : { reason: "empty", ...SECTION_META[section].empty });
      return;
    }
    const rows = items.map((item) => ROW[section](item, { listId })).join("");
    body.innerHTML = section === "parts" ? `<div class="parts-grid">${rows}</div>` : rows;
  }

  function rowOf(target) {
    const row = target.closest("[data-id]");
    return row ? { id: row.dataset.id, row } : null;
  }

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !root.contains(button)) return;
    const action = button.dataset.action;
    const section = ctx.active;
    if(action!=="tab"&&!roleSections(loadRole()).includes(section))return;
    if(section==="batteries"&&!canEditBattery(loadRole())&&action!=="tab"&&action!=="export-battery-csv")return;

    if (action === "tab") {
      if(!roleSections(loadRole()).includes(button.dataset.section))return;
      ctx.active = button.dataset.section;
      writeString("pitNotesSection", ctx.active);
      draw();
    } else if(action==="robot-model"){openRobotFullscreen();
    } else if (action === "add") {
      if(section==="field")return;
      if (section === "batteries") {
        ctx.rosterMode = {}; ctx.rosterMessage = ""; draw();
        root.querySelector("[data-battery-names]")?.focus();
        return;
      }
      const item = save(() => addItem(section));
      draw();
      root.querySelector(`[data-id="${CSS.escape(item.id)}"] input:not([type=checkbox])`)?.focus();
    } else if (action === "rename-battery") {
      const found = rowOf(button);
      if (!found) return;
      ctx.rosterMode = { id: found.id }; ctx.rosterMessage = ""; draw();
      root.querySelector("[data-battery-names]")?.focus();
    } else if (action === "export-battery-csv") {
      downloadBatteryCsv();
    } else if (action === "roster-charged") {
      if(!window.confirm("Confirm the roster batteries are physically charged. Flagged, dead and assigned batteries will not change."))return;
      const result=save(markRosterCharged);ctx.rosterMode=null;ctx.rosterMessage=result.message;draw();
    } else if (action === "close-roster") {
      ctx.rosterMode = null; ctx.rosterMessage = ""; draw();
    } else if (action === "save-roster") {
      const field = root.querySelector("[data-battery-names]");
      if (!field) return;
      const text = field.value;
      const result = save(() => ctx.rosterMode?.id ? renameBattery(ctx.rosterMode.id, text) : registerBatteries(text));
      ctx.rosterMessage = result.message;
      if (result.ok) { ctx.rosterMode = null; ctx.batterySelection = "all"; draw(); }
      else root.querySelector(".battery-roster-form + .desk-message").textContent = result.message;
    } else if (["assign-match-battery","return-match-battery","release-match-battery"].includes(action)) {
      const found=rowOf(button);
      if(!found)return;
      if(action==="release-match-battery"&&!window.confirm("Release this battery only if it was NOT used in the match?"))return;
      const result=save(()=>action==="assign-match-battery"
        ?assignBatteryToMatch(found.id,button.dataset.matchId,found.row.querySelector("[data-start-voltage]").value)
        :action==="return-match-battery"
          ?returnMatchBattery(found.id,button.dataset.matchId,found.row.querySelector("[data-end-voltage]").value)
          :releaseUnusedBattery(found.id,button.dataset.matchId));
      ctx.rosterMessage=result.message;
      if(result.ok){ctx.batterySelection=action==="release-match-battery"?"all":"id:"+found.id;draw();}
      else root.querySelector(".pit-body > .desk-message").textContent=result.message;
    } else if (action === "save-readings") {
      const found=rowOf(button);
      if(!found)return;
      const result=save(()=>saveBatteryReadings(found.id,button.dataset.matchId,found.row.querySelector("[data-start-voltage]").value,found.row.querySelector("[data-end-voltage]").value));
      ctx.rosterMessage=result.message;
      if(result.ok)draw();
      else root.querySelector(".pit-body > .desk-message").textContent=result.message;
    } else if (action === "status") {
      const found = rowOf(button);
      if (!found) return;
      const value = button.dataset.value;
      const allowed = section === "tasks" ? TASK_STATUSES : BATTERY_STATUSES;
      if (section === "batteries" && outstandingBatteryAssignments().has(found.id)) return;
      if (allowed.includes(value)) save(() => updateItem(section, found.id, { status: value, ...(section==="batteries" && value!=="ready"?{nextStartVoltage:""}:{}) }));
      draw();
    } else if (action === "delete") {
      const found = rowOf(button);
      if (!found) return;
      if (section === "batteries" && outstandingBatteryAssignments().has(found.id)) return;
      if (section === "batteries" && !window.confirm("Remove this battery from the roster?")) return;
      save(() => removeItem(section, found.id));
      draw();
    } else if (action === "locate") {
      const found = rowOf(button);
      const task = found && loadNotes().tasks.find((t) => t.id === found.id);
      if(task?.partId)openRobotFullscreen(task.partId);
    }
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (target.hasAttribute("data-battery-picker")) {
      ctx.batterySelection = target.value; ctx.rosterMode = null; ctx.rosterMessage = ""; draw(); return;
    }
    const found = rowOf(target);
    if (!found) return;
    const section = ctx.active;
    if(!roleSections(loadRole()).includes(section)||section==="batteries"&&!canEditBattery(loadRole()))return;

    if (target.dataset.action === "flag") {
      const flagged = target.checked;
      save(() => updateItem(section, found.id, { flagged }));
      if (flagged && ctx.sdk.getConfig("noteAlarmToggle")) ctx.sdk.triggerAlarm("note");
      draw();
    } else if (target.dataset.action === "complete") {
      save(() => updateItem(section, found.id, { completed: target.checked }));
      draw();
    } else if (target.hasAttribute("data-part-link")) {
      const typed = target.value.trim();
      const part = findRobotPart(typed);
      save(() => updateItem(section, found.id, part ? { partId: part.id, component: part.name } : { partId: null, component: typed }));
      draw();
    } else if (target.hasAttribute("data-restock")) {
      draw();
    }
  });

  installVoltageInputGuard(root,"[data-start-voltage],[data-end-voltage]");

  root.addEventListener("input", (event) => {
    const target = event.target;
    const field = target.dataset.field;
    const found = rowOf(target);
    if (!roleSections(loadRole()).includes(ctx.active)||!field || !found || target.hasAttribute("data-part-link") || (ctx.active==="batteries"&&!canEditBattery(loadRole()))) return;
    save(() => updateItem(ctx.active, found.id, { [field]: target.value }));
    if (target.hasAttribute("data-restock")) {
      // The badge catches up on blur (change), so the field keeps focus while typing.
      const min = found.row.querySelector('[data-field="minStock"]')?.value;
      const qty = found.row.querySelector('[data-field="quantity"]')?.value;
      found.row.classList.toggle("part-card-low", (parseInt(qty, 10) || 0) <= (parseInt(min, 10) || 0));
    }
  });

  root.addEventListener("focusout", () => {
    // Apply refreshes that arrived while a field had focus.
    setTimeout(() => {
      if (ctx.dirty && !ctx.isEditing() && element.isConnected) draw();
    }, 0);
  });

  const external = () => {
    if (!element.isConnected) {
      cleanup();
      return;
    }
    if (ctx.selfSaving) return;
    if (ctx.isEditing()) ctx.dirty = true;
    else draw();
  };
  const cleanup = () => {
    window.removeEventListener(ROLE_EVENT,changeRole);
    window.removeEventListener(NOTES_EVENT, external);
    window.removeEventListener(BATTERY_MATCH_EVENT, external);
    window.removeEventListener(ROBOT_PARTS_EVENT, external);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PIT_RECORDS_EVENT,onRecords);
  };
  const onRecords=event=>{if(!element.isConnected){cleanup();return;}if(event.detail===EVENT_DESK_KEY){
    refreshMatchTasks();
    // Schedule advancement can be a local Event Desk write. Keep the lower
    // battery action tied to the actual next match, without flashing on sign-offs.
    const matches=matchBatteryLogs(),current=matches.find(m=>!m.finished);
    const key=JSON.stringify([current?.id,current?.label,current?.battery,[...outstandingBatteryAssignments(matches)].map(([id,{match,log}])=>[id,match.id,log])]);
    if(ctx.active==="batteries"&&key!==ctx.batteryMatchKey&&!ctx.selfSaving){
      if(ctx.isEditing())ctx.dirty=true;else draw();
    }
  }};
  const onStorage = (event) => {
    if(event.key===EVENT_DESK_KEY||event.key===null)refreshMatchTasks();
    if (event.key === null || event.key === "pitNotes" || event.key === "robotParts" || event.key === "cardSettings") external();
  };
  const changeRole=()=>{if(!element.isConnected){cleanup();return;}ctx.rosterMode=null;ctx.active=roleSections(loadRole()).includes(ctx.active)?ctx.active:null;draw();};
  registerPitRefresh(element,changes=>{
    if(changes.event)refreshMatchTasks();
    const visible=visibleSections(ctx.settings());
    // In particular, a voltage update must not rebuild Drive's field image
    // or Mechanical's CAD view just because the battery records changed.
    if(!changes.sections.some(section=>visible.includes(section))&&!(changes.event&&ctx.active==="batteries"))return;
    const body=root.querySelector("[data-body]"), scroll=body?.scrollTop||0;
    draw();
    if(body)body.scrollTop=scroll;
  });
  window.addEventListener(PIT_RECORDS_EVENT,onRecords);
  window.addEventListener(ROLE_EVENT,changeRole);
  window.addEventListener(NOTES_EVENT, external);
  window.addEventListener(BATTERY_MATCH_EVENT, external);
  window.addEventListener(ROBOT_PARTS_EVENT, external);
  window.addEventListener("storage", onStorage);

  return ctx;
}
