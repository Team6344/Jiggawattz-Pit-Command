// Small safe wrappers around localStorage. Private browsing, quota errors and
// corrupted JSON must never take the whole pit display down.

export function readString(key, fallback = null) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

export function writeString(key, value) {
  try {
    localStorage.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

export function readJson(key, fallback = null) {
  const raw = readString(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// Revision token for local pit records. It changes only after a successful
// actual write; the Android foreground scheduler polls this small token.
export const PIT_RECORDS_EVENT = "jiggagrid:pit-records-changed";
export const PIT_REVISION_KEY = "pitCommand.localRevision.v1";
export function pitRevision() { return readString(PIT_REVISION_KEY, "0"); }
export function markPitRevision(key) {
  const ok=writeString(PIT_REVISION_KEY,globalThis.crypto?.randomUUID?.() || String(Date.now()));
  if(ok && typeof window!=="undefined")window.dispatchEvent(new CustomEvent(PIT_RECORDS_EVENT,{detail:key}));
  return ok;
}
export function writeJson(key, value) {
  try {
    const encoded = JSON.stringify(value);
    const tracked = key === "pitNotes" || key === "team6344-event-desk-v1";
    const changed = tracked && readString(key) !== encoded;
    const ok = writeString(key, encoded);
    if (ok && changed) {
      writeString(PIT_REVISION_KEY, globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`);
      // UI refresh and native wake-up are hints; a saved record is authoritative.
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PIT_RECORDS_EVENT, {detail:key}));
    }
    return ok;
  } catch {
    return false;
  }
}

export function removeKey(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
