// Optional TBA event reference data. GPL-3.0-only.
// Separate from pit records and Scout reports: this is a local, event-scoped
// read-only cache of published rankings and alliance results.
import { hasRealTbaKey } from "./tba.js";
import { readJson, writeJson } from "../core/storage.js";

export const SCOUTING_TBA_CACHE_KEY = "jiggagrid.scoutingTba.v1";
export const SCOUTING_TBA_STALE_MS = 15 * 60 * 1000;
const API_BASE = "https://www.thebluealliance.com/api/v3";
const MAX_EVENTS = 4, MAX_RANKINGS = 250, MAX_MATCHES = 1500;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const REFRESH_TIMEOUT_MS = 12_000;
const EVENT_RE = /^\d{4}[a-z0-9]{1,26}$/;
const MATCH_RE = /^(\d{4}[a-z0-9]{1,26})_(?:qm\d+|(?:ef|qf|sf|f)\d+m\d+)$/;
const TEAM_RE = /^frc([1-9]\d{0,4})$/;
const inFlight = new Map();
const safeError = "The Blue Alliance could not be refreshed.";
const switchedError = "Event changed while refreshing The Blue Alliance.";

const normalizedKey = (v) => {
  if (typeof v !== "string") return null;
  const code = v.trim().toLowerCase();
  return EVENT_RE.test(code) ? code : null;
};
const safeInt = (v, min = 0, max = 1_000_000_000) =>
  Number.isSafeInteger(v) && v >= min && v <= max;

export function tbaEventKey(desk) {
  const fromName = normalizedKey(desk?.name);
  const prefixes = new Set();
  const queue = Array.isArray(desk?.matches) ? desk.matches : [];
  for (const match of queue) {
    if (typeof match?.id !== "string") continue;
    const matchKey = MATCH_RE.exec(match.id.trim().toLowerCase());
    if (matchKey) prefixes.add(matchKey[1]);
  }
  // Multiple event prefixes or an explicit disagreeing event code make the
  // active event ambiguous. Do not retrieve or display another event's data.
  if (prefixes.size > 1) return null;
  const fromMatches = [...prefixes][0] || null;
  if (fromName && fromMatches && fromName !== fromMatches) return null;
  const next = queue.find(m => !m.finished);
  // A new manual match after an old imported event is not sufficient evidence
  // for event identity. A manual queue can use its exact TBA event code.
  if (next && !fromName && !(typeof next.id === "string" && MATCH_RE.test(next.id.trim().toLowerCase()))) return null;
  return fromName || fromMatches;
}

const teamNum = (key) => typeof key === "string" && TEAM_RE.test(key)
  ? Number(TEAM_RE.exec(key)[1]) : null;
function record(value) {
  if (value == null) return null;
  if (![value.wins, value.losses, value.ties].every(v => safeInt(v, 0, MAX_MATCHES))) {
    throw Error(safeError);
  }
  return { wins: value.wins, losses: value.losses, ties: value.ties };
}
function ranks(raw, stored = false) {
  const source = stored ? raw : raw?.rankings;
  if (!Array.isArray(source) || source.length > MAX_RANKINGS) throw Error(safeError);
  const seen = new Set();
  return source.map(row => {
    const team = stored ? row?.team : teamNum(row?.team_key);
    const rank = row?.rank;
    if (!safeInt(team, 1, 99_999) || seen.has(team) ||
      !(rank === null || rank === 0 || safeInt(rank, 1, MAX_RANKINGS))) throw Error(safeError);
    seen.add(team);
    return { team, rank: rank || null, record: record(row.record) };
  });
}

