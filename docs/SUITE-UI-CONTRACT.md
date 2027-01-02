# JiggaSuite UI contract · JG 2027.1.1 / JS 2027.1.0

- One compact app-rendered brand bar: Yale Jiggawattz logo on white, team
  eyebrow, white/orange JiggaApp wordmark; app-specific status, Sync and Settings.
  Navy/slate header, orange divider; readable white text. No duplicate permanent
  Android toolbar after the bundled web document is ready.
- Standard touch targets 48px, larger preferences 56/64px; wrap at narrow
  viewports instead of clipping controls.
- Settings uses a distinct blue-grey surface (#232b46 shell, #27334f title,
  #1b2237 cards, #52617f border), with persistent title/Close, native-only
  sections hidden in browser, grouped cards and auto-save on committed edits.
  See [shared groups](SETTINGS-PARITY.md).
- Device names and assignments are descriptive metadata, not identity or
  automatic approval. Require explicit approval/mode changes and typed
  destructive operations; preserve edits through ordinary live refresh.
- Native message port is exact-origin/exact bundled document scoped, bounded,
  explicit-action only and separate from shared records. Production and Lab
  keep separate package, icon and Bluetooth service identifiers.
- Acceptance: verify actual bundled assets at 1280×800, 960×600, 800×1280 and
  600×960. Native state may be simulated for browser tests; permission dialogs,
  physical RF/USB and device thermals/endurance require real tablet checks.
