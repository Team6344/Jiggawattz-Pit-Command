// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
// Portable read-only Scout observations, entirely separate from the pit journal.
import { idb } from "../core/idb.js";
import { allianceTeams, opponentTeams, normalizeStations } from "./fieldPlan.js";

export const SCOUT_FORMAT = "org.team6344.jigga.scouting";
export const SCOUT_VERSION = 1;
export const SCOUT_MAX_BYTES = 8 * 1024 * 1024;
export const SCOUT_CACHE_KEY = "scouting-confirmed-v1";
const CACHE_KEY = SCOUT_CACHE_KEY;
const EVENT_RE = /^[A-Z0-9][A-Z0-9 _-]{0,39}$/;
const MATCH_RE = /^[A-Z0-9][A-Z0-9-]{0,19}$/;
const ID_RE = /^[a-zA-Z0-9-]{1,64}$/;
const STATIONS = ["R1", "R2", "R3", "B1", "B2", "B3"];
const TYPES = ["count", "boolean", "choice", "text"];
const PHASES = ["Auto", "Teleop", "Endgame", "General"];
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const shape = (value, keys, extra = []) => object(value) &&
  keys.every(key => Object.hasOwn(value, key)) &&
  Object.keys(value).every(key => keys.includes(key) || extra.includes(key));
const cleanText = (value, max) => typeof value === "string" && value.length <= max &&
  value.trim().length > 0;
const requireValid = (condition, message) => { if (!condition) throw Error(message); };
export function canonicalEventCode(value) {
  const normalized = typeof value === "string" ? value.trim().toUpperCase() : "";
  return EVENT_RE.test(normalized) ? normalized : null;
}

// Local manual events use the explicit Competition event name, not a guessed
// location/year. TBA-imported match IDs carry their exact event key. A mixed
// set of TBA events is ambiguous, even if an event name happens to match.
export function scoutingEventCode(desk) {
  const queue = Array.isArray(desk?.matches) ? desk.matches : [];
  const prefix = id => typeof id === "string" ? id.trim().match(/^(\d{4}[a-z0-9]{1,26})_(?:qm\d+|(?:ef|qf|sf|f)\d+m\d+)$/i)?.[1].toUpperCase() || null : null;
  const keys = new Set(queue.map(m => prefix(m.id)).filter(Boolean));
  if (keys.size > 1) return null;
  const fromName = canonicalEventCode(desk?.name), fromMatches = [...keys][0] || null;
  if (!fromMatches) return fromName;
  if (fromName && /^\d{4}[A-Z0-9]{1,26}$/.test(fromName) && fromName !== fromMatches) return null;
  const next = queue.find(m => !m.finished);
  // History does not establish a new manual match's event. Require the
  // exact code to be entered by Drive/Admin or refuse to show old data.
  if ((!next || !prefix(next.id)) && fromName !== fromMatches) return null;
  return fromMatches;
}

