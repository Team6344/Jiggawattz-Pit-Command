import { expect, it } from "vitest";
import { installLegalNotices } from "../src/app/legalNotices.js";

it("loads the unmodified GPL and attribution and dependent licenses locally", () => {
  document.body.innerHTML='<pre id="projectNoticeText"></pre><pre id="gplLicenseText"></pre><pre id="thirdPartyLicenseText"></pre>';
  installLegalNotices();
  expect(document.querySelector("#gplLicenseText").textContent).toContain("GNU GENERAL PUBLIC LICENSE");
  expect(document.querySelector("#projectNoticeText").textContent).toContain("2026-12-22");
  expect(document.querySelector("#projectNoticeText").textContent).toContain("NateRodAlv/PitBeacon");
  const notices = document.querySelector("#thirdPartyLicenseText").textContent;
  for (const name of ["CodeMirror", "Marked", "three.js", "Quicksand", "Rubik", "Barlow Condensed", "Workbox", "Draco", "meshoptimizer", "Rolldown"]) {
    expect(notices).toContain(name);
  }
});
