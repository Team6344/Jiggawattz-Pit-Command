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
    expect(() => loadSettings()).not.toThrow();
    expect(document.getElementById("autoHideTopBar").checked).toBe(false);
    expect(document.getElementById("autoHideTopBarDelay").value).toBe("5");
    expect(document.getElementById("autoHideTopBarDelay").disabled).toBe(true);
    expect(document.getElementById("motionEffects").checked).toBe(false);
    expect(
      document.documentElement.classList.contains("motion-effects-disabled"),
    ).toBe(true);
  });

  it("restores auto-hide top bar settings", () => {
    localStorage.clear();
    loadAppHtml();
    localStorage.setItem("autoHideTopBar", "true");
    localStorage.setItem("autoHideTopBarDelay", "12");

    loadSettings();

    expect(document.getElementById("autoHideTopBar").checked).toBe(true);
    expect(document.getElementById("autoHideTopBarDelay").value).toBe("12");
    expect(document.getElementById("autoHideTopBarDelay").disabled).toBe(false);
  });

  it("restores the disabled motion preference", () => {
    localStorage.clear();
    loadAppHtml();
    localStorage.setItem("motionEffects", "false");

    loadSettings();

    expect(document.getElementById("motionEffects").checked).toBe(false);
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
