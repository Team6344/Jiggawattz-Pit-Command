// SPDX-License-Identifier: GPL-3.0-only
// Modified by Yale Jiggawattz / Team 6344, 2026-12-22.
// Based on PitBeacon; see LICENSE and NOTICE.md.
// PitBeacon entry point. Everything real lives in the modules imported here;
// this file only registers the built-in cards and starts the app in order.

import "./styles/main.css";
import { installLegalNotices } from "./app/legalNotices.js";
import { installPitSyncApi } from "./core/pitSync.js";
import "./styles/editorBar.css";
import "./styles/themes/shared.css";
import "./styles/themes/classic.css";
import "./styles/themes/competition.css";
import "./styles/themes/broadcast.css";
import "./styles/themes/fit.css";
import "./ui/floatingModal.css";
import "./viewer/viewer.css";
import "@fontsource-variable/rubik";
import "@fontsource-variable/quicksand";

import { registry, sdk, renderLayout } from "./app/context.js";
import { FallbackCard } from "./cards/fallbackCard.js";
import { createEventDeskCard, installBackupApi } from "./cards/builtin/eventDeskCard.js";
import "./styles/pitCommand.css";
import "./styles/setupWizard.css";
import { installSetupWizard } from "./app/setupWizard.js";
import { createMatchCard } from "./cards/builtin/matchCard.js";
import { createLeaderboardCard } from "./cards/builtin/leaderboardCard.js";
import { createPitNotesCard } from "./cards/builtin/pitNotesCard.js";
import { createRobotViewerCard } from "./cards/builtin/robotViewerCard.js";
import { createStatsCard } from "./cards/builtin/statsCard.js";
import { installSidewaysWheel } from "./cards/builtin/autoScroll.js";
import { installNotificationBridge } from "./core/notifications.js";
import { installCrewFullscreen } from "./ui/crewFullscreen.js";
import { installRoleStatus } from "./app/roleStatus.js";
import { startClock } from "./app/clock.js";
import { installTeamDataBridge, restoreSnapshot, startPolling } from "./app/polling.js";
import { initConnectionStatus } from "./app/connectionStatus.js";
import { loadSettings, setupSettingsListeners } from "./app/settings.js";
import { initOrientation } from "./app/orientation.js";
import { initCardStatus } from "./app/cardStatus.js";
import { initNextMatchBanner } from "./app/nextMatchBanner.js";
import { renderReleaseBadge } from "./app/releaseChannel.js";
import { initOfflineStatus, registerServiceWorker, requestPersistentStorage } from "./app/offline.js";

installNotificationBridge();
window.pitbeaconGlobal = sdk;

registry.register("match-card", createMatchCard());
registry.register("event-desk-card", createEventDeskCard());
registry.register("leaderboard-card", createLeaderboardCard());
registry.register("pit-notes-card", createPitNotesCard());
registry.register("robot-viewer-card", createRobotViewerCard());
registry.register("stats-card", createStatsCard());
registry.register("__fallback__", FallbackCard);

function setupHeader() {
  renderReleaseBadge(__APP_VERSION__,document.getElementById("labReleaseBadge"));
  const version = document.getElementById("version");
  if (version) version.textContent = `Version ${__APP_VERSION__}${/-(beta|rc|dev)\./.test(__APP_VERSION__) ? " · LAB TEST ONLY" : ""}`;
  const settingsVersion = document.getElementById("settingsVersion");
  if (settingsVersion) settingsVersion.textContent = `Version ${__APP_VERSION__}${/-(beta|rc|dev)\./.test(__APP_VERSION__) ? " · LAB TEST ONLY" : ""}`;

}

function start() {
  installBackupApi();
  if (window.location.hostname === "appassets.androidplatform.net" && !installPitSyncApi()) return;
  loadSettings();
  setupSettingsListeners();
  setupHeader();
  installRoleStatus();
  installLegalNotices();
  installSidewaysWheel(document.getElementById("container"));
  initOrientation();
  initConnectionStatus();
  initOfflineStatus();

  installTeamDataBridge();
  initNextMatchBanner();
  renderLayout();
  initCardStatus();

  installCrewFullscreen();
  installSetupWizard();
  startClock();
  // Show the last saved event data immediately, then refresh from the network.
  restoreSnapshot().finally(startPolling);

  registerServiceWorker();
  requestPersistentStorage();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