function alliance(side, stored) {
  const rawTeams = stored ? side?.teams : side?.team_keys;
  const score = side?.score;
  if (!Array.isArray(rawTeams) || !rawTeams.length || rawTeams.length > 8 ||
      !(score === null || score === -1 || safeInt(score))) throw Error(safeError);
  const teams = rawTeams.map(v => stored ? v : teamNum(v));
  if (!teams.every(t => safeInt(t, 1, 99_999)) || new Set(teams).size !== teams.length) {
    throw Error(safeError);
  }
  return { teams, score: score === -1 ? null : score };
}
function matches(raw, eventKey, stored = false) {
  if (!Array.isArray(raw) || raw.length > MAX_MATCHES) throw Error(safeError);
  const seen = new Set();
  return raw.map(m => {
    const prefix = typeof m?.key === "string" ? MATCH_RE.exec(m.key)?.[1] : null;
    if (prefix !== eventKey || seen.has(m.key) || (!stored && m.event_key !== eventKey)) {
      throw Error(safeError);
    }
    seen.add(m.key);
    const red = alliance(stored ? m.red : m.alliances?.red, stored);
    const blue = alliance(stored ? m.blue : m.alliances?.blue, stored);
    if (red.teams.some(team => blue.teams.includes(team))) throw Error(safeError);
    return { key: m.key, red, blue };
  });
}
const etag = (value) => typeof value === "string" && value.length <= 512 &&
  [...value].every(ch => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127) ? value : null;

function readStored(eventKey) {
  const raw = readJson(SCOUTING_TBA_CACHE_KEY, {});
  const value = raw?.[eventKey];
  if (!value || value.eventKey !== eventKey || !safeInt(value.fetchedAt, 1, Number.MAX_SAFE_INTEGER)) return null;
  try {
    return {
      eventKey, fetchedAt: value.fetchedAt,
      lastError: value.lastError === safeError ? safeError : null,
      rankings: ranks(value.rankings, true),
      matches: matches(value.matches, eventKey, true),
      rankEtag: etag(value.rankEtag), matchEtag: etag(value.matchEtag),
    };
  } catch { return null; }
}
function storeSnapshot(snapshot) {
  const raw = readJson(SCOUTING_TBA_CACHE_KEY, {});
  const keys = Object.keys(raw && typeof raw === "object" ? raw : {});
  const old = keys.filter(k => normalizedKey(k) === k && k !== snapshot.eventKey)
    .map(readStored).filter(Boolean).sort((a,b) => b.fetchedAt - a.fetchedAt)
    .slice(0, MAX_EVENTS - 1);
  return writeJson(SCOUTING_TBA_CACHE_KEY, Object.fromEntries(
    [snapshot, ...old].map(result => [result.eventKey, result]),
  ));
}

function display(snapshot, now, lastError = snapshot.lastError) {
  const { eventKey, fetchedAt, rankings, matches } = snapshot;
  return { eventKey, fetchedAt, lastError, rankings, matches,
    stale: Boolean(lastError) || !Number.isFinite(now) ||
      now < fetchedAt || now - fetchedAt >= SCOUTING_TBA_STALE_MS };
}
export function readScoutingTba(eventKey, { now = Date.now() } = {}) {
  eventKey = normalizedKey(eventKey);
  if (!eventKey) return null;
  const cached = readStored(eventKey);
  return cached ? display(cached, now) : null;
}

async function boundedJson(response) {
  const length = Number(response.headers?.get("Content-Length"));
  if (Number.isFinite(length) && length > MAX_RESPONSE_BYTES) throw Error(safeError);
  if (typeof response.body?.getReader === "function") {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = "", size = 0;
    try {
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_RESPONSE_BYTES) throw Error(safeError);
        text += decoder.decode(value, {stream:true});
      }
      text += decoder.decode();
    } catch (error) {
      try { await reader.cancel(); } catch {}
      throw error;
    } finally { reader.releaseLock(); }
    return JSON.parse(text);
  }
  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > MAX_RESPONSE_BYTES) throw Error(safeError);
  return JSON.parse(text);
}

async function retrieve({ eventKey, endpoint, previous, previousEtag, key, fetchImpl, signal }) {
  const url = API_BASE + "/event/" + eventKey + "/" + endpoint;
  const headers = { "X-TBA-Auth-Key": key };
  if (previousEtag && previous) headers["If-None-Match"] = previousEtag;
  const options = { method:"GET", headers, credentials:"omit", redirect:"error", signal };
  let response;
  try {
    response = await fetchImpl(url, options);
  } catch (err) {
    // Some browser CORS configurations reject If-None-Match. Fall back once,
    // within the same bounded request, without the conditional header.
    if (!headers["If-None-Match"] || signal.aborted || !(err instanceof TypeError)) throw err;
    response = await fetchImpl(url, {...options, headers:{"X-TBA-Auth-Key":key}});
  }
  if (response.status === 304 && previous && previousEtag) return { data:previous, etag:previousEtag };
  if (!response.ok) throw Error(safeError);
  const raw = await boundedJson(response);
  const data = endpoint === "rankings" ? ranks(raw) : matches(raw, eventKey);
  return { data, etag:etag(response.headers?.get("ETag")) };
}

