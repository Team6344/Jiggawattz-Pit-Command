import { invalidateElectrical, ensureCrew, canEditBattery, loadRole, CHECK_LABELS } from "../core/pitRoles.js";
import {BATTERY_HEALTH_SECTIONS,normalizeHealthProfile,normalizeBeakTest,healthAllowsCompetition,healthAllowsCharged,effectiveHealth} from "./batteryHealthRecords.js";
import {INVENTORY_SECTIONS,normalizeInventoryPart,normalizeStockMove} from "./inventoryRecords.js";
import { appNow } from "../core/junctionTime.js";
// Pit Notes data: robot tasks, batteries, parts and check-in items in one store.
//
// Every item has a stable id, so other cards (the 3D viewer) can refer to it and
// reordering or deleting never points at the wrong row. Data from the four older
// note cards is migrated once and the old keys are left untouched as a backup.

import { readJson, writeJson } from "../core/storage.js";
import { outstandingBatteryAssignments, matchBatteryLogs, prioritizeRotation, measuredVoltage, normalizeBatteryLog, EVENT_DESK_KEY, BATTERY_MATCH_EVENT } from "./batteryWorkflow.js";

export const NOTES_KEY = "pitNotes";
export const NOTES_EVENT = "pitbeacon:notes-changed";
export const LEGACY_SECTIONS = ["tasks", "batteries", "parts", "checkins"];
export const SECTIONS = [...LEGACY_SECTIONS,...INVENTORY_SECTIONS,...BATTERY_HEALTH_SECTIONS];

const LEGACY_KEYS = {
  tasks: "noteData-robot-health",
  batteries: "noteData-battery-manager",
  parts: "noteData-parts-inventory",
  checkins: "noteData-pit-checkin",
};

export const TASK_STATUSES = ["pending", "in-progress", "completed"];
export const BATTERY_STATUSES = ["ready", "charging", "dead", "unverified"];

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function asArray(value) {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];
}

/** Normalize one item read from storage so the UI can trust its shape. */
export function normalizeItem(section, raw) {
  const base = { id: raw.id ? String(raw.id) : newId(), flagged: Boolean(raw.flagged) };
  switch (section) {
    case "batteryHealth": return normalizeHealthProfile(raw);
    case "batteryTests": return normalizeBeakTest(raw);
    case "inventory": return normalizeInventoryPart(raw);
    case "stockMoves": return normalizeStockMove(raw);
    case "tasks":
      return {
        ...base,
        task: String(raw.task ?? ""),
        component: String(raw.component ?? ""),
        partId: raw.partId ? String(raw.partId) : null,
        status: TASK_STATUSES.includes(raw.status) ? raw.status : "pending",
      };
    case "batteries":
      return {
        ...base,
        label: String(raw.label ?? ""),
        voltage: String(raw.voltage ?? ""),
        ...(measuredVoltage(raw.nextStartVoltage) !== null ? { nextStartVoltage: measuredVoltage(raw.nextStartVoltage) } : {}),
        cycles: String(raw.cycles ?? "0"),
        status: BATTERY_STATUSES.includes(raw.status) ? raw.status : "ready",
      };
    case "parts":
      return {
        ...base,
        name: String(raw.name ?? ""),
        quantity: String(raw.quantity ?? "0"),
        minStock: String(raw.minStock ?? "0"),
        partId: raw.partId ? String(raw.partId) : null,
      };
    case "checkins":
      return {
        ...base,
        task: String(raw.task ?? ""),
        assignedTo: String(raw.assignedTo ?? ""),
        completed: Boolean(raw.completed),
      };
    default:
      return base;
  }
}

/** Convert the old per-card arrays ({id, voltage...} for batteries) into the new shape. */
export function migrateLegacy(legacy) {
  const out = {};
  for (const section of SECTIONS) {
    out[section] = asArray(legacy?.[section]).map((raw) => {
      // Old battery rows used `id` for the label the user typed.
      const prepared = section === "batteries" ? { ...raw, label: raw.label ?? raw.id, id: undefined } : { ...raw, id: undefined };
      return normalizeItem(section, prepared);
    });
  }
  return out;
}

function emptyNotes() {
  return { version: 2, tasks: [], batteries: [], parts: [], checkins: [], inventory:[], stockMoves:[], batteryHealth:[], batteryTests:[] };
}

function readLegacy() {
  const legacy = {};
  let found = false;
  for (const [section, key] of Object.entries(LEGACY_KEYS)) {
    const value = readJson(key, null);
    if (Array.isArray(value)) found = true;
    legacy[section] = value;
  }
  return found ? legacy : null;
}

