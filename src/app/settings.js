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
import { readString, readJson, writeString, removeKey } from "../core/storage.js";
import { getNow, parseTestDate } from "../core/clock.js";
import { migrateHiddenList, migrateLayout } from "../core/layoutMigration.js";
import { detectConfigurableSettings } from "../data/cardCatalog.js";
import { getCardSettingValues } from "./cardSettings.js";
import { getData } from "./polling.js";
import {
  refreshProfileUI,
  saveCurrentAsProfile,
  switchToProfile,
} from "./profiles.js";
import {
  loadCustomColors,
  setupCustomColorsEditor,
  syncBroadcastColorOptions,
  updateCustomColorPicker,
} from "./customColors.js";
import { loadCardAppearance } from "./cardAppearance.js";
import { getSiteStyle, loadSiteStyle, setupSiteStyleEditor } from "./siteStyles.js";
import { updateTimeDisplay } from "./clock.js";
import { OPEN_SETTINGS_EVENT } from "../ui/emptyState.js";
import { updateNextMatchBanner } from "./nextMatchBanner.js";
import { loadOrientation, setPortraitMode } from "./orientation.js";
import { loadTouchSize, saveTouchSize } from "./touchSize.js";
import { getEventName, setEventName } from "../cards/builtin/eventDeskCard.js";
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

function loadEventNameField() {
  const field=$("eventName");
  field.value=getEventName();
  field.dataset.savedName=field.value;
}

export function loadSettings() {
  loadEventNameField();
  $("touchSize").value = loadTouchSize();
  const teamNumber = readString("teamNumber", String(config.teamNumber));
  if (teamNumber) {
    config.teamNumber = teamNumber;
    $("teamNumber").value = teamNumber;
    stateManager.update({ teamNumber: Number.parseInt(teamNumber, 10) });
  }
  const tbaKey = readString("tbaapikey");
  if (tbaKey) {
    config.tbaapikey = tbaKey;
    $("tbaapikey").value = tbaKey;
  }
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

  config.motionEffects = readString("motionEffects") === "true";
  $("motionEffects").checked = config.motionEffects;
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
  loadCustomColors();
  loadCardAppearance();
  loadSiteStyle();
}