/** Explicitly requested, event-scoped network refresh. Never invoked on load. */
export async function refreshScoutingTba({
  eventKey, config, isCurrent = () => true, fetchImpl = globalThis.fetch, now = () => Date.now(),
} = {}) {
  eventKey = normalizedKey(eventKey);
  if (!eventKey) throw Error("Use an unambiguous TBA event code to refresh rankings.");
  if (!hasRealTbaKey(config)) throw Error("Set your optional TBA read key in Settings.");
  if (!isCurrent()) throw Error(switchedError);
  // Concurrent refreshes are allowed for different events; a newer refresh of
  // the same event supersedes and aborts the old one.
  inFlight.get(eventKey)?.controller.abort();
  const controller = new AbortController(), token = { controller };
  inFlight.set(eventKey, token);
  const current = () => inFlight.get(eventKey) === token && isCurrent();
  const previous = readStored(eventKey);
  const key = String(config.tbaapikey).trim();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Error(safeError));
    }, REFRESH_TIMEOUT_MS);
  });
  try {
    const common = { eventKey, key, fetchImpl, signal:controller.signal };
    const [rankingResult, matchResult] = await Promise.race([
      Promise.all([
        retrieve({...common, endpoint:"rankings", previous:previous?.rankings, previousEtag:previous?.rankEtag}),
        retrieve({...common, endpoint:"matches/simple", previous:previous?.matches, previousEtag:previous?.matchEtag}),
      ]),
      timeout,
    ]);
    if (!current()) throw Error(switchedError);
    if (controller.signal.aborted) throw Error(safeError);
    const fetchedAt = now();
    if (!safeInt(fetchedAt, 1, Number.MAX_SAFE_INTEGER)) throw Error(safeError);
    const updated = {
      eventKey, fetchedAt, lastError:null,
      rankings:rankingResult.data, matches:matchResult.data,
      rankEtag:rankingResult.etag, matchEtag:matchResult.etag,
    };
    if (!storeSnapshot(updated)) throw Error(safeError);
    return display(updated, fetchedAt);
  } catch {
    if (!current()) throw Error(switchedError);
    if (previous) {
      const failed = {...previous, lastError:safeError};
      storeSnapshot(failed);
      return display(failed, now());
    }
    throw Error(safeError);
  } finally {
    clearTimeout(timer);
    controller.abort();
    if (inFlight.get(eventKey) === token) inFlight.delete(eventKey);
  }
}

/** Official TBA team standing and alliance results. Never robot-level scores. */
export function scoutingTbaTeam(snapshot, teamNumber) {
  const team = Number(teamNumber);
  if (!snapshot || !safeInt(team, 1, 99_999)) return null;
  const row = snapshot.rankings.find(r => r.team === team);
  const played = [];
  let scheduled = false;
  for (const match of snapshot.matches) {
    const side = match.red.teams.includes(team) ? "red" :
      match.blue.teams.includes(team) ? "blue" : null;
    if (!side) continue;
    scheduled = true;
    const ours = match[side].score, theirs = match[side === "red" ? "blue" : "red"].score;
    if (ours !== null && theirs !== null) played.push([ours, theirs]);
  }
  const avg = (index) => played.length ? played.reduce((n,m) => n + m[index], 0) / played.length : null;
  const avgAllianceScore = avg(0), avgOpponentScore = avg(1);
  return {
    rank:row?.rank ?? null, rankedTeams:snapshot.rankings.filter(r => r.rank !== null).length || null,
    record:row?.record ?? null, played:scheduled ? played.length : null,
    avgAllianceScore, avgOpponentScore,
    avgMargin:avgAllianceScore === null ? null : avgAllianceScore - avgOpponentScore,
  };
}
