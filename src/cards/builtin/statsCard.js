import { setCardAutoScroll } from "./autoScroll.js";
import { computeEventStats } from "../../core/teamStats.js";

function appendRow(container, label, value, accent = false) {
  const row = document.createElement("div");
  row.className = "stats-row";

  const labelElement = document.createElement("span");
  labelElement.className = "stats-label";
  labelElement.textContent = label;

  const valueElement = document.createElement("span");
  valueElement.className = accent ? "stats-value stats-accent" : "stats-value";
  valueElement.textContent = value;

  row.append(labelElement, valueElement);
  container.appendChild(row);
}

// Each section is its own box so themes can arrange them in rows or columns.
function appendSection(container, title) {
  const section = document.createElement("section");
  section.className = "stats-section";
  const heading = document.createElement("h3");
  heading.className = "stats-section-title";
  heading.textContent = title;
  section.appendChild(heading);
  container.appendChild(section);
  return section;
}

export function createStatsCard() {
  return {
    id: "stats-card", label: "Team Stats", icon: "chart-bar", builtin: true,
    statusSource: "tba",
    settings: {
      autoScroll: { type: "checkbox", label: "Auto-scroll team stats", default: false },
      autoScrollSpeed: { type: "number", label: "Scroll speed", default: 30, min: 5, max: 120, step: 1 },
      showEventStats: { type: "checkbox", label: "Show event standing and scoring", default: true },
    },
    render(element, state, sdk) {
      if (!element.querySelector(".stats-body")) element.innerHTML = '<div class="stats-shell"><div class="stats-body"></div></div>';
      const body = element.querySelector(".stats-body");
      body.replaceChildren();
      const team = String(sdk.getConfig("teamNumber") || "6344");
      const settings = sdk.getCardSettings("stats-card", {});
      const title = document.createElement("h2");
      title.className = "stats-section-title";
      title.textContent = `Team ${team} · Optional analytics`;
      body.append(title);
      const tba = appendSection(body, "The Blue Alliance");
      const sections = settings.showEventStats === false ? [] : computeEventStats({
        matches: state.currentMatches, rankings: state.currentRankings,
        summary: state.currentTeamSummaryData?.teamSummary, teamNumber: team,
      });
      if (!sections.length) appendRow(tba, "Event data", "Not available yet");
      for (const section of sections) {
        const box = appendSection(body, section.title);
        for (const entry of section.rows) appendRow(box, entry.label, entry.value, entry.accent);
      }
      const statbotics = appendSection(body, "Statbotics");
      appendRow(statbotics, "EPA estimates", "Optional in Match scouting");
      appendRow(statbotics, "Connection", "Manual refresh only");
      setCardAutoScroll(body, settings.autoScroll, settings.autoScrollSpeed);
    },
  };
}
