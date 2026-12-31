// Portrait mode.
// config.portraitMode: "auto" | "landscape" | "rotate-cw" | "rotate-ccw"
//  - rotate-*: turns the whole page 90deg (for a physically rotated monitor
//    that still sends a landscape signal) and uses the portrait card layout.
//  - auto: uses the portrait card layout only when the screen itself is portrait.

import { config, renderLayout } from "./context.js";
import { readString, writeString } from "../core/storage.js";

const portraitQuery = window.matchMedia("(orientation: portrait)");
export const isNativeShell = () => window.location.hostname === "appassets.androidplatform.net";
let nativePortraitOverride = null;
let nativeImeVisible = false;
let scrollFrame = 0;
const isRotated = (mode) => mode === "rotate-cw" || mode === "rotate-ccw";

export function applyOrientation(rerender = true) {
  // Android controls the real orientation; never rotate a native WebView's DOM.
  const native = isNativeShell();
  const mode = native ? "auto" : config.portraitMode || "auto";
  document.documentElement.classList.toggle("native-shell", native);
  if (native) config.portraitMode = "auto";
  const rotated = isRotated(mode);
  const screenPortrait = nativePortraitOverride ?? (window.screen.orientation?.type?.startsWith("portrait") ?? portraitQuery.matches);
  const nativePortrait = mode === "auto" && (native ? screenPortrait : portraitQuery.matches);
  const root = document.documentElement;

  root.classList.toggle("rotate-cw", mode === "rotate-cw");
  root.classList.toggle("rotate-ccw", mode === "rotate-ccw");
  root.classList.toggle("portrait-layout", rotated || nativePortrait);
  config.portraitLayout = rotated || nativePortrait;

  const btn = document.getElementById("portraitBtn");
  if (btn) {
    btn.classList.toggle("active", rotated);
    btn.setAttribute("aria-pressed", String(rotated));
  }

  if (rerender) renderLayout();
}

export function loadOrientation() {
  config.portraitMode = isNativeShell() ? "auto" : readString("portraitMode", "auto");
  const select = document.getElementById("portraitMode");
  if (select) select.value = config.portraitMode;
  applyOrientation(false);
}

export function setPortraitMode(mode) {
  mode = isNativeShell() ? "auto" : mode;
  config.portraitMode = mode;
  writeString("portraitMode", mode);
  const select = document.getElementById("portraitMode");
  if (select) select.value = mode;
  applyOrientation();
}

/** Header quick toggle (rotated portrait <-> landscape) and screen-change listener. */
export function initOrientation() {
  if (isNativeShell()) {
    // Android reports the physical configuration independently of the
    // keyboard-resized WebView; no media-query rerender on IME resize.
    window.PitCommandNativeLayout = updateNativeLayout;
    document.addEventListener("focusin", revealNativeField);
    window.addEventListener("resize", revealNativeField);
    const button = document.getElementById("portraitBtn");
    if (button) button.hidden = true;
    const select = document.getElementById("portraitMode");
    if (select) select.disabled = true;
    if (select?.closest(".settings-field")) select.closest(".settings-field").hidden = true;
  } else {
    document.getElementById("portraitBtn")?.addEventListener("click", () => {
      setPortraitMode(isRotated(config.portraitMode) ? "landscape" : "rotate-cw");
    });
    portraitQuery.addEventListener("change", () => applyOrientation());
  }
}

/** Receives only local, trusted Activity configuration and IME state. */
export function updateNativeLayout({ portrait, keyboard }) {
  if (!isNativeShell()) return;
  const changed = typeof portrait === "boolean" && config.portraitLayout !== portrait;
  if (typeof portrait === "boolean") nativePortraitOverride = portrait;
  nativeImeVisible = keyboard === true;
  document.documentElement.classList.toggle("ime-visible", nativeImeVisible);
  if (changed) applyOrientation();
  revealNativeField();
}

export function revealNativeField() {
  if (!nativeImeVisible) return;
  const field = document.activeElement;
  if (!field?.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file]), textarea, select, [contenteditable=true]")) return;
  cancelAnimationFrame(scrollFrame);
  // Scroll nested card regions after the Activity's inset/layout update.
  scrollFrame = requestAnimationFrame(() => {
    if (nativeImeVisible && field === document.activeElement) {
      field.scrollIntoView?.({ block: "center", inline: "nearest", behavior: "instant" });
    }
  });
}
