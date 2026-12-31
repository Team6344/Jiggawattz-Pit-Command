// SPDX-License-Identifier: GPL-3.0-only
// Team 6344 / Yale Jiggawattz, 2026-12-22.
import gpl from "../../LICENSE?raw";
import notice from "../../NOTICE.md?raw";
import thirdParty from "../../THIRD_PARTY_NOTICES.txt?raw";

export function installLegalNotices(root = document) {
  for (const [id, text] of [
    ["projectNoticeText", notice],
    ["gplLicenseText", gpl],
    ["thirdPartyLicenseText", thirdParty],
  ]) {
    const el = root.getElementById(id);
    if (el) el.textContent = text;
  }
}
