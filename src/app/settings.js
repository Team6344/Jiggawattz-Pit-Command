// Settings: loading saved values into config and the form, saving them back,
// and the small amount of wiring the Settings panel needs.

import {
  config,
  stateManager,
  dataSources,
  registry,
  devCardRuntime,
  renderLayout,
} from "./context.js";
import { displayMessage } from "../core/notifications.js";
import { readString, readJson, writeString, removeKey, markPitRevision } from "../core/storage.js";
import { getNow, parseTestDate } from "../core/clock.js";
import { migrateHiddenList, migrateLayout } from "../core/layoutMigration.js";
import { detectConfigurableSettings } from "../data/cardCatalog.js";
import { getCardSettingValues } from "./cardSettings.js";
import { getData } from "./polling.js";
import { refreshProfileUI } from "./profiles.js";
import { loadRole, saveRole, ROLES, normalizeRole, canManageMatch, isConduitManaged, ROLE_EVENT } from "../core/pitRoles.js";
import { getCustomColors } from "./customColors.js";
import { loadCardAppearance } from "./cardAppearance.js";
import { applySiteStyle } from "./siteStyles.js";
import { updateTimeDisplay } from "./clock.js";
import { OPEN_SETTINGS_EVENT } from "../ui/emptyState.js";
import { updateNextMatchBanner } from "./nextMatchBanner.js";
import { loadOrientation, setPortraitMode } from "./orientation.js";
import { loadTouchSize, saveTouchSize, nativeSettingsAvailable, requestNativeSettings } from "./touchSize.js";
import { getEventName, setEventName, getScoutingDesk } from "../cards/builtin/eventDeskCard.js";
import {paintInternetStatus} from "../core/internetStatus.js";
import {selectedTbaCode,saveTbaCode,saveLocalTbaReadKey,readTbaKeyFile} from "../core/tbaSetup.js";
import { clearApplicationData } from "../core/resetApplication.js";

const $ = (id) => document.getElementById(id);

function applyMotionPreference(enabled) {
  document.documentElement.classList.toggle("motion-effects-disabled", !enabled);
}

function parseJson(key, fallback) {
  return readJson(key, fallback);
}

function registerDeveloperCards() {
  const stored = parseJson("developerCards", null);
  if (!stored || typeof stored !== "object") return;
  config.developerCards = stored;
  for (const [id, def] of Object.entries(stored)) {
    def.settings = def.settings && Object.keys(def.settings).length ? def.settings : detectConfigurableSettings(def.js || "");
    def.settingsValues = getCardSettingValues({ id, ...def });
    registry.register(id, devCardRuntime.createCardDefinition(id, def));
  }
}

function loadRoleField(){
  const role=loadRole();
  $("pitCrewRole").value=role;
  $("pitCrewRoleDescription").textContent=ROLES[role].description;
  $("pitCrewRoleBadge").textContent=ROLES[role].label;
}
function loadEventNameField() {
  const field=$("eventName");
  field.value=getEventName();
  field.disabled=isConduitManaged()||!canManageMatch(loadRole());
  field.dataset.savedName=field.value;
  $("tbaEventCode").value=selectedTbaCode(getScoutingDesk());
  $("tbaEventCode").disabled=isConduitManaged()||!canManageMatch(loadRole());
}

// Never populate the form with a stored credential. Blank means unchanged;
 // removal is a separate deliberate action.
