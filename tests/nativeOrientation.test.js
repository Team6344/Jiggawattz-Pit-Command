// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://appassets.androidplatform.net/app/index.html"}
import { expect, it } from "vitest";
import { applyOrientation, initOrientation, isNativeShell, loadOrientation } from "../src/app/orientation.js";
import { config } from "../src/app/context.js";

it("does not rotate Android's content when an old beta stored rotated mode", () => {
  expect(isNativeShell()).toBe(true);
  document.body.innerHTML='<button id="portraitBtn"></button><div class="settings-field"><select id="portraitMode"><option value="auto">Auto</option></select></div>';
  localStorage.setItem("portraitMode","rotate-cw");
  loadOrientation();
  initOrientation();
  expect(config.portraitMode).toBe("auto");
  expect(document.documentElement.classList.contains("native-shell")).toBe(true);
  expect(document.documentElement.classList.contains("rotate-cw")).toBe(false);
  expect(document.getElementById("portraitBtn").hidden).toBe(true);
  config.portraitMode="rotate-ccw";
  applyOrientation(false);
  expect(document.documentElement.classList.contains("rotate-ccw")).toBe(false);
});
