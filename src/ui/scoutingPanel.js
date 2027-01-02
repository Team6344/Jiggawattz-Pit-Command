import {makeInternetStatus} from "../core/internetStatus.js";
// SPDX-License-Identifier: GPL-3.0-only. Yale Jiggawattz / Team 6344.
import {
  SCOUT_MAX_BYTES, scoutingEventCode, parseScoutingText, saveScoutingSnapshot,
  readScoutingSnapshot, clearScoutingSnapshot, scoutingFreshness,
  scheduledScoutingTeams, summarizeScoutingTeam,
} from "../data/scouting.js";
import { tbaEventKey, readScoutingTba, refreshScoutingTba, scoutingTbaTeam } from "../data/scoutingTba.js";
import {read as readEpa, refresh as refreshEpa} from "../data/statbotics.js";
import {read as readAnalytics, refresh as refreshAnalytics} from "../data/analytics.js";
import {hasRealTbaKey} from "../data/tba.js";
import { PIT_RECORDS_EVENT } from "../core/storage.js";
import { registerPitRefresh } from "../core/pitRefresh.js";

export const SCOUT_FILE_MIME = "application/vnd.team6344.scouting+json";
const el = (tag, className = "", text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const button = (label, action, cls = "desk-button") => {
  const node = el("button", cls, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
};
const fmt = value => value === null || value === undefined ? "—" :
  Number.isInteger(value) ? String(value) : Number(value).toFixed(1);
const stamp = value => new Date(value).toLocaleString();
const sideLabel = entry => entry.station ? (entry.station[0] === "R" ? "Red " : "Blue ") + entry.station[1] + " • " + entry.side : entry.side;
const answerText = value => value === null || value === "" ? "Not observed" : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);
function metricText(metric) {
  if (!metric.observed) return "Not observed (0/" + metric.total + ")";
  if (metric.field.type === "count") return "Avg " + fmt(metric.mean) + " • " + metric.observed + "/" + metric.total + " observed";
  if (metric.field.type === "boolean") return metric.yes + "/" + metric.observed + " yes • " + metric.observed + "/" + metric.total + " observed";
  if (metric.field.type === "choice") return metric.choices.filter(choice => choice.count).map(choice => choice.value + ": " + choice.count).join(" · ") + " • " + metric.observed + "/" + metric.total + " observed";
  return metric.observed + "/" + metric.total + " text observations";
}
function compactMetrics(summary) {
  const metrics = summary.revisions[0]?.metrics || [];
  const selected = [];
  for (const phase of ["Auto", "Teleop", "Endgame"]) {
    const candidates = metrics.filter(m => m.field.phase === phase && m.field.type !== "text");
    const metric = candidates.find(m => m.field.type === "count") || candidates[0];
    if (metric) selected.push(metric);
  }
  for (const metric of metrics) {
    if (selected.length >= 3) break;
    if (metric.field.type !== "text" && !selected.includes(metric)) selected.push(metric);
  }
  return selected;
}
function tbaSummary(tba, team) {
  const data = scoutingTbaTeam(tba, team);
  const out = el("div", "scout-tba-team");
  out.append(el("strong", "", "TBA • Official rankings and alliance results"));
  if (!data || data.rank === null && data.played === null && data.record === null) {
    out.append(el("span", "scout-muted", "No published team data"));
    return out;
  }
  const rank = data.rank === null ? "Rank —" : "Rank " + data.rank + (data.rankedTeams ? "/" + data.rankedTeams : "");
  const record = data.record ? " • " + data.record.wins + "-" + data.record.losses + "-" + data.record.ties + " W-L-T" : "";
  out.append(el("span", "", rank + record));
  if (data.played !== null) out.append(el("span", "", data.played + " played • Alliance avg " + fmt(data.avgAllianceScore)));
  return out;
}
function epaSummary(cache,team){
  const out=el("div","scout-tba-team scout-epa-team");
  out.append(el("strong","","Statbotics • EPA estimate"));
  const row=cache?.teams.find(r=>r.teamNumber===team);
  out.append(el("span","",row?"Total "+fmt(row.total)+" • Auto "+fmt(row.auto)+" • Teleop "+fmt(row.teleop)+" • Endgame "+fmt(row.endgame):"No cached estimate"));
  out.append(el("span","scout-muted",cache?.fetchedAt?(cache.stale?"STALE · ":"")+"Updated "+stamp(cache.fetchedAt):"No cached EPA"));
  return out;
}
function compactPublic(tba,epa,opr,team){
  const out=el("div","scout-tba-team scout-epa-team");const t=scoutingTbaTeam(tba,team),e=epa?.teams.find(r=>r.teamNumber===team),o=opr?.value?.[team];
  out.append(el("span","", "TBA rank "+fmt(t?.rank)+(tba?.stale&&t?" (stale)":"")+" · OPR "+fmt(o?.opr)+(opr?.stale?" (stale)":"")),el("span","", "Statbotics EPA "+fmt(e?.total)+(epa?.stale&&e?" (stale)":"")));return out;
}
function analyticsDetail(orp,ind,team){
  const d=el("div","scout-tba-team");const o=orp?.value?.[team];
  d.append(el("strong","","TBA • Calculated contributions"),el("span","", "OPR "+fmt(o?.opr)+" · DPR "+fmt(o?.dpr)+" · CCWM "+fmt(o?.ccwm)),el("span","scout-muted",orp?(orp.stale?"STALE · ":"")+"Updated "+stamp(orp.at):"No cached OPR"));
  d.append(el("strong","","FRC Analytics • Independent season EPA"),el("span","", "Season "+fmt(ind?.value.season)+" · Event-start "+fmt(ind?.value.eventStart)+" · Uncertainty "+fmt(ind?.value.uncertainty)),el("span","scout-muted",ind?(ind.stale?"STALE · ":"")+"Updated "+stamp(ind.at):"No cached independent rating"));return d;
}
function revisionDetail(group) {
  const section = el("section", "scout-revision");
  section.append(el("h4", "", group.form.name), el("p", "scout-muted", "Form revision " + group.form.revision + " • " + group.reports.length + " confirmed reports; not combined with other revisions."));
  const list = el("div", "scout-metric-grid");
  for (const metric of group.metrics) {
    const cell = el("div", "scout-metric");
    cell.append(el("strong", "", metric.field.label), el("span", "scout-muted", metric.field.phase), el("span", "", metricText(metric)));
    if (metric.recent?.length) cell.append(el("span", "scout-muted", "Last observed: " + metric.recent.join(" → ")));
    list.append(cell);
  }
  section.append(list);
  return section;
}
function reportDetail(report) {
  const details = el("details", "scout-report");
  details.append(el("summary", "", report.matchKey + " • " + report.station));
  const body = el("div", "scout-report-body");
  // Render potentially long histories lazily, only when the user opens a report.
  details.addEventListener("toggle", () => {
    if (!details.open || body.childNodes.length) return;
    body.append(el("p", "scout-muted", report.form.name + " • Revision " + report.form.revision));
    for (const field of report.form.fields) {
      const row = el("p", "scout-answer");
      row.append(el("strong", "", field.label + ": "), el("span", "", answerText(report.answers[field.id])));
      body.append(row);
    }
    if (report.notes) body.append(el("p", "scout-note", "Notes: " + report.notes));
  });
  if (report.notes) details.append(el("p", "scout-note scout-note-preview", report.notes));
  details.append(body);
  return details;
}
export function mountScoutingPanel(panel, { getDesk, config, canAccess }) {
  let alive = true, snapshot = null, selected = null, limit = 12, statusText = "", refreshingEpa=false, refreshingAnalytics=false;
  let lastCode = null, lastDesk = "", loadToken = 0, busy = false, refreshingTba = false, nativeTransfer = null;
  const body = el("div", "scout-panel-body");
  panel.append(body);
  const current = () => alive && panel.isConnected && canAccess();
  const validEvent = code => current() && scoutingEventCode(getDesk()) === code;
  const status = message => { statusText = message; draw(); };
  const refresh = async (force = false) => {
    if (!current()) return;
    const desk = getDesk(), code = scoutingEventCode(desk), match = desk.matches.find(m => !m.finished);
    const deskKey = JSON.stringify([code, tbaEventKey(desk), match?.id, match?.label, match?.alliance, match?.partners, match?.opponents, match?.stations, config.teamNumber]);
    if (!force && deskKey === lastDesk) return;
    lastDesk = deskKey;
    if (!force && code === lastCode) { draw(); return; }
    if (code !== lastCode) { statusText = ""; nativeTransfer = null; snapshot = null; selected = null; limit = 12; }
    lastCode = code;
    const token = ++loadToken;
    draw();
    try {
      const value = await readScoutingSnapshot(code);
      if (token !== loadToken || !validEvent(code)) return;
      snapshot = value;
      draw();
    } catch {
      if (token === loadToken && validEvent(code)) status("Could not read the local Scout cache. Import a fresh backup transfer.");
    }
  };
  const importBytes = async (name, bytes, code) => {
    if (!validEvent(code) || busy) return false;
    busy = true;
    status("Checking confirmed Scout transfer…");
    try {
      if (!/\.json$/i.test(name) || bytes.byteLength > SCOUT_MAX_BYTES) throw Error("Choose a .json Scout transfer no larger than 8 MiB.");
      const incoming = parseScoutingText(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      const outcome = await saveScoutingSnapshot(incoming, code, () => validEvent(code), prior =>
        !prior || window.confirm("Replace the cached Scout transfer for " + prior.eventCode + " with " + incoming.reports.length + " confirmed reports for " + incoming.eventCode + "? Pit records will not change."));
      if (!validEvent(code)) return false;
      snapshot = incoming;
      statusText = outcome === "same" ? "This Scout transfer is already loaded." : "Imported " + incoming.reports.length + " confirmed reports from JiggaScout.";
      return true;
    } catch (error) {
      if (validEvent(code)) statusText = error.message || "Could not import scouting data.";
      return false;
    } finally {
      busy = false;
      if (current()) draw();
    }
  };
  // Android's WebView deliberately blocks content:// access. Its document
  // picker transfers a bounded file in ordered chunks, never as executable JS.
  // The callback exists only while this Junction/Drive view is open.
  window.PitCommandScoutFileTransfer = (kind, id, data, extra) => {
    if (!current()) return false;
    if (kind === "start") {
      if (busy || !lastCode || typeof id !== "string" || id.length > 80 || typeof data !== "string" ||
          !/\.json$/i.test(data) || !Number.isInteger(extra) || extra <= 0 || extra > SCOUT_MAX_BYTES) return false;
      nativeTransfer = { id, name: data, bytes: new Uint8Array(extra), offset: 0, code: lastCode };
      return true;
    }
    const transfer = nativeTransfer;
    if (!transfer || id !== transfer.id || !validEvent(transfer.code)) { nativeTransfer = null; return false; }
    if (kind === "chunk") {
      if (typeof data !== "string" || data.length > 65536 || extra !== transfer.offset) { nativeTransfer = null; return false; }
      try {
        const decoded = atob(data);
        if (!decoded.length || transfer.offset + decoded.length > transfer.bytes.length) throw Error("Invalid file chunk");
        for (let i = 0; i < decoded.length; i++) transfer.bytes[transfer.offset + i] = decoded.charCodeAt(i);
        transfer.offset += decoded.length;
        return true;
      } catch { nativeTransfer = null; return false; }
    }
    nativeTransfer = null;
    if (kind !== "finish" || transfer.offset !== transfer.bytes.length) return false;
    void importBytes(transfer.name, transfer.bytes, transfer.code);
    return true;
  };

  const draw = () => {
    if (!current()) return;
    const desk = getDesk(), code = scoutingEventCode(desk), match = desk.matches.find(m => !m.finished);
    const ownCode = tbaEventKey(desk);
    const tbaCode = ownCode && ownCode.toUpperCase() === code ? ownCode : null;
    const tba = readScoutingTba(tbaCode);
    const epaCode=tbaCode&&/^20[0-9]{2}[a-z0-9]{1,26}$/.test(tbaCode)?tbaCode:null;
    const epa=epaCode?readEpa(epaCode):null;
    const opr=tbaCode?readAnalytics(localStorage,tbaCode,"oprs"):null;
    // Never show a previous event while async load/import is pending.
    const visible = snapshot?.eventCode === code ? snapshot : null;
    const freshness = scoutingFreshness(visible);
    const teams = scheduledScoutingTeams(match, config.teamNumber);
    if (selected && !teams.some(team => team.teamNumber === selected)) { selected = null; limit = 12; }
    const controls = el("div", "scout-controls");controls.append(makeInternetStatus());
    const file = el("input");
    file.type = "file";
    file.accept = SCOUT_FILE_MIME + ",application/json,.json";
    file.hidden = true;
    file.setAttribute("aria-label", "Scout confirmed-report transfer");
    file.addEventListener("change", async () => {
      const chosen = file.files?.[0], selectedCode = code;
      if (!chosen || !validEvent(selectedCode)) return;
      if (chosen.size > SCOUT_MAX_BYTES) { status("Scouting transfer exceeds 8 MiB."); return; }
      try { await importBytes(chosen.name, new Uint8Array(await chosen.arrayBuffer()), selectedCode); }
      catch { if (validEvent(selectedCode)) status("Could not read the Scout transfer."); }
    });
    const importButton = button("Import Scout JSON", () => { if (validEvent(code)) file.click(); }, "desk-button primary");
    importButton.disabled = !code || busy;
    controls.append(importButton, file);
    const clearBox=el("details","role-reset scout-copy-reset");
    const disclosure=el("summary","","Clear local Scout copy…");
    const warning=el("p","scout-warning","Removes only the imported Grid scouting copy for "+(code||"this event")+". JiggaScout reports remain unchanged.");
    const field=el("input");field.type="text";field.maxLength=5;field.autocomplete="off";field.spellcheck=false;field.setAttribute("aria-label","Type CLEAR to confirm");
    const label=el("label","","Type CLEAR to confirm ");label.append(field);
    const clear=button("Clear local Scout copy",async()=>{
      if(!clearBox.open||field.value!=="CLEAR"||!validEvent(code)||!visible||busy)return;
      field.value="";clear.disabled=true;clearBox.open=false;
      try{
        await clearScoutingSnapshot(code,()=>validEvent(code));
        if(validEvent(code)){snapshot=null;selected=null;status("Scout cache cleared. Import a fresh transfer when needed.");}
      }catch(err){if(validEvent(code))status(err.message);}
    });
    clear.classList.add("settings-action-danger");clear.disabled=true;
    field.disabled=!visible||busy;
    const resetClear=()=>{field.value="";clear.disabled=true;};
    field.addEventListener("input",()=>{clear.disabled=field.value!=="CLEAR"||!visible||busy;});
    disclosure.addEventListener("click",()=>{if(clearBox.open)resetClear();});
    clearBox.addEventListener("toggle",()=>{if(!clearBox.open)resetClear();});
    clearBox.append(disclosure,warning,label,clear);controls.append(clearBox);
    const tbaRefresh = button("Refresh TBA", async () => {
      if (!validEvent(code) || !tbaCode || refreshingTba) return;
      refreshingTba = true; status("Refreshing official TBA event data…");
      try {
        const result = await refreshScoutingTba({ eventKey: tbaCode, config, isCurrent: () => validEvent(code) && tbaEventKey(getDesk()) === tbaCode });
        if (validEvent(code)) statusText = result.lastError || "Official TBA data refreshed.";
      } catch (err) { if (validEvent(code)) statusText = err.message; }
      finally { refreshingTba = false; if (current()) draw(); }
    });
    tbaRefresh.disabled = !tbaCode || refreshingTba;
    controls.append(tbaRefresh);
    const epaRefresh=button("Refresh Statbotics EPA",async()=>{
      if(!validEvent(code)||!epaCode||refreshingEpa)return;
      if(!window.confirm("Refresh Statbotics estimates for "+tbaCode.toUpperCase()+"? Only the public event code is sent; no key or Scout data."))return;
      refreshingEpa=true;status("Refreshing Statbotics estimates…");
      try{
        const data=await refreshEpa({eventCode:tbaCode,stillCurrent:()=>validEvent(code)&&tbaEventKey(getDesk())===tbaCode});
        if(validEvent(code))statusText=data.lastError||"Statbotics estimates refreshed.";
      }catch{if(validEvent(code))statusText="Statbotics unavailable.";}
      finally{refreshingEpa=false;if(current())draw();}
    });
    epaRefresh.disabled=!epaCode||refreshingEpa;controls.append(epaRefresh);
    const oprRefresh=button("Refresh TBA OPR",async()=>{
      if(!validEvent(code)||!tbaCode||refreshingAnalytics||!hasRealTbaKey(config))return;
      if(!window.confirm("Retrieve TBA OPR/DPR for "+tbaCode+"? Only the event code and TBA read key are sent to TBA."))return;
      refreshingAnalytics=true;status("Refreshing TBA OPR…");try{await refreshAnalytics({storage:localStorage,event:tbaCode,kind:"oprs",key:String(config.tbaapikey).trim(),current:()=>validEvent(code)&&tbaEventKey(getDesk())===tbaCode});if(validEvent(code))statusText="TBA OPR refreshed.";}catch(e){if(validEvent(code))statusText=e.message;}finally{refreshingAnalytics=false;if(current())draw();}
    });oprRefresh.disabled=!tbaCode||!hasRealTbaKey(config)||refreshingAnalytics;controls.append(oprRefresh);
    const sources = el("div", "scout-sources");
    const scoutSource = el("div", "scout-source");
    scoutSource.append(el("strong", "", "JiggaScout • Observed robot data"));
    if (!code) scoutSource.append(el("span", "scout-warning", "Set Grid's Competition event name to the exact Scout event code, or import an unambiguous TBA schedule."));
    else if (!visible) scoutSource.append(el("span", "scout-warning", "No scouting transfer loaded for " + code + "."));
    else {
      scoutSource.append(el("span", "scout-copy-stamp " + (freshness === "recent" ? "" : "scout-warning"), visible.reports.length + " confirmed reports • Exported " + stamp(visible.exportedAt)));
      scoutSource.append(el("span", "scout-muted scout-freshness-hint", freshness === "clock" ? "Scout clock appears ahead; check both Junction clocks." : freshness === "stale" ? "Stale copy (over 30 minutes). Import a current Scout export." : "Local copy; import again to include newer observations or corrections."));
    }
    const tbaSource = el("div", "scout-source scout-tba-source");
    tbaSource.dataset.freshness = tba ? (tba.stale ? "stale" : "recent") : "missing";
    scoutSource.dataset.freshness = freshness;
    tbaSource.append(el("strong", "", "The Blue Alliance • Official rankings / alliance scores"));
    if (!tbaCode) tbaSource.append(el("span", "scout-muted", "No exact TBA event code. Use an imported TBA schedule or set the event code."));
    else if (!tba) tbaSource.append(el("span", "scout-muted", "No cached official data. Refresh when internet and a TBA read key are available."));
    else tbaSource.append(el("span", tba.stale ? "scout-warning" : "", (tba.stale ? "STALE • " : "") + "Updated " + stamp(tba.fetchedAt)), el("span", "scout-muted", "Alliance results are not individual robot observations."));
    const linkStatus=el("span","scout-link-status scout-muted","Manual file transfer only.");
    scoutSource.append(linkStatus);
    const epaSource=el("div","scout-source scout-epa-source");
    epaSource.dataset.freshness=epa?.fetchedAt?(epa.stale?"stale":"recent"):"missing";
    epaSource.append(el("strong","","Statbotics • Team 6238 mirror · model estimates, not observations"));
    epaSource.append(el("span",epa?.stale?"scout-warning":"scout-muted",epa?.fetchedAt?(epa.stale?"STALE • ":"")+"Updated "+stamp(epa.fetchedAt):"No cached EPA. Refresh when online."));
    if(epa?.lastError)epaSource.append(el("span","scout-warning",epa.lastError));
    sources.append(scoutSource, tbaSource,epaSource);
    const heading = el("div", "scout-match-heading");
    heading.append(el("h3", "", match ? "Next match • " + match.label : "No upcoming match"), el("span", "scout-muted", code ? "Event " + code : "Event not set"));
    const cards = el("div", "scout-team-grid");
    const summaries = new Map();
    for (const team of teams) {
      const summary = summarizeScoutingTeam(visible, team.teamNumber);
      if (team.teamNumber) summaries.set(team.teamNumber, summary);
      const card = button("", () => {
        if (!current()) return;
        selected = team.teamNumber; limit = 12; draw();
        body.querySelector(".scout-team-detail")?.scrollIntoView({ block: "start", behavior: "auto" });
      }, "scout-team " + (team.station?.startsWith("R") ? "scout-red" : team.station?.startsWith("B") ? "scout-blue" : ""));
      card.disabled = !team.teamNumber;
      if (team.teamNumber) {
        card.dataset.teamNumber = String(team.teamNumber);
        card.setAttribute("aria-pressed", String(selected === team.teamNumber));
      }
      card.append(el("span", "scout-side", sideLabel(team)), el("strong", "scout-team-number", team.teamNumber ? "Team " + team.teamNumber : "Team TBD"));
      if (!team.teamNumber) { card.append(el("span", "scout-muted", "Awaiting schedule")); cards.append(card); continue; }
      card.append(el("span", summary.reportCount ? "" : "scout-warning", summary.reportCount ? summary.reportCount + " confirmed Scout " + (summary.reportCount === 1 ? "report" : "reports") : "No confirmed Scout reports"));
      if (summary.revisions.length > 1) card.append(el("span", "scout-muted", "Latest form shown; " + summary.revisions.length + " revisions total."));
      for (const metric of compactMetrics(summary)) {
        card.append(el("span", "scout-compact-metric", metric.field.label + ": " + metricText(metric)));
      }
      card.append(compactPublic(tba,epa,opr,team.teamNumber));
      cards.append(card);
    }
    body.replaceChildren(controls, sources, el("p", "scout-status", statusText), heading);
    body.querySelector(".scout-status").setAttribute("role", "status");
    if (match) body.append(cards);
    else body.append(el("p", "scout-muted", "Add or import a Grid match schedule to compare all six teams."));
    if (selected && summaries.has(selected)) {
      const summary = summaries.get(selected), detail = el("section", "scout-team-detail");
      detail.append(el("h3", "", "Team " + selected + " • Scouting details"));
      if (!summary.reportCount) detail.append(el("p", "scout-warning", "No confirmed observations for this team. Missing data is not zero."));
      for (const group of summary.revisions) detail.append(revisionDetail(group));
      detail.append(el("h4","","Public reference · optional"));
      const teamTba=scoutingTbaTeam(tba,selected),tbaDetail=tbaSummary(tba,selected);
      if(teamTba)tbaDetail.append(el("span","","Average alliance score "+fmt(teamTba.avgAllianceScore)+" • Opponent average "+fmt(teamTba.avgOpponentScore)+" • Average margin "+fmt(teamTba.avgMargin)));
      tbaDetail.append(el("span","scout-muted",tba?(tba.stale?"STALE · ":"")+"Updated "+stamp(tba.fetchedAt):"No cached TBA ranking"));
      detail.append(tbaDetail,epaSummary(epa,selected));
      const team=selected, independent=tbaCode?readAnalytics(localStorage,tbaCode,"rating",team):null;
      detail.append(analyticsDetail(opr,independent,team));
      const refreshIndependent=button("Refresh FRC Analytics EPA",async()=>{
        if(!validEvent(code)||!tbaCode||refreshingAnalytics||selected!==team)return;
        if(!window.confirm("Retrieve independent EPA for Team "+team+" ("+tbaCode.slice(0,4)+")? Only the public team number and year are sent."))return;
        refreshingAnalytics=true;status("Refreshing FRC Analytics…");try{await refreshAnalytics({storage:localStorage,event:tbaCode,kind:"rating",team,current:()=>validEvent(code)&&selected===team&&tbaEventKey(getDesk())===tbaCode});if(validEvent(code))statusText="FRC Analytics refreshed.";}catch(e){if(validEvent(code))statusText=e.message;}finally{refreshingAnalytics=false;if(current())draw();}
      });refreshIndependent.disabled=!tbaCode||refreshingAnalytics;detail.append(refreshIndependent);
      if (summary.reportCount) {
        detail.append(el("h4", "", "Match history • Latest match numbers first"));
        const reports = [...summary.reports].reverse();
        for (const report of reports.slice(0, limit)) detail.append(reportDetail(report));
        if (reports.length > limit) detail.append(button("Show more history (" + Math.min(limit, reports.length) + "/" + reports.length + ")", () => { limit += 12; draw(); }));
      }
      body.append(detail);
    }
  };
  const refreshEvent = () => { void refresh(); };
  window.addEventListener(PIT_RECORDS_EVENT, refreshEvent);
  window.addEventListener("jiggagrid:event-name-changed", refreshEvent);
  const unregister = registerPitRefresh(panel, changes => { if (changes.event) void refresh(); });
  // Freshness status is advisory and changes without resetting the pit screen.
  const timer = setInterval(() => {
    if (!current()) return;
    const desk = getDesk(), code = scoutingEventCode(desk);
    const cached = snapshot?.eventCode === code ? snapshot : null;
    const key = tbaEventKey(desk);
    const tba = key && key.toUpperCase() === code ? readScoutingTba(key) : null;
    const tbaFreshness = tba ? (tba.stale ? "stale" : "recent") : "missing";
    const epa=key&&key.toUpperCase()===code&&/^20[0-9]{2}[a-z0-9]{1,26}$/.test(key)?readEpa(key):null;
    const epaFreshness=epa?.fetchedAt?(epa.stale?"stale":"recent"):"missing";
    if (body.querySelector(".scout-source")?.dataset.freshness !== scoutingFreshness(cached) ||
        body.querySelector(".scout-tba-source")?.dataset.freshness !== tbaFreshness ||
        body.querySelector(".scout-epa-source")?.dataset.freshness !== epaFreshness) draw();
  }, 60_000);
  void refresh(true);
  return () => {
    alive = false; loadToken++; nativeTransfer = null;
    clearInterval(timer); unregister();
    window.removeEventListener(PIT_RECORDS_EVENT, refreshEvent);
    window.removeEventListener("jiggagrid:event-name-changed", refreshEvent);
    delete window.PitCommandScoutFileTransfer;
  };
}