export function loadNotes() {
  const stored = readJson(NOTES_KEY, null);
  if (stored && typeof stored === "object" && !Array.isArray(stored)) {
    const notes = emptyNotes();
    for (const section of SECTIONS) {
      notes[section] = asArray(stored[section]).map((raw) => normalizeItem(section, raw));
    }
    return notes;
  }
  const legacy = readLegacy();
  const notes = legacy ? { version: 2, ...migrateLegacy(legacy) } : emptyNotes();
  writeJson(NOTES_KEY, notes);
  return notes;
}

export function saveNotes(notes,{notify=true}={}) {
  const ok = writeJson(NOTES_KEY, notes);
  if(notify)window.dispatchEvent(new CustomEvent(NOTES_EVENT));
  return ok;
}

const DEFAULT_ITEMS = {
  tasks: () => ({ task: "", component: "", partId: null, status: "pending", flagged: false }),
  batteries: () => ({ label: "", voltage: "", cycles: "0", status: "ready", flagged: false }),
  parts: () => ({ name: "", quantity: "0", minStock: "0", partId: null, flagged: false }),
  checkins: () => ({ task: "", assignedTo: "", completed: false, flagged: false }),
};

export function addItem(section, overrides = {}) {
  const notes = loadNotes();
  const item = normalizeItem(section, { ...DEFAULT_ITEMS[section](), ...overrides });
  notes[section].push(item);
  saveNotes(notes);
  return item;
}

/** Patch one item by id. Returns the updated item, or null if it no longer exists. */
export function updateItem(section, id, patch) {
  const notes = loadNotes();
  const index = notes[section].findIndex((item) => item.id === id);
  if (index < 0) return null;
  if(section==="batteries"&&(effectiveHealth(notes,id)==="retired"||(patch.status==="ready"&&!healthAllowsCharged(notes,id))))return null;
  notes[section][index] = normalizeItem(section, { ...notes[section][index], ...patch });
  saveNotes(notes);
  return notes[section][index];
}

export function removeItem(section, id) {
  const notes = loadNotes();
  if(section==="batteries"&&((notes.batteryHealth??[]).some(p=>p.id===id)||(notes.batteryTests??[]).some(t=>t.batteryId===id)||matchBatteryLogs().some(m=>m.battery?.id===id)))return false;
  const before = notes[section].length;
  notes[section] = notes[section].filter((item) => item.id !== id);
  if (notes[section].length !== before) saveNotes(notes);
}


