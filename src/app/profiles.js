import { config, renderLayout } from "./context.js";
import { DEFAULT_LAYOUT } from "../../config.js";
import { displayMessage } from "../core/notifications.js";

// Profile management

export function captureCurrentLayoutSnapshot() {
  return {
    gridCols: config.gridCols,
    gridRows: config.gridRows,
    layout: JSON.parse(JSON.stringify(config.layout || {})),
    hiddenCards: [...(config.hiddenSections || [])],
  };
}

export function saveCurrentAsProfile(name) {
  if (name === "Default") {
    delete config.layoutProfiles["Default"];
    localStorage.setItem(
      "layoutProfiles",
      JSON.stringify(config.layoutProfiles),
    );
  }
  const snapshot = captureCurrentLayoutSnapshot();
  config.layoutProfiles[name] = snapshot;
  config.activeProfileName = name;
  localStorage.setItem("layoutProfiles", JSON.stringify(config.layoutProfiles));
  localStorage.setItem("activeProfileName", name);
  refreshProfileUI();
  displayMessage(`Profile "${name}" saved!`, "message");
}

export function deleteLayoutProfile(name) {
  if (!name || name === "Default" || !config.layoutProfiles?.[name]) return false;

  delete config.layoutProfiles[name];
  localStorage.setItem("layoutProfiles", JSON.stringify(config.layoutProfiles));

  if ((config.activeProfileName || "Default") === name) {
    switchToProfile("Default");
  } else {
    refreshProfileUI();
  }

  displayMessage(`Profile "${name}" deleted.`, "message");
  return true;
}

export function saveActiveProfileLayout() {
  const name = config.activeProfileName || "Default";
  const snapshot = captureCurrentLayoutSnapshot();
  config.layoutProfiles[name] = snapshot;
  localStorage.setItem("layoutProfiles", JSON.stringify(config.layoutProfiles));
  localStorage.setItem("activeProfileName", name);
  localStorage.setItem("gridCols", String(config.gridCols));
  localStorage.setItem("gridRows", String(config.gridRows));
  localStorage.setItem("layout", JSON.stringify(config.layout));
  localStorage.setItem("hiddenCards", JSON.stringify(config.hiddenSections || []));
  return snapshot;
}

export function switchToProfile(name) {
  let profile;
  if (name === "Default") {
    profile = config.layoutProfiles.Default || {
      gridCols: 3,
      gridRows: 3,
      layout: structuredClone(DEFAULT_LAYOUT),
      hiddenCards: [],
    };
  } else {
    profile = config.layoutProfiles[name];
  }
  if (!profile) {
    displayMessage(`Profile "${name}" not found.`, "error");
    return;
  }

  config.gridCols = profile.gridCols;
  config.gridRows = profile.gridRows;
  config.gridSize = profile.gridCols;
  config.layout = JSON.parse(JSON.stringify(profile.layout));
  config.hiddenSections = profile.hiddenCards || [];
  config.activeProfileName = name;

  localStorage.setItem("gridCols", config.gridCols);
  localStorage.setItem("gridRows", config.gridRows);
  localStorage.setItem("gridSize", config.gridCols);
  localStorage.setItem("layout", JSON.stringify(config.layout));
  localStorage.setItem("hiddenCards", JSON.stringify(config.hiddenSections));
  localStorage.setItem("activeProfileName", name);

  renderLayout();
  refreshProfileUI();
}

export function refreshProfileSelect(sel) {
  sel.innerHTML = `<option value="Default">Default</option>`;
  Object.keys(config.layoutProfiles)
    .filter((name) => name !== "Default")
    .forEach((name) => {
      const opt = document.createElement("option");
      opt.value = name;
      opt.textContent = name;
      sel.appendChild(opt);
    });
  sel.value = config.activeProfileName || "Default";
}

export function refreshProfileUI() {
  document
    .querySelectorAll("#profileSelect, #leProfileSelect")
    .forEach(refreshProfileSelect);

  const switcher = document.getElementById("profileSwitcher");
  if (!switcher) return;
  const names = ["Default", ...Object.keys(config.layoutProfiles).filter(name => name !== "Default")];
  switcher.replaceChildren();
  if (names.length <= 1) return;
  for (const name of names) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "profile-btn" + (name === config.activeProfileName ? " profile-btn-active" : "");
    button.textContent = name;
    button.setAttribute("aria-pressed", String(name === config.activeProfileName));
    button.addEventListener("click", () => switchToProfile(name));
    switcher.appendChild(button);
  }
}
