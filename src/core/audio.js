// SPDX-License-Identifier: GPL-3.0-only
// Modified by Team 6344 on 2026-12-22 from PitBeacon; see NOTICE.md.
import { ALERT_PATTERNS, alertDataUrl } from "./alertTones.js";

// Keep the public preset names stable for existing saved settings and SDK cards.
export const audioFiles = Object.fromEntries(
  Object.keys(ALERT_PATTERNS).map((name) => [name, new Audio(alertDataUrl(name))]),
);

Object.values(audioFiles).forEach((audio) => {
  audio.onerror = () => console.warn("Audio tone failed to load");
});
