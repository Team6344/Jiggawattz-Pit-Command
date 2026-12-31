# JiggaGrid 2027.1.0 — release notes

First calendar-versioned production release (year.release.patch), promoting
the latest Lab 2.1.0 Beta 17 operations that Team 6344 has been testing.

- One Central Junction, three distinct approved Energy Conduit assignments;
  resumable on-device setup wizard and verified configuration acknowledgment.
- Independent Mechanical, Electrical and Controls checks and sign-offs; blue
  CJ border after subordinate approvals, separate final Drive approval, battery
  assignment/actual start reading required. Electrical records ending reading
  before the next ordinary role-workflow match. Saved field plan history.
- Compact consistent Grid header and unified in-app Settings. Auto-save
  ordinary changes, explicit confirmation for approvals and mode changes.
  Slightly differentiated blue-grey Settings background and persistent Close.
- Native authoritative compact Sync status/connected count, foreground CJ
  auto-start/resume unless explicitly stopped, Conduit auto-sync by default
  on new configuration, persistent Bluetooth delta-first sync and retry.
- Idle dimming defaults enabled (60 seconds, 80% drop), retaining saved prefs.
- Distinct guarded Bluetooth role reset and full app reset (exact typed RESET).
  Role reset preserves pit records, Android pairing, local identity, key and
  display settings. Existing Lab role-reset safeguards are extended to the
  exact production package.
- Confirmed JiggaScout file transfer (manual local JSON/USB picker; live
  inter-app Bluetooth bridge is retired). Optional cached TBA rank/OPR,
  Statbotics EPA and FRC Analytics stay separate from scouting.
- Updated setup guide, student and coach training, release screenshots and
  developer instructions. GPL-3.0-only; thanks first to Nate/PitBeacon.

## Important migration

This release switches production signing certificate to the approved Team 6344
key. **Production 2.0.0 cannot update in-place across signing certificates.**
Export/verify every useful backup off-device and preserve unsynced data
before uninstalling the old production package. Follow the
[one-time migration guide](SYNC.md#one-time-migration-from-production-200).
Do not erase LAB-ribbon test installs or other apps. Stable uses
`org.team6344.pitcommand` and Android versionCode 20270100. Upgrade all
participating tablets together; no Lab/production mixed sync.

## Validation

275 model tests, 342 native JVM policy and lifecycle assertions, lint, Android compile,
resource/DEX packaging, exact bundled web asset comparison and browser
workflow checks at four tablet viewport sizes. Signed APK has v3 certificate
verification and all 37 bundled dist entries plus four legal notices matched
byte-for-byte. Native messages/radio and public-data fixtures used in
browser tests are simulated. Full 4-tablet simultaneous deployment,
competition-length endurance and actual device picker/USB remain acceptance
checks. Team 6344 exercised smaller Lab configurations. Keep the manual
checklist and follow event staff instructions.

Issue #26 addressed (Settings background consistency). Issue #27 remains
separate: this release does not change TBA's event prompt or the API key import
workflow.
