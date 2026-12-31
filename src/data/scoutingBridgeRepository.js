// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
// Isolated next-Lab prototype. Shared durable cache with manual file fallback;
// no writes to pit peer journals or existing Bluetooth transport.
import { idb } from "../core/idb.js";
import { SCOUT_CACHE_KEY, SCOUT_MAX_BYTES, assertScoutingEvent, compareScoutingSnapshot, validateScoutingSnapshot } from "./scouting.js";

export class BridgeCommitError extends Error {
  constructor(reason, message) { super(message); this.reason = reason; }
}
const fingerprint = raw => raw === undefined ? null : JSON.stringify(raw);
function safeSnapshot(raw, eventCode) {
  if (!raw || raw.eventCode !== eventCode) return null;
  try { return validateScoutingSnapshot(raw); } catch { return null; }
}
export const scoutingBridgeRepository = {
  async read(eventCode) {
    const raw = await idb.get("snapshots", SCOUT_CACHE_KEY);
    return { snapshot: safeSnapshot(raw, eventCode), fingerprint: fingerprint(raw) };
  },
  async commit(candidate, { eventCode, expectedFingerprint, sameContent, isCurrent }) {
    const incoming = validateScoutingSnapshot(candidate);
    assertScoutingEvent(incoming, eventCode);
    if (new TextEncoder().encode(JSON.stringify(incoming)).length > SCOUT_MAX_BYTES)
      throw new BridgeCommitError("INVALID", "Scouting transfer exceeds bound.");
    return idb.update("snapshots", SCOUT_CACHE_KEY, old => {
      // This callback runs inside the single read-write IDB transaction. No
      // async digest is trusted to represent an intervening manual import.
      if (!isCurrent()) throw new BridgeCommitError("BUSY", "Bridge canceled.");
      if (fingerprint(old) !== expectedFingerprint)
        throw new BridgeCommitError("BUSY", "Local Scout copy changed; reconnect or use the manual copy.");
      const previous = safeSnapshot(old, eventCode);
      if (sameContent && previous) return { result: { snapshot: previous, fingerprint: fingerprint(old), changed: false } };
      try { compareScoutingSnapshot(incoming, previous); }
      catch { throw new BridgeCommitError("STALE", "Peer copy is older than or conflicts with the local Scout copy."); }
      if (!isCurrent()) throw new BridgeCommitError("BUSY", "Bridge canceled.");
      return { value: incoming, result: { snapshot: incoming, fingerprint: fingerprint(incoming), changed: true } };
    });
  },
};
