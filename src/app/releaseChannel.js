// SPDX-License-Identifier: GPL-3.0-only
// Prerelease visibility follows the build version, not a user preference.
export function releaseBadgeText(version) {
  const match=String(version).match(/^\d+\.\d+\.\d+-(beta|rc|dev)(?:[.-]([a-z0-9.]+))?$/i);
  if(!match)return "";
  return "LAB · "+match[1].toUpperCase()+(match[2]?" "+match[2]:"");
}
export function renderReleaseBadge(version, badge) {
  if(!badge)return;
  const label=releaseBadgeText(version);
  badge.textContent=label;
  badge.hidden=!label;
  badge.title=label?("JiggaGrid "+version+" — TEST ONLY, not for competition"):"";
}