function renderTbaKey(){
  const saved=Boolean(String(config.tbaapikey||"").trim()),field=$("tbaapikey");
  field.value="";field.placeholder=saved?"Key saved — leave blank to keep":"Optional TBA key";
  $("tbaKeyStatus").textContent=saved?"Key saved on this tablet only. Replace by entering a new key.":"No key saved. Stored only on this tablet.";
  $("removeTbaKey").hidden=!saved;
  $("importTbaKey").disabled=isConduitManaged();
}
export function loadSettings() {
  loadEventNameField();
  loadRoleField();
  $("touchSize").value = loadTouchSize();
  const teamNumber = readString("teamNumber", String(config.teamNumber));
  if (teamNumber) {
    config.teamNumber = teamNumber;
    $("teamNumber").value = teamNumber;
    stateManager.update({ teamNumber: Number.parseInt(teamNumber, 10) });
  }
  config.tbaapikey=readString("tbaapikey","");
  renderTbaKey();
  for (const key of ["match13apikey", "autoHideTopBar", "autoHideTopBarDelay", "autoSwapEnabled", "autoSwapInterval", "setupWizardDone", "welcomeDismissed2027", "easterEggsEnabled"]) removeKey(key);

  config.theme = readString("theme", "dark");
  document.documentElement.setAttribute("data-theme", config.theme);

  config.noteAlarmToggle = readString("noteAlarmToggle") === "true";
  config.noteAlarmSound = readString("noteAlarmSound", "alarm1");
  $("noteAlarmToggle").checked = config.noteAlarmToggle;
  $("noteAlarmSound").value = config.noteAlarmSound;

  config.matchAlarmToggle = readString("matchAlarmToggle") !== "false";
  config.matchAlertThreshold = Number.parseInt(readString("matchAlertThreshold", "300"), 10) || 300;
  config.matchAlarmSound = readString("matchAlarmSound", "alarm1");
  $("matchAlarmToggle").checked = config.matchAlarmToggle;
  $("matchAlertThreshold").value = config.matchAlertThreshold;
  $("matchAlarmSound").value = config.matchAlarmSound;

  config.showNextMatchBanner = readString("showNextMatchBanner") !== "false";
  $("showNextMatchBanner").checked = config.showNextMatchBanner;

  config.showCardStatusDots = readString("showCardStatusDots") !== "false";
  $("showCardStatusDots").checked = config.showCardStatusDots;

  config.motionEffects = false;
  applyMotionPreference(config.motionEffects);

  config.gridCols = Number.parseInt(readString("gridCols", config.gridCols), 10) || config.gridCols;
  config.gridRows = Number.parseInt(readString("gridRows", config.gridRows), 10) || config.gridRows;
  config.gridSize = config.gridCols;

  const layout = parseJson("layout", null);
  if (layout && typeof layout === "object") config.layout = migrateLayout(layout);

  const hidden = parseJson("hiddenCards", null);
  config.hiddenSections = Array.isArray(hidden) ? migrateHiddenList(hidden) : [];

  const profiles = parseJson("layoutProfiles", null);
  config.layoutProfiles = profiles && typeof profiles === "object" ? profiles : {};
  for (const profile of Object.values(config.layoutProfiles)) {
    if (!profile || typeof profile !== "object") continue;
    migrateLayout(profile.layout);
    if (Array.isArray(profile.hiddenCards)) profile.hiddenCards = migrateHiddenList(profile.hiddenCards);
  }
  config.activeProfileName = readString("activeProfileName", "Default");

  registerDeveloperCards();

  config.testMode = readString("testMode") === "true";
  config.testDate = readString("testDate", "");
  $("testMode").checked = config.testMode;
  if (config.testDate) $("testDate").value = config.testDate;
  $("testDate").style.display = config.testMode ? "block" : "none";
  const now = getNow(config);
  stateManager.update({ fullDate: now, isTestMode: config.testMode && now !== null });

  loadOrientation();

  refreshProfileUI();
  // The shared suite branding is fixed; keep legacy stored settings intact but inactive.
  for(const key of Object.keys(getCustomColors()))document.documentElement.style.removeProperty(key);
  loadCardAppearance();
  applySiteStyle("classic",false);
}

