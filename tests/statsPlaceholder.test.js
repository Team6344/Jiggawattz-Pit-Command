import { it, expect, vi } from "vitest";
import { createStatsCard } from "../src/cards/builtin/statsCard.js";

it("labels optional providers, preserves real TBA standings and never automatically fetches optional EPA", () => {
  const el = document.createElement("div");
  const sdk = { getConfig: () => 6344, getCardSettings: () => ({}) };
  const fetch = vi.spyOn(globalThis,"fetch");
  try {
    createStatsCard().render(el, { currentRankings:[{ team_key:"frc6344",rank:3,record:{ wins:2, losses:1, ties:0}}] }, sdk);
    expect(el.textContent).toContain("The Blue Alliance");
    expect(el.textContent).toContain("#3 of 1");
    expect(el.textContent).toContain("Statbotics");
    expect(el.textContent).toContain("Optional in Match scouting");
    expect(fetch).not.toHaveBeenCalled();
  } finally { fetch.mockRestore(); }
});