function validateField(raw) {
  requireValid(shape(raw, ["id", "label", "type", "phase"], ["options"]), "Invalid scouting field.");
  const { id, label, type, phase, options } = raw;
  requireValid(typeof id === "string" && ID_RE.test(id) && cleanText(label, 100) &&
    TYPES.includes(type) && PHASES.includes(phase), "Invalid scouting field.");
  if (type === "choice") {
    requireValid(Array.isArray(options) && options.length >= 2 && options.length <= 15 &&
      options.every(v => cleanText(v, 60)) && new Set(options).size === options.length, "Invalid scouting choices.");
  } else requireValid(!Object.hasOwn(raw, "options"), "Unexpected scouting choices.");
  return { id, label, type, phase, ...(type === "choice" ? { options: [...options] } : {}) };
}
function validateForm(raw) {
  requireValid(shape(raw, ["id", "name", "revision", "fields"]) && raw.id === "game-form" &&
    cleanText(raw.name, 100) && typeof raw.revision === "string" && ID_RE.test(raw.revision) &&
    Array.isArray(raw.fields) && raw.fields.length <= 40, "Invalid scouting form.");
  const fields = raw.fields.map(validateField);
  requireValid(new Set(fields.map(field => field.id)).size === fields.length, "Duplicate scouting field IDs.");
  return { id: raw.id, name: raw.name, revision: raw.revision, fields };
}
function validAnswer(field, value) {
  // Only explicit null means not observed. False and zero remain real data.
  if (value === null) return true;
  if (field.type === "count") return Number.isInteger(value) && value >= 0 && value <= 9999;
  if (field.type === "boolean") return typeof value === "boolean";
  if (field.type === "choice") return field.options.includes(value);
  return typeof value === "string" && value.length <= 500;
}
export function validateScoutingSnapshot(raw) {
  requireValid(shape(raw, ["format", "version", "eventCode", "exportedAt", "reports"]) &&
    raw.format === SCOUT_FORMAT && raw.version === SCOUT_VERSION, "Choose a JiggaScout confirmed-report transfer (version 1).");
  requireValid(typeof raw.eventCode === "string" && EVENT_RE.test(raw.eventCode), "Invalid scouting event code.");
  requireValid(typeof raw.exportedAt === "string" && Number.isFinite(Date.parse(raw.exportedAt)) && new Date(raw.exportedAt).toISOString() === raw.exportedAt, "Invalid scouting export timestamp.");
  requireValid(Array.isArray(raw.reports) && raw.reports.length <= 3000, "Too many scouting reports.");
  const ids = new Set();
  const teams = new Set();
  const forms = new Map();
  const reports = raw.reports.map(report => {
    requireValid(shape(report, ["id", "matchKey", "teamNumber", "station", "form", "answers", "notes"]) &&
      typeof report.matchKey === "string" && MATCH_RE.test(report.matchKey) && STATIONS.includes(report.station) &&
      report.id === report.matchKey + ":" + report.station && Number.isInteger(report.teamNumber) &&
      report.teamNumber >= 1 && report.teamNumber <= 99999 && typeof report.notes === "string" && report.notes.length <= 2000, "Invalid scouting report.");
    requireValid(!ids.has(report.id), "Duplicate report (match and station).");
    ids.add(report.id);
    const matchTeam = report.matchKey + ":" + report.teamNumber;
    requireValid(!teams.has(matchTeam), "Duplicate robot in the same match.");
    teams.add(matchTeam);
    const form = validateForm(report.form);
    const encodedForm = JSON.stringify(form);
    requireValid(!forms.has(form.revision) || forms.get(form.revision) === encodedForm, "Conflicting definitions for a game form revision.");
    forms.set(form.revision, encodedForm);
    requireValid(shape(report.answers, form.fields.map(field => field.id)), "Scouting answers must match the saved form.");
    const answers = Object.fromEntries(form.fields.map(field => {
      const value = report.answers[field.id];
      requireValid(validAnswer(field, value), "Invalid answer for " + field.label + ".");
      return [field.id, value];
    }));
    return { id: report.id, matchKey: report.matchKey, teamNumber: report.teamNumber, station: report.station, form, answers, notes: report.notes };
  });
  reports.sort((a, b) => compareMatches(a.matchKey, b.matchKey) || STATIONS.indexOf(a.station) - STATIONS.indexOf(b.station));
  return { format: SCOUT_FORMAT, version: SCOUT_VERSION, eventCode: raw.eventCode, exportedAt: raw.exportedAt, reports };
}

export function parseScoutingText(text) {
  requireValid(typeof text === "string" && text.length <= SCOUT_MAX_BYTES &&
    new TextEncoder().encode(text).length <= SCOUT_MAX_BYTES, "Scouting transfer exceeds 8 MiB.");
  let raw;
  try { raw = JSON.parse(text.replace(/^\ufeff/, "")); }
  catch { throw Error("Invalid scouting JSON."); }
  return validateScoutingSnapshot(raw);
}

export function assertScoutingEvent(snapshot, expectedCode) {
  requireValid(Boolean(expectedCode), "Set an unambiguous competition event code in Grid (Competition event name), or import a TBA schedule first.");
  requireValid(snapshot.eventCode === canonicalEventCode(expectedCode), "Event mismatch: Grid " + expectedCode + ", Scout " + snapshot.eventCode + ". No data changed.");
}

export function compareScoutingSnapshot(incoming, current) {
  if (!current || current.eventCode !== incoming.eventCode) return "replace";
  const oldTime = Date.parse(current.exportedAt), newTime = Date.parse(incoming.exportedAt);
  if (newTime < oldTime) throw Error("Older Scout export. No data changed; export a fresh copy.");
  if (newTime === oldTime) {
    if (JSON.stringify(incoming) === JSON.stringify(current)) return "same";
    throw Error("Conflicting Scout exports have the same timestamp. No data changed; export a fresh copy.");
  }
  return "replace";
}

// The snapshot is a single record in the existing large-data cache store.
// One read-write transaction compares and replaces; a quota or concurrent
// import cannot erase a previously committed snapshot. No pit sync or backup
// journal writes occur.
export async function saveScoutingSnapshot(snapshot, expectedCode, isCurrent = () => true, authorizeReplace = () => true) {
  const incoming = validateScoutingSnapshot(snapshot);
  requireValid(new TextEncoder().encode(JSON.stringify(incoming)).length <= SCOUT_MAX_BYTES, "Scouting transfer exceeds 8 MiB.");
  assertScoutingEvent(incoming, expectedCode);
  return idb.update("snapshots", CACHE_KEY, old => {
    requireValid(isCurrent(), "Current event or tablet role changed. No scouting data changed.");
    const comparison = compareScoutingSnapshot(incoming, old);
    if (comparison === "same") return { result: "same" };
    requireValid(authorizeReplace(old), "Scouting import canceled. No data changed.");
    requireValid(isCurrent(), "Current event or tablet role changed. No scouting data changed.");
    return { value: incoming, result: "replaced" };
  });
}