// Commit only the field the user changed; unrelated or invalid drafts must
// never block a valid change. Native fields have their own acknowledgement.
function feedback(message, error=false) {
  const el=$("settingsFeedback");el.textContent=message;el.classList.toggle("settings-error",error);
}
function persistSetting(key,value) {
  if(!writeString(key,value)){feedback("Could not save this setting.",true);return false;}
  config[key]=value;return true;
}
function refreshData(){dataSources.updateConfig(config);getData();}
function saveField(id){
  const field=$(id);
  if(!field||field.disabled||isConduitManaged()&&["pitCrewRole","eventName","teamNumber","tbaapikey","tbaEventCode"].includes(id))return;
  const old=config[id];let value=field.type==="checkbox"?field.checked:field.value;
  const done=()=>feedback("Saved.");
  switch(id){
    case "pitCrewRole":
      if(!Object.hasOwn(ROLES,value)||!saveRole(value)){feedback("Could not save tablet role.",true);loadRoleField();return;}
      loadRoleField();loadEventNameField();done();return;
    case "eventName":
      if(!canManageMatch(loadRole()))return;
      if(!setEventName(value)){feedback("Export a backup and clear the previous event schedule before changing events. Saved records are unchanged.",true);loadEventNameField();return;}
      loadEventNameField();done();return;
    case "teamNumber":
      value=value.trim();
      if(!/^\d{1,6}$/.test(value)||Number(value)<=0){feedback("Enter a valid team number.",true);return;}
      if(isConduitManaged())return;
      if(!persistSetting(id,value))return;
      if(old!==value)markPitRevision("teamNumber");
      field.value=value;stateManager.update({teamNumber:Number(value)});refreshData();done();return;
    case "tbaEventCode":
      if(!canManageMatch(loadRole())||!saveTbaCode(getScoutingDesk(),value)){feedback("Enter a valid event code matching the current event. Existing matches are protected.",true);loadEventNameField();return;}
      loadEventNameField();done();return;
    case "tbaapikey":
      if(isConduitManaged())return;
      value=value.trim();
      if(!value){renderTbaKey();return;}
      try{saveLocalTbaReadKey(config,value);}catch(e){feedback(e.message,true);return;}
      renderTbaKey();refreshData();done();return;
    case "touchSize":
      // Verify storage rather than displaying a misleading saved status.
      field.value=saveTouchSize(value);
      if(readString("pitCommand.touchSize.v1")!==field.value){feedback("Could not save touch control size.",true);return;}
      done();return;
    case "portraitMode":
      setPortraitMode(value);
      if(readString("portraitMode")!==field.value){feedback("Could not save orientation.",true);return;}
      done();return;
    case "testMode":
    case "testDate": {
      const enabled=$("testMode").checked,date=$("testDate").value.trim();
      $("testDate").style.display=enabled?"block":"none";
      const parts=parseTestDate(date),calendar=parts?new Date(parts.year,parts.month,parts.day):null;
      if(enabled&&(!calendar||calendar.getFullYear()!==parts.year||calendar.getMonth()!==parts.month||calendar.getDate()!==parts.day)){feedback("Enter a valid test date, e.g. 2026-04-26.",true);return;}
      // Date first, then enable. Disabling retains no stale test date.
      if(enabled&&!writeString("testDate",date)){feedback("Could not save test date.",true);return;}
      if(!persistSetting("testMode",enabled))return;
      config.testDate=enabled?date:"";if(!enabled){removeKey("testDate");$("testDate").value="";}
      const now=getNow(config);stateManager.update({fullDate:now,isTestMode:enabled&&now!==null});
      updateTimeDisplay();updateNextMatchBanner();refreshData();done();return;
    }
    case "matchAlertThreshold":
      value=Number(value);
      if(!field.value||!Number.isInteger(value)||!field.checkValidity()){feedback("Choose a lead time from 30–600 seconds.",true);return;}
      break;
    case "noteAlarmToggle":case "noteAlarmSound":case "matchAlarmToggle":
    case "matchAlarmSound":case "showNextMatchBanner":case "showCardStatusDots":break;
    default:return;
  }
  if(!persistSetting(id,value))return;
  if(id==="showCardStatusDots"&&old!==value)renderLayout();
  if(id==="showNextMatchBanner")updateNextMatchBanner();
  dataSources.updateConfig(config);done();
}

import {setupChecklistEditor} from "./checklistSettings.js";
import { setupNativeSettings } from "./nativeSettings.js";

