# JiggaGrid (formerly Jiggawattz Pit Command)

Offline-first pit operations for FIRST Robotics Competition Team 6344, Yale
Jiggawattz. Forked from [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by
Team 7250, by Nathan Rodriguez-Alvarado and contributors. **Modified by
Team 6344 on 2026-12-22 and 2026-12-23; distributed under GPL-3.0-only, without warranty.**
The unmodified [GNU GPL v3 license](LICENSE), [copyright and modification
notice](NOTICE.md), and [third-party notices](THIRD_PARTY_NOTICES.txt) are
included. The exact source and build instructions are available alongside
each APK in [Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).

## JiggaGrid 2.0 Lab Beta 16 — role-based pit crew (test only)

**Latest development build: 2.0.0-beta.16. Production remains 1.3.0 (two
tablets).** The Lab app is separate from production and 1.x Lab, with its own
package, data and Bluetooth service. Update every v2 Lab tablet together;
Beta 16 retains Beta 15’s Bluetooth UUID and v5 backup format. The persistent transport is unchanged; Beta 15 and 16 can exchange plans, but update every tablet for the same editing experience. Older Lab builds are incompatible.

- Mechanical, Electrical, Controls and Drive Team each have dedicated
  checklists and tools; Admin can manage all roles.
- Drive Team has the **final sign-off** after the three other roles have
  actually signed and Drive checks are complete. The persistent approval
  panel shows the remaining blockers, rather than hiding them in a message.
- Last assigned real readiness task prompts Mechanical, Electrical and Controls for initials automatically. Drive gets the final-approval prompt only when all prerequisites and its own tasks are complete. Confirm to sign and update the border; cancel leaves the role pending. No persistent initials box in role workflow.
- Electrical selects a Ready pack, enters starting voltage and taps **Assign to Q…** in Batteries. After the match enter ending voltage and tap **Return to charger**. Event Desk shows a read-only battery summary.
- Each role gets an orange/green status outline. Seven actual per-match checks: six lower tasks plus Electrical. Four upper readiness checkmarks are automatic summaries, not additional taps. Drive has the offline full-screen field planner: three alliance 24 × 24-inch scaled and rotatable robot footprints, six labeled driver stations with actual scheduled team numbers, optional opposing alliance robots, individual touch-drawn routes, 30-step Undo/Redo (including accidental clears), saved per-match history and an empty next-match field. Mechanical can open local 3D robot models.
- Saved edits wake persistent Bluetooth links immediately; the Junction sends revision notices to connected Conduits. Seven-second heartbeat and one-minute full reconciliation remain. Normal data updates do not reload the app.
- Two-tablet Lab testing has been performed; four-tablet operation has been
  simulated but is not physically validated. Do not deploy this beta in
  production.

**Start here:** [Setup and role workflow](docs/ROLES.md) ·
[Coach-led pit crew training](docs/training/README.md) ·
[Bluetooth setup and troubleshooting](docs/SYNC.md) ·
[Developer guide](docs/DEVELOPMENT.md).

## JiggaGrid 1.3.0 — stable two-tablet release

This production release promotes the accepted 1.2.0 Lab Beta 16 to 1.3.0.
Download the signed production APK and corresponding GPL source from
[Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v1.3.0).
Android 9 or newer is required. The production package ID and signing
certificate are unchanged, so existing production 1.0.0/1.1.0 can be updated in place; export a JSON
backup before upgrading. Lab uses separate local records, package ID and Bluetooth service; do not mix Lab and production tablets. Install 1.3.0 on each production tablet.

**Read the [JiggaGrid sync setup and operations guide](docs/SYNC.md)** for
setup, roles, data flow, timing, troubleshooting, and physical validation.

- **Central Junction Tablet (CJ):** the stationary pit-table hub.
- **Energy Conduit Tablet (EC):** an editable mobile tablet that sends
  saved changes and checks for updates automatically.
- **Validated:** one CJ plus one EC on two 2019 Fire HD 10 tablets running
  LineageOS 24.0; clean role reversal, rapid synchronization,
  independent disconnected edits, reconnection and manual conflict resolution.
- **Designed, not yet physically tested:** one CJ plus up to three ECs
  (four tablets total). Use fictional data for multi-EC testing.
- Manual two-tablet sync remains available; no Wi-Fi or internet is required
  for Bluetooth sync. Follow the applicable FIRST event rules before using it.

For contributors and test builds, see the separate [developer and testing
guide](docs/DEVELOPMENT.md).

## What changed in 1.3.0

- Adjustable Standard/Large/Extra Large touch controls; compact header and match panel, with event settings and schedule actions moved out of the main work area.
- Named battery roster and manual rotation: save actual starting voltage before selecting a battery, record ending voltage on match completion or in Batteries, then explicitly mark Ready after charging. Retain per-match history and export it as CSV for analysis.
- Removed unused inherited setup/rotation/provider features; optional TBA schedule import, CSV/JSON picker and planned Statbotics placeholder remain.
- Foreground Bluetooth automatic sync and app-only Junction clock; the one-second idle probe and immediate wake improvements described above apply to the v2 Lab branch.
- Central Junction is the offline app time authority. Conduit corrects its own displayed app clock and new match/battery timestamps over Bluetooth; Android clock is not modified. See the sync guide for time setup and holdover behavior.
- Physical two-tablet testing is the supported deployment scope. Multi-Conduit, extended shift power/range, and field-specific time-offset verification should be tested before competition. Role-based pit crew sign-offs and training guides are being tested in the separate 2.0 Lab branch; battery retirement diagnostics remain a future enhancement.

## Android features

The APK bundles the frontend and its dependencies. Android serves the local
assets from its embedded WebView; no website, account, service worker cache or
Google Play is needed. The default layout shows the Event Desk and Pit Notes.
The native shell adapts to the actual orientation and uses the full available height. Portrait cards stack vertically and touch controls are enlarged.
The header and launcher use the Yale Jiggawattz logo provided by Team 6344;
navy and orange are sampled from that artwork. Team artwork identifies the
team and is not a grant of trademark rights.
When typing on Android, the keyboard hides the backup toolbar and dashboard
header and scrolls the active field into view without changing orientation.
Battery names live in the Batteries roster. Record actual starting/ending voltages, charging status and per-match history; usage counts are derived from recorded matches.
The refreshed tablet dashboard uses flat midnight-navy surfaces, orange
primary actions, large readiness checkboxes and a live check completion bar.
Settings → About & licenses displays the GPL and third-party notices offline.
The original four alert recordings have been replaced with original,
reproducible tones synthesized by GPL-3.0-only code; see
[AUDIO_PROVENANCE.md](AUDIO_PROVENANCE.md).

Only optional TBA API requests are allowed to contact the internet; upstream
third-party catalog and proxy services are disabled.

- Enter match assignments manually; complete the pre-match readiness checks
  and student sign-off for each match. Advancing to the next match presents
  new checks. Actual field queue timing and results must be updated manually offline.
- To import a schedule, use a CSV with columns
  `match,time,alliance,partners,opponents` or JSON
  `{"matches":[{"label":"Q1","time":"9:30 AM","alliance":"red","partners":"123, 456","opponents":"789, 111, 222"}]}`.
- Optional TBA import uses an event code and the read key configured on the
  device. No API key is committed to this repository.
- Use the Android toolbar’s More → Export backup / Import backup to transfer event
  records and Pit Notes as JSON. Import replaces those records; export first.
  Backups intentionally omit credentials, custom cards, settings and CAD files.
- Bluetooth setup: pair devices in Android, then configure one Central
  Junction and approve Energy Conduits in Sync Settings. Enable auto-sync
  on each EC. Manual Tablet A/B mode exists for legacy two-tablet operation.
  See [SYNC.md](docs/SYNC.md) for setup, diagnostics, conflict recovery and
  radio requirements. In v2 Lab, independent role edits on the same match
  merge; conflicting edits to the same role require explicit review.
  Sync transfers event and Pit Notes records only, never credentials, local
  roles/settings, custom cards, field images or CAD.
- Basic app launch, real touch behavior and Storage Access Framework on the
  target Fire HD 10 must be validated on physical hardware before competition.

## Reproduce the Android build

Requirements: Node.js, npm, JDK 17 or newer (or Eclipse ECJ), Android SDK
platform 36, build-tools 36.0.0, and a privately maintained signing key.
No cloud workflow is required.

```sh
npm ci
npm run lint
npm test
export ANDROID_JAR=/path/to/android.jar
export BUILD_TOOLS=/path/to/build-tools/36.0.0
export PIT_KEYSTORE=/private/path/to/signing.jks
export PIT_KEYSTORE_PASS=your-private-password
PIT_LAB_BUILD=1 ./android/build.sh
```

Use the same signing key for updates. Never put the key or password in Git.
The output is under `android/output/`. On this v2 prerelease branch the Lab flag is required; the script refuses a prerelease production package. For a stable release, build from the approved stable source tag without the Lab flag.

## Local cards and optional integrations

Add or switch layouts manually. The optional Robot Viewer can load local CAD
files; local custom cards can be created or imported/exported without a server.
The Blue Alliance supports optional schedule import. Statbotics analytics are
a planned integration; no key or network is required for core operations.
See the upstream credit above and the [developer guide](docs/DEVELOPMENT.md).
