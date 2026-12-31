import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadTouchSize, saveTouchSize, normalizeTouchSize } from "../src/app/touchSize.js";
import { loadSettings } from "../src/app/settings.js";

function loadAppHtml() {
  const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
  const app = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = app.body.innerHTML;
}

describe("loadSettings", () => {
  it("loads against the app HTML without a season override control", () => {
    localStorage.clear();

    loadAppHtml();

    expect(document.getElementById("seasonYearOverride")).toBeNull();
    localStorage.setItem("team6344-event-desk-v1",JSON.stringify({name:"Test event",matches:[]}));
    expect(() => loadSettings()).not.toThrow();
    expect(document.getElementById("eventName").value).toBe("Test event");
    for (const id of ["autoHideTopBar","autoHideTopBarDelay","hideTopBtn","autoSwapEnabled","autoSwapInterval","runWizardBtn","showWelcomeBtn","match13apikey"]) expect(document.getElementById(id)).toBeNull();
    expect(document.getElementById("motionEffects")).toBeNull();
    expect(document.getElementById("openAppearanceEditorBtn")).toBeNull();
    expect(document.getElementById("customColorsModal")).toBeNull();
    expect(document.getElementById("layoutEditorBtn")).toBeNull();
    expect(document.getElementById("cardsBtn")).toBeNull();
    expect(
      document.documentElement.classList.contains("motion-effects-disabled"),
    ).toBe(true);
  });

  it("discards obsolete hide and rotation preferences without affecting records", () => {
    localStorage.clear();
    loadAppHtml();
    localStorage.setItem("autoHideTopBar", "true");
    localStorage.setItem("autoHideTopBarDelay", "12");

    loadSettings();

    expect(localStorage.getItem("autoHideTopBar")).toBeNull();
    expect(localStorage.getItem("autoHideTopBarDelay")).toBeNull();
  });

  it("keeps motion disabled and fixed branding even with legacy custom preferences", () => {
    localStorage.clear();
    loadAppHtml();
    localStorage.setItem("motionEffects", "true");
    localStorage.setItem("siteStyle","broadcast");
    localStorage.setItem("customColors",JSON.stringify({"--accent":"#123456"}));

    loadSettings();
    expect(document.documentElement.hasAttribute("data-appearance-style")).toBe(false);
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
    expect(localStorage.getItem("siteStyle")).toBe("broadcast");

    expect(document.getElementById("motionEffects")).toBeNull();
    expect(document.getElementById("openAppearanceEditorBtn")).toBeNull();
    expect(document.getElementById("customColorsModal")).toBeNull();
    expect(document.getElementById("layoutEditorBtn")).toBeNull();
    expect(document.getElementById("cardsBtn")).toBeNull();
    expect(
      document.documentElement.classList.contains("motion-effects-disabled"),
    ).toBe(true);
  });
});

describe("device-local touch control size", () => {
  it("defaults to Standard on an existing installation", () => {
    localStorage.clear();
    loadAppHtml();
    loadSettings();
    expect(document.getElementById("touchSize").value).toBe("standard");
    expect(document.documentElement.dataset.touchSize).toBe("standard");
  });

  it.each(["standard", "large", "extra-large"])("persists and restores %s without changing pit records", (size) => {
    localStorage.clear();
    localStorage.setItem("pitNotes", '{"tasks":[]}');
    localStorage.setItem("pitCommand.localRevision.v1", "existing");
    expect(saveTouchSize(size)).toBe(size);
    document.documentElement.removeAttribute("data-touch-size");
    loadAppHtml();
    loadSettings();
    expect(document.getElementById("touchSize").value).toBe(size);
    expect(document.documentElement.dataset.touchSize).toBe(size);
    expect(localStorage.getItem("pitNotes")).toBe('{"tasks":[]}');
    expect(localStorage.getItem("pitCommand.localRevision.v1")).toBe("existing");
  });

  it("recovers from invalid cached values", () => {
    localStorage.setItem("pitCommand.touchSize.v1", "999");
    expect(loadTouchSize()).toBe("standard");
    expect(normalizeTouchSize(null)).toBe("standard");
    expect(saveTouchSize("unknown")).toBe("standard");
  });
});

it("replaces settings profiles with a local pit role while retaining saved layouts", () => {
  localStorage.clear();
  loadAppHtml();
  localStorage.setItem("layoutProfiles", JSON.stringify({ Pit: {enabled:false,gridCols:3,gridRows:3,layout:{},hiddenCards:[]} }));
  localStorage.setItem("activeProfileName", "Pit");
  loadSettings();
  expect(document.getElementById("profileSelect")).toBeNull();
  expect(document.getElementById("profileSwitcher")).toBeNull();
  expect([...document.querySelectorAll("#pitCrewRole option")].map(o=>o.value)).toEqual(["all","mechanical","electrical","controls","drive"]);
  expect(document.getElementById("pitCrewRole").value).toBe("all");
  localStorage.setItem("pitCrewRole","mechanical");loadSettings();
  expect(document.getElementById("pitCrewRoleBadge").textContent).toBe("Mechanical");
  expect(localStorage.getItem("layoutProfiles")).toContain('"Pit"');
});