export function setupSettingsListeners() {
  const panel = $("settingscontainer");
  const header = $("header");
  const testMode = $("testMode");
  const testDate = $("testDate");
  const measureHeader = () => document.documentElement.style.setProperty("--header-height", `${header.offsetHeight}px`);
  measureHeader();
  if ("ResizeObserver" in window) new ResizeObserver(measureHeader).observe(header);
  window.addEventListener("resize", measureHeader);
  testMode.addEventListener("change", () => {
    testDate.style.display = testMode.checked ? "block" : "none";
  });

  const native = setupNativeSettings(panel);
  setupChecklistEditor();
  window.addEventListener(ROLE_EVENT,()=>{loadRoleField();loadEventNameField();if(isConduitManaged()){$("pitCrewRole").disabled=true;$("eventName").disabled=true;}});
  $("importTbaKey").addEventListener("click",()=>{if(!isConduitManaged())$("tbaKeyFile").click();});
  $("tbaKeyFile").addEventListener("change",async()=>{
    const field=$("tbaKeyFile"),file=field.files?.[0];field.value="";
    if(!file||isConduitManaged())return;
    try{const key=await readTbaKeyFile(file);if(isConduitManaged())return;saveLocalTbaReadKey(config,key);renderTbaKey();refreshData();feedback("TBA read key imported and saved locally.");}catch(e){feedback(e.message,true);}
  });
  $("removeTbaKey").addEventListener("click",()=>{
    if(isConduitManaged())return;
    native.confirmAction("Remove the saved TBA read key from this tablet? Offline pit data and cached public results remain.",()=>{
      if(!persistSetting("tbaapikey",""))return;
      renderTbaKey();refreshData();feedback("Saved.");
    });
  });

  function closePanel(){
    panel.style.display="none";
    if($("roleChecklistSettings"))$("roleChecklistSettings").hidden=true;
    resetConfirmation();
    native.close();
  }
  function openPanel(group) {
    paintInternetStatus(panel);
    if(panel.style.display!=="flex"){
      $("touchSize").value = loadTouchSize();
      loadEventNameField();
      loadRoleField();
      // Discard uncommitted invalid web drafts on reopen; saved choices remain.
      for(const id of ["teamNumber","noteAlarmToggle","noteAlarmSound","matchAlarmToggle","matchAlertThreshold","matchAlarmSound","showNextMatchBanner","showCardStatusDots","testMode","testDate"]){
        const el=$(id);if(el.type==="checkbox")el.checked=Boolean(config[id]);else el.value=config[id]??"";
      }
      $("testDate").style.display=config.testMode?"block":"none";
      renderTbaKey();feedback("");
    }
    panel.style.display="flex";
    native.open();
    const target=panel.querySelector("[data-settings-group='"+group+"']");
    if(target)target.scrollIntoView?.({block:"start"});
  }
  window.JiggaGridOpenSettings=group=>openPanel(["event","identity","connections","files","display","about","advanced","alerts","offline"].includes(group)?group:"identity");
  window.JiggaGridCloseSettings=closePanel;
  $("settingsBtn").addEventListener("click", () => panel.style.display==="flex"?closePanel():openPanel("identity"));
  $("closeSettingsBtn")?.addEventListener("click",closePanel);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel.style.display === "flex" && !document.querySelector(".active")) closePanel();
  });
  for(const id of ["pitCrewRole","eventName","teamNumber","tbaapikey","tbaEventCode","touchSize","portraitMode","testMode","testDate","matchAlertThreshold","noteAlarmToggle","noteAlarmSound","matchAlarmToggle","matchAlarmSound","showNextMatchBanner","showCardStatusDots"]){
    $(id)?.addEventListener("change",()=>saveField(id));
  }
  window.addEventListener(OPEN_SETTINGS_EVENT, () => openPanel("event"));
  function resetConfirmation(){
    const field=$("resetAppConfirm"),btn=$("resetApplicationBtn"),details=$("resetAppDetails");
    if(field)field.value="";if(btn)btn.disabled=true;if(details)details.open=false;if($("resetBluetoothDetails"))$("resetBluetoothDetails").open=false;if($("resetBluetoothConfirm"))$("resetBluetoothConfirm").value="";if($("resetLabBluetooth"))$("resetLabBluetooth").disabled=true;
  }
  $("resetAppConfirm")?.addEventListener("input",()=>{$("resetApplicationBtn").disabled=$("resetAppConfirm").value!=="RESET";});
  function clearResetInput(){$("resetAppConfirm").value="";$("resetApplicationBtn").disabled=true;}
  $("resetAppDetails")?.querySelector("summary")?.addEventListener("click",()=>{if($("resetAppDetails").open)clearResetInput();});
  $("resetAppDetails")?.addEventListener("toggle",()=>{if(!$("resetAppDetails").open)clearResetInput();});
  $("resetApplicationBtn")?.addEventListener("click", async (event) => {
    if(!$("resetAppDetails").open||$("resetAppConfirm").value!=="RESET")return;
    const button=event.currentTarget;button.disabled=true;$("resetAppConfirm").value="";
    if(nativeSettingsAvailable()){
      requestNativeSettings("reset-app",{confirmation:"RESET"});return;
    }
    if(location.hostname==="appassets.androidplatform.net"){
      displayMessage("Native settings unavailable. Reopen the app before resetting.","error");return;
    }
    try {await clearApplicationData();window.location.reload();}
    catch(error){displayMessage(`Application reset was incomplete: ${error.message}`,"error");}
  });

  $("pitCrewRole").addEventListener("change",e=>{
    $("pitCrewRoleDescription").textContent=ROLES[normalizeRole(e.target.value)].description;
  });
  $("errorcontainer").addEventListener("click", (event) => {
    if (event.target.classList.contains("error-exit")) event.target.parentElement.remove();
  });
}