function saveSettings() {
  const previousShowCardStatusDots = config.showCardStatusDots;
  config.teamNumber = $("teamNumber").value.trim();
  config.tbaapikey = $("tbaapikey").value.trim();
  config.noteAlarmToggle = $("noteAlarmToggle").checked;
  config.noteAlarmSound = $("noteAlarmSound").value;
  config.matchAlarmToggle = $("matchAlarmToggle").checked;
  config.matchAlertThreshold = Number.parseInt($("matchAlertThreshold").value, 10) || 300;
  config.matchAlarmSound = $("matchAlarmSound").value;
  config.showNextMatchBanner = $("showNextMatchBanner").checked;
  config.showCardStatusDots = $("showCardStatusDots").checked;
  config.motionEffects = $("motionEffects").checked;
  const testMode = $("testMode").checked;
  const testDate = $("testDate").value.trim();
  if (testMode && !parseTestDate(testDate)) {
    displayMessage("Test Mode needs a date like 2026-04-26.", "error");
    return false;
  }
  const eventName=$("eventName");
  if(eventName.value.trim()!==eventName.dataset.savedName&&!setEventName(eventName.value)){
    displayMessage("Could not save competition event name.","error");
    return false;
  }
  loadEventNameField();
  config.testMode = testMode;
  config.testDate = testMode ? testDate : "";
  $("touchSize").value = saveTouchSize($("touchSize").value);

  stateManager.update({ teamNumber: Number.parseInt(config.teamNumber, 10) || config.teamNumber });

  writeString("teamNumber", config.teamNumber);
  writeString("tbaapikey", config.tbaapikey);
  writeString("theme", config.theme);
  writeString("noteAlarmToggle", config.noteAlarmToggle);
  writeString("noteAlarmSound", config.noteAlarmSound);
  writeString("matchAlarmToggle", config.matchAlarmToggle);
  writeString("matchAlertThreshold", config.matchAlertThreshold);
  writeString("matchAlarmSound", config.matchAlarmSound);
  writeString("showNextMatchBanner", config.showNextMatchBanner);
  writeString("showCardStatusDots", config.showCardStatusDots);
  writeString("motionEffects", config.motionEffects);
  writeString("testMode", config.testMode);
  if (config.testMode) writeString("testDate", config.testDate);
  else removeKey("testDate");

  document.documentElement.setAttribute("data-theme", config.theme);
  applyMotionPreference(config.motionEffects);
  setPortraitMode($("portraitMode").value);
  dataSources.updateConfig(config);
  if (config.showCardStatusDots !== previousShowCardStatusDots) renderLayout();
  updateTimeDisplay();
  updateNextMatchBanner();
  return true;
}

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

  // The gear toggles the panel; Escape closes it without saving.
  $("settingsBtn").addEventListener("click", () => {
    if (panel.style.display !== "flex") {
      $("touchSize").value = loadTouchSize();
      loadEventNameField();
    }
    panel.style.display = panel.style.display === "flex" ? "none" : "flex";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel.style.display === "flex" && !document.querySelector(".active")) {
      panel.style.display = "none";
    }
  });

  $("savebutton").addEventListener("click", () => {
    if (!saveSettings()) return;
    displayMessage("Settings saved.", "message");
    panel.style.display = "none";
    getData();
  });

  window.addEventListener(OPEN_SETTINGS_EVENT, () => {
    $("touchSize").value = loadTouchSize();
    loadEventNameField();
    panel.style.display = "flex";
  });
  $("resetApplicationBtn")?.addEventListener("click", async (event) => {
    const confirmed = confirm(
      "This permanently clears local storage, saved models, event data, and offline caches for this site. Continue?",
    );
    if (!confirmed) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await clearApplicationData();
      window.location.reload();
    } catch (error) {
      button.disabled = false;
      displayMessage(`Application reset was incomplete: ${error.message}`, "error");
    }
  });

  setupCustomColorsEditor($("customColorsModal"));
  setupSiteStyleEditor($("customColorsModal"));
  syncBroadcastColorOptions($("customColorsModal"), getSiteStyle());
  window.addEventListener("pitbeacon:site-style", (event) => {
    syncBroadcastColorOptions($("customColorsModal"), event.detail);
    updateCustomColorPicker();
  });
  $("openAppearanceEditorBtn")?.addEventListener("click", () => {
    const modal = $("customColorsModal");
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    updateCustomColorPicker();
    modal.querySelector("#customColorVariable")?.focus();
  });

  $("saveProfileBtn")?.addEventListener("click", () => {
    const input = $("newProfileName");
    saveCurrentAsProfile(input.value.trim() || config.activeProfileName || "Default");
    input.value = "";
  });

  $("deleteProfileBtn")?.addEventListener("click", () => {
    const name = $("profileSelect").value;
    if (name === "Default") {
      displayMessage("The Default profile can't be deleted.", "error");
      return;
    }
    if (!confirm(`Delete profile "${name}"?`)) return;
    delete config.layoutProfiles[name];
    writeString("layoutProfiles", JSON.stringify(config.layoutProfiles));
    if (config.activeProfileName === name) {
      config.activeProfileName = "Default";
      writeString("activeProfileName", "Default");
    }
    refreshProfileUI();
    displayMessage(`Profile "${name}" deleted.`, "message");
  });

  $("profileSelect")?.addEventListener("change", (event) => switchToProfile(event.target.value));
  $("errorcontainer").addEventListener("click", (event) => {
    if (event.target.classList.contains("error-exit")) event.target.parentElement.remove();
  });
}