// The existing synchronized battery records are the roster. Register the
// name once; do not generate additional blank rows for the same battery.
export function batteryNameKey(value) {
  return String(value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}
export function availableBatteries(notes = loadNotes(), matches = matchBatteryLogs()) {
  const active = outstandingBatteryAssignments(matches);
  const counts = new Map();
  for (const item of notes.batteries) {
    const key = batteryNameKey(item.label);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return prioritizeRotation(notes.batteries.filter(b => batteryNameKey(b.label) && counts.get(batteryNameKey(b.label)) === 1 && b.status === "ready" && !b.flagged && !active.has(b.id)&&healthAllowsCompetition(notes,b.id)), matches);
}
const validRosterName = name => name.length > 0 && name.length <= 80 && !Array.from(name).some(c => c.charCodeAt(0) < 32);
export function registerBatteries(text) {
  const notes = loadNotes();
  const requested = String(text ?? "").split(/\r?\n/).map(v => v.trim()).filter(Boolean);
  if (!requested.length) return { ok: false, message: "Enter at least one battery name." };
  if (requested.some(v => !validRosterName(v))) return { ok: false, message: "Battery names must be 1–80 printable characters." };
  const keys = new Set(notes.batteries.map(b => batteryNameKey(b.label)));
  let added = 0, skipped = 0;
  for (const label of requested) {
    const key = batteryNameKey(label);
    if (key.length > 112) return { ok: false, message: "Battery name is too long after normalization." };
    if (keys.has(key)) { skipped++; continue; }
    // Identical names independently registered on disconnected tablets
    // refer to the same new record; causal sync will review divergent edits.
    const id = "battery:" + key;
    if (notes.batteries.some(b => b.id === id)) return { ok: false, message: "That battery name was previously used. Rename the existing record first." };
    notes.batteries.push(normalizeItem("batteries", { id, label, voltage: "", cycles: "0", status: "unverified" }));
    keys.add(key);
    added++;
  }
  if (notes.batteries.length > 1000) return { ok: false, message: "Battery roster limit reached." };
  if (added && !saveNotes(notes)) return { ok: false, message: "Could not save roster. Free device storage and retry." };
  return { ok: true, added, skipped, message: `${added} added; ${skipped} already registered.` };
}
export function markRosterCharged() {
  const notes = loadNotes(), active = outstandingBatteryAssignments();
  let changed = 0;
  for (const b of notes.batteries) {
    if (b.label.trim() && !b.flagged && b.status !== "dead" && !active.has(b.id) && b.status !== "ready"&&healthAllowsCharged(notes,b.id)) {
      b.status = "ready"; delete b.nextStartVoltage; changed++;
    }
  }
  if (changed && !saveNotes(notes)) return { ok: false, message: "Could not save charged status." };
  return { ok: true, message: `${changed} batteries marked Ready. Flagged, dead, in-use, testing and retired batteries were left unchanged.` };
}

export function renameBattery(id, text) {
  const label = String(text ?? "").trim();
  if (!validRosterName(label)) return { ok: false, message: "Enter a valid battery name (1–80 characters)." };
  const notes = loadNotes();
  const item = notes.batteries.find(b => b.id === id);
  if (!item) return { ok: false, message: "Battery no longer exists." };
  if (notes.batteries.some(b => b.id !== id && batteryNameKey(b.label) === batteryNameKey(label))) return { ok: false, message: "That name is already registered." };
  item.label = label;
  return saveNotes(notes) ? { ok: true, message: "Battery name saved." } : { ok: false, message: "Could not save battery name." };
}

// Assignment and measurement are a single persisted match edit. The
// selected pack is never automatically substituted, and a stale match
// button cannot assign a pack to a different match.
const batteryFailure=message=>({ok:false,message});
export function assignBatteryToMatch(id,matchId,starting){
  const role=loadRole();
  if(!canEditBattery(role))return batteryFailure("Electrical manages match batteries.");
  const desk=readJson(EVENT_DESK_KEY,{matches:[]}), matches=desk.matches||[];
  const match=matches.find(m=>!m.finished);
  if(!match||match.id!==matchId||match.battery)return batteryFailure("Match or battery assignment changed. Review the current match.");
  const pack=availableBatteries(loadNotes(),matches).find(b=>b.id===id);
  if(!pack)return batteryFailure("Choose an available Ready battery.");
  const start=measuredVoltage(starting);
  if(start===null)return batteryFailure("Enter the measured starting voltage (0–20 V).");
  match.checks=CHECK_LABELS.map((_,i)=>Boolean(match.checks?.[i]));
  if(role!=="all")ensureCrew(match);
  match.battery={id:pack.id,label:pack.label,startVoltage:start,endVoltage:"",assignedAt:appNow().toISOString(),returnedAt:""};
  invalidateElectrical(match,{preserveChecks:true});
  if(!writeJson(EVENT_DESK_KEY,desk))return batteryFailure("Could not save assignment. Try again.");
  window.dispatchEvent(new CustomEvent(BATTERY_MATCH_EVENT,{detail:{source:"roster"}}));
  return {ok:true,message:pack.label+" assigned to "+match.label+"."};
}
export function releaseUnusedBattery(id,matchId){
  const role=loadRole();
  if(!canEditBattery(role))return batteryFailure("Electrical manages match batteries.");
  const desk=readJson(EVENT_DESK_KEY,{matches:[]}),match=desk.matches?.find(m=>!m.finished);
  const log=normalizeBatteryLog(match?.battery);
  if(!match||match.id!==matchId||!log||log.id!==id||log.endVoltage)return batteryFailure("Match or battery assignment changed.");
  match.checks=CHECK_LABELS.map((_,i)=>Boolean(match.checks?.[i]));
  if(role!=="all")ensureCrew(match);
  delete match.battery;
  invalidateElectrical(match);
  if(!writeJson(EVENT_DESK_KEY,desk))return batteryFailure("Could not release battery. Try again.");
  window.dispatchEvent(new CustomEvent(BATTERY_MATCH_EVENT,{detail:{source:"roster"}}));
  return {ok:true,message:log.label+" released unused. Select a battery and measure again."};
}
export function returnMatchBattery(id,matchId,ending){
  if(!canEditBattery(loadRole()))return batteryFailure("Electrical manages match batteries.");
  const context=outstandingBatteryAssignments().get(id);
  if(!context||context.match.id!==matchId)return batteryFailure("Battery assignment changed. Review the match.");
  if(measuredVoltage(ending)===null)return batteryFailure("Enter the actual ending voltage (0–20 V).");
  const result=saveBatteryReadings(id,matchId,context.log.startVoltage,ending);
  return result.ok?{ok:true,message:context.log.label+" returned to charger for "+context.match.label+"."}:result;
}

// The roster is the sole voltage-entry surface. A genuine pre-match reading
// is staged until assignment, then the readings belong to that match log.
// Old single-voltage records are retained for reference, never promoted to start.
export function batteryReadingContext(item, matches = matchBatteryLogs()) {
  const active = outstandingBatteryAssignments(matches).get(item.id);
  if (active) return active;
  if (item.status === "ready") return null;
  return matches.map(match => ({ match, log: normalizeBatteryLog(match.battery) }))
    .filter(x => x.log?.id === item.id && x.log.endVoltage)
    .sort((a,b) => (Date.parse(b.log.returnedAt)||0) - (Date.parse(a.log.returnedAt)||0))[0] || null;
}
export function saveBatteryReadings(id, matchId, starting, ending, {completeMatch=false}={}) {
  const notes = loadNotes(), item = notes.batteries.find(b => b.id === id);
  const fail = message => ({ok:false,message});
  if (!item) return fail("Battery no longer exists.");
  const start = measuredVoltage(starting), end = measuredVoltage(ending);
  if (start === null || (String(ending).trim() && end === null)) return fail("Enter measured voltages from 0–20 V.");
  const desk = readJson(EVENT_DESK_KEY,{matches:[]});
  const context = batteryReadingContext(item, desk.matches || []);
  if ((context?.match.id || "") !== matchId) return fail("Battery assignment changed. Refresh and try again.");
  if (completeMatch && (!context || context.log.endVoltage || end===null || context.match.finished ||
      desk.matches.find(m=>!m.finished)?.id!==matchId || start!==context.log.startVoltage)) {
    return fail("Match or battery changed. Return to Event Desk and try again.");
  }
  if (!context) {
    if (item.status !== "ready" || item.flagged || !healthAllowsCharged(notes,id) || end !== null) return fail("Only a Ready battery can record a new starting voltage.");
    item.nextStartVoltage = start; item.voltage = start;
    return saveNotes(notes) ? {ok:true,message:"Starting voltage saved. Assign it in Electrical when a match is available."} : fail("Could not save starting voltage.");
  }
  const {match,log} = context;
  if (log.endVoltage && end === null) return fail("Keep the recorded ending voltage, or correct it.");
  if (!log.endVoltage && end !== null) {
    // Save Charging first: if the match write fails, the pack stays reserved.
    item.voltage=end; item.status="charging"; delete item.nextStartVoltage;
    if (!saveNotes(notes)) return fail("Could not save battery status. Retry.");
  }
  if (!match.finished && start !== log.startVoltage && Array.isArray(match.checks)) invalidateElectrical(match);
  match.battery={...log,startVoltage:start,endVoltage:end ?? "",returnedAt:log.returnedAt || (end !== null ? appNow().toISOString() : "")};
  if(completeMatch)match.finished=true;
  if (!writeJson(EVENT_DESK_KEY,desk)) return fail("Could not save match readings. Retry.");
  window.dispatchEvent(new CustomEvent(BATTERY_MATCH_EVENT,{detail:{source:"roster"}}));
  return {ok:true,message:completeMatch?"Ending voltage saved; match completed.":end !== null ? "Match readings saved." : "Starting voltage saved."};
}

const SEVERITY = { ok: 0, pending: 1, "in-progress": 2, flagged: 3 };

/**
 * What the 3D viewer shows for each robot part: the worst state among its open
 * tasks, plus how many tasks are open.
 * @returns {Record<string, {state: "ok"|"pending"|"in-progress"|"flagged", open: number, tasks: object[]}>}
 */
export function summarizeParts(notes = loadNotes()) {
  const summary = {};
  for (const task of notes.tasks) {
    if (!task.partId || task.status === "completed") continue;
    const entry = (summary[task.partId] ||= { state: "ok", open: 0, tasks: [] });
    entry.open += 1;
    entry.tasks.push(task);
    const state = task.flagged ? "flagged" : task.status;
    if (SEVERITY[state] > SEVERITY[entry.state]) entry.state = state;
  }
  return summary;
}

/** Counts shown on the section tabs. */
export function sectionCounts(notes = loadNotes()) {
  return {
    tasks: { open: notes.tasks.filter((t) => t.status !== "completed").length, flagged: notes.tasks.filter((t) => t.flagged).length },
    batteries: { open: notes.batteries.filter((b) => effectiveHealth(notes,b.id)!=="retired"&&b.status !== "ready").length, flagged: notes.batteries.filter((b) => effectiveHealth(notes,b.id)!=="retired"&&b.flagged).length },
    checkins: { open: notes.checkins.filter((c) => !c.completed).length, flagged: notes.checkins.filter((c) => c.flagged).length },
  };
}