export async function readScoutingSnapshot(expectedCode) {
  if (!expectedCode) return null;
  const raw = await idb.get("snapshots", CACHE_KEY);
  if (!raw || raw.eventCode !== canonicalEventCode(expectedCode)) return null;
  return validateScoutingSnapshot(raw);
}
export async function clearScoutingSnapshot(expectedCode, isCurrent = () => true) {
  return idb.update("snapshots", CACHE_KEY, old => {
    requireValid(isCurrent(), "Current event or tablet role changed. No scouting data changed.");
    return old?.eventCode === canonicalEventCode(expectedCode) ? { remove: true, result: true } : { result: false };
  });
}

export function scoutingFreshness(snapshot, now = Date.now()) {
  if (!snapshot) return "missing";
  const age = now - Date.parse(snapshot.exportedAt);
  return age < -5 * 60 * 1000 ? "clock" : age > 30 * 60 * 1000 ? "stale" : "recent";
}

function matchOrder(key) {
  const m = key.match(/^(QM?|EF|QF|SF|F)(\d+)(?:-?(?:M)?(\d+))?$/);
  if (!m) return [9, 0, 0];
  return [["Q", "QM"].includes(m[1]) ? 0 : ["EF", "QF", "SF", "F"].indexOf(m[1]) + 1, Number(m[2]), Number(m[3] || 0)];
}
export function compareMatches(a, b) {
  const x = matchOrder(a), y = matchOrder(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.localeCompare(b, "en", { numeric: true });
}

export function scheduledScoutingTeams(match, ownTeam) {
  if (!match) return [];
  const stations = normalizeStations(match.stations);
  const seen = new Set();
  const ally = allianceTeams(match, ownTeam), opponents = opponentTeams(match);
  const entries = [];
  for (const [side, fallback, actual] of [["Allied", ally, match.alliance], ["Opposing", opponents, match.alliance === "red" ? "blue" : match.alliance === "blue" ? "red" : null]]) {
    const ordered = actual && stations ? stations[actual] : null;
    // Explicit station slots are never invented. Fill incomplete slots with
    // scheduled teams lacking an explicit assignment, and mark them unknown.
    const members = ordered ? [...ordered.filter(Boolean), ...fallback.filter(team => team && !ordered.includes(team))] : fallback;
    for (const raw of members.slice(0, 3)) {
      const teamNumber = /^\d{1,5}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
      if (teamNumber && seen.has(teamNumber)) continue;
      if (teamNumber) seen.add(teamNumber);
      const index = ordered?.indexOf(raw) ?? -1;
      entries.push({ teamNumber, side, station: actual && index >= 0 && raw ? actual[0].toUpperCase() + (index + 1) : null });
    }
    while (entries.filter(entry => entry.side === side).length < 3) entries.push({ teamNumber: null, side, station: null });
  }
  return entries;
}

export function summarizeScoutingTeam(snapshot, teamNumber) {
  const reports = (snapshot?.reports || []).filter(report => report.teamNumber === teamNumber)
    .sort((a, b) => compareMatches(a.matchKey, b.matchKey));
  const groups = new Map();
  for (const report of reports) {
    if (!groups.has(report.form.revision)) groups.set(report.form.revision, { form: report.form, reports: [] });
    groups.get(report.form.revision).reports.push(report);
  }
  const revisions = [...groups.values()].map(group => ({
    ...group,
    metrics: group.form.fields.map(field => {
      const observed = group.reports.map(report => report.answers[field.id]).filter(value => value !== null && !(field.type === "text" && value === ""));
      const base = { field, observed: observed.length, total: group.reports.length };
      if (field.type === "count") return { ...base, mean: observed.length ? observed.reduce((sum, n) => sum + n, 0) / observed.length : null, recent: observed.slice(-3) };
      if (field.type === "boolean") return { ...base, yes: observed.filter(Boolean).length };
      if (field.type === "choice") return { ...base, choices: field.options.map(value => ({ value, count: observed.filter(v => v === value).length })) };
      return base;
    }),
  })).sort((a, b) => compareMatches(b.reports.at(-1).matchKey, a.reports.at(-1).matchKey));
  return { teamNumber, reportCount: reports.length, revisions, reports };
}
