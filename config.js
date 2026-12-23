/** The focused 3x3 layout a fresh install starts with and what "Reset layout" restores. */
export const DEFAULT_LAYOUT = {
  "event-desk-card": { x: 0, y: 0, width: 2, height: 3 },
  "pit-notes-card": { x: 2, y: 0, width: 1, height: 3 },
};

export const config = {
  teamNumber: 6344,
  tbaapikey: "",
  match13apikey: "",
  match13ProxyUrl: "",
  noteAlarmToggle: false,
  noteAlarmThreshold: 8,
  noteAlarmSound: "alarm1",
  matchAlarmToggle: true,
  matchAlertThreshold: 300,
  showNextMatchBanner: true,
  showCardStatusDots: true,
  motionEffects: false,
  autoHideTopBar: false,
  autoHideTopBarDelay: 5,
  matchAlarmSound: "alarm1",
  gridSize: 3,
  gridCols: 3,
  gridRows: 3,
  hiddenSections: [],
  layout: structuredClone(DEFAULT_LAYOUT),
  activeProfileName: "Default",
  layoutProfiles: {},
  autoSwapEnabled: false,
  autoSwapInterval: 30,
  supabaseUrl: "",
  supabaseAnonKey: "",
  cardSubmitFunctionUrl: "",

  defaultCards: [
    { id: "event-desk-card", label: "Event Desk", icon: "tool", selfRefresh: false, builtin: true },
    {
      id: "webcast-card",
      label: "Webcasts",
      icon: "device-tv",
      lockedAspect: 16 / 11,
      selfRefresh: false,
      builtin: true,
    },
    {
      id: "match-card",
      label: "Matches",
      icon: "tournament",
      selfRefresh: false,
      builtin: true,
    },
    {
      id: "leaderboard-card",
      label: "Leaderboard",
      icon: "trophy",
      selfRefresh: false,
      builtin: true,
    },
    {
      id: "pit-notes-card",
      label: "Pit Notes",
      icon: "tool",
      selfRefresh: false,
      builtin: true,
    },
    {
      id: "robot-viewer-card",
      label: "3D Robot Viewer",
      icon: "cube",
      selfRefresh: true,
      builtin: true,
    },
    {
      id: "stats-card",
      label: "Team Stats",
      icon: "chart-bar",
      selfRefresh: false,
      builtin: true,
    },
  ],

  developerCards: {},
};

export const CardSchema = {
  id: "string",
  label: "string",
  icon: "string?",
  lockedAspect: "number?",
  selfRefresh: "boolean?",
  builtin: "boolean?",
  developer: "boolean?", // true for user-created developer cards
  settings: "object?",
  settingsValues: "object?",
  html: "string?", // for developer cards
  css: "string?", // for developer cards
  js: "string?", // for developer cards
  render: "function?", // for built-in cards
};

export const ProfileSchema = {
  name: "string",
  enabled: "boolean",
  gridCols: "number",
  gridRows: "number",
  layout: "object", // { cardId: { x, y, width, height } }
  hiddenCards: "array", // cardIds to hide
};

export const StateSchema = {
  currentMatches: "array|null",
  currentEventData: "object|null",
  currentRankings: "array|null",
  lastMatchAlertId: "string|null",
  fullDate: "Date",
  teamNumber: "number",
  isTestMode: "boolean",
};
