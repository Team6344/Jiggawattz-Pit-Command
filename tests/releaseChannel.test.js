import { expect, it } from "vitest";
import { releaseBadgeText, renderReleaseBadge } from "../src/app/releaseChannel.js";
it("distinguishes prerelease builds with a badge, never labels stable as Lab",()=>{
  expect(releaseBadgeText("1.2.0-beta.12")).toBe("LAB · BETA 12");
  expect(releaseBadgeText("1.2.0-dev.1")).toBe("LAB · DEV 1");
  expect(releaseBadgeText("1.2.0-rc.2")).toBe("LAB · RC 2");
  expect(releaseBadgeText("1.2.0")).toBe("");
  const badge=document.createElement("p");
  renderReleaseBadge("1.2.0-beta.12",badge);
  expect(badge.hidden).toBe(false);
  expect(badge.title).toContain("TEST ONLY");
  renderReleaseBadge("1.2.0",badge);
  expect(badge.hidden).toBe(true);
  expect(badge.textContent).toBe("");
});
