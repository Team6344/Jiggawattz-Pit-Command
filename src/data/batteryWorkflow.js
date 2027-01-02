// SPDX-License-Identifier: GPL-3.0-only
// Match assignments are the usage log. A battery is reserved until its
// actual ending voltage is recorded, even if its match has been advanced.
import { readJson } from "../core/storage.js";
export const BATTERY_MATCH_EVENT = "jiggagrid:battery-match-changed";
export const EVENT_DESK_KEY = "team6344-event-desk-v1";

export function matchBatteryLogs() {
  return readJson(EVENT_DESK_KEY, {})?.matches || [];
}
export function measuredVoltage(value) {
  const text = String(value ?? "").trim();
  if (!/^\d{1,2}(?:\.\d{1,3})?$/.test(text) || Number(text) > 20) return null;
  return text;
}
export function normalizeBatteryLog(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = String(raw.id ?? "").slice(0, 120);
  const label = String(raw.label ?? "").slice(0, 80);
  const startVoltage = measuredVoltage(raw.startVoltage);
  if (!id.trim() || !label.trim() || startVoltage === null) return null;
  const endVoltage = measuredVoltage(raw.endVoltage) ?? "";
  return { id, label, startVoltage, endVoltage, assignedAt: String(raw.assignedAt ?? "").slice(0,40), returnedAt: endVoltage ? String(raw.returnedAt ?? "").slice(0,40) : "" };
}
export function outstandingBatteryAssignments(matches = matchBatteryLogs()) {
  const result = new Map();
  for (const match of Array.isArray(matches) ? matches : []) {
    const log = normalizeBatteryLog(match.battery);
    if (log && !log.endVoltage) result.set(log.id, { match, log });
  }
  return result;
}
export function batteryUseCount(id, matches = matchBatteryLogs()) {
  return (Array.isArray(matches) ? matches : []).filter(m => m.battery?.id === id && measuredVoltage(m.battery?.endVoltage) !== null).length;
}
export function prioritizeRotation(batteries, matches = matchBatteryLogs()) {
  const lastUsed = new Map();
  for (const match of Array.isArray(matches) ? matches : []) {
    const log = normalizeBatteryLog(match.battery);
    if (log) lastUsed.set(log.id, Math.max(lastUsed.get(log.id) || 0, Date.parse(log.returnedAt || log.assignedAt) || 1));
  }
  return [...batteries].sort((a,b) => (lastUsed.get(a.id)||0)-(lastUsed.get(b.id)||0) || a.label.localeCompare(b.label));
}

// Returns are independent of the active match. Use the exact completed match
// and pack, never the battery currently selected for the next match.
export function pendingBatteryReturns(matches = matchBatteryLogs()) {
  return (Array.isArray(matches) ? matches : []).flatMap(match => {
    const log=normalizeBatteryLog(match.battery);
    return match.finished && log && !log.endVoltage ? [{match,log}] : [];
  });
}
