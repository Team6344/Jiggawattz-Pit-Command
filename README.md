# JiggaGrid (formerly Jiggawattz Pit Command)

**Lab Beta 2:** Junction-only connection test / log in Sync Settings; live per-paired-tablet heartbeat freshness, uptime, connections, sync duration and bounded CSV logging. No added radio traffic or discovery scans; Android Classic sockets do not expose live RSSI. Test log lasts for the active app session; stop and export it before closing the app. Fix browser-test lint and remove unused upstream SVG/storage helper.

**Lab Beta 1:** Matching JiggaScout team wordmark; Android More → Idle screen dimming (off by default), 15–600 second idle delay and 10–80% brightness reduction. The first tap restores brightness without activating a control; screen remains awake and Bluetooth cadence is unchanged. Uses reported Android brightness for automatic mode; physical validation pending. This Lab is separate from stable 2.0.0.

Offline-first pit operations for FIRST Robotics Competition Team 6344, Yale
Jiggawattz. Forked from [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by
Team 7250, by Nathan Rodriguez-Alvarado and contributors. **Modified by
Team 6344 December 2026; distributed under GPL-3.0-only, without warranty.**
The unmodified [GNU GPL v3 license](LICENSE), [copyright and modification
notice](NOTICE.md), and [third-party notices](THIRD_PARTY_NOTICES.txt) are
included. The exact source and build instructions are available alongside
each APK in [Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).

## JiggaGrid 2.1.0-beta.5

Junction listener recovery only. The existing manually started foreground Junction reopens failed RFCOMM listening sockets after 2, 4, 8, then 15 seconds (capped). Healthy connected Conduits and causal records remain intact when Android allows their sockets to survive. Manual Stop and app background cancel pending retries; rejected peer setup is isolated. Junction status and connection CSV show listener attempts/readiness/retries and last listener error. No new wire protocol or record format; signed with the same Beta 4 Lab key. Physical out-of-range/listener failure and multi-tablet endurance remain release gates.

## JiggaGrid 2.1.0-beta.4

Signing-only Lab update. New dedicated signing certificate; export and verify any useful test records before uninstalling the old Lab app once, then install this APK, import the backup if needed, and reconfigure role and pairing. Stable JiggaGrid 2.0.0 uses a separate package and is unaffected. No functional, Bluetooth transport or branding changes from Beta 3.

## JiggaGrid 2.1.0-beta.3

- Delta-first persistent Bluetooth: first/reconnect/manual exchange uses full snapshots; negotiated peers then send changed causal records (including deletions) or an empty delta for minute reconciliation. Full fallback when smaller. Per-connection baselines are acknowledged only after durable apply and discarded on disconnect; no changes to merge/conflict semantics. Update all Lab tablets together for bandwidth savings; older peers use full frames.
- Junction → More → Sync details: cumulative TX/RX complete framed bytes, full/delta/control breakdown and CSV sample columns. Includes length prefixes, excludes partial frames and Bluetooth radio overhead. Test log baseline and final counters permit subtraction.
- Physical multi-tablet throughput/extended testing remains pending.

## JiggaGrid 2.1.0-beta.2

Role-based, offline pit operations. This prerelease uses the separate Lab Android package; stable 2.0.0 remains untouched. Use **fresh event data**;
migration of existing v1.3 peer journals is not supported yet. Back up any
existing data before installing or resetting devices. Do not mix versions
or production and Lab apps.

- Drive Team at Central Junction gives final approval after Mechanical,
  Electrical, and Controls sign off. Admin can access all role tools.
- Seven actual per-match checks, automatic upper readiness indicators,
  initials prompts and orange/green role status.
- Named battery roster, measured start/end voltages, manual rotation,
  match usage history and CSV export.
- Field planning with six driver stations, ally/opponent positions and
  routes, rotatable footprints, Undo/Redo, saved per-match history.
- Local 3D robot models, adjustable touch controls and compact workspaces.
- Persistent Bluetooth Classic links, change-driven synchronization,
  seven-second heartbeat and one-minute reconciliation. One Junction
  plus up to three Conduits; physical testing to date uses two tablets.
- Schedule imports reject duplicate match labels or capacity over 250
  instead of silently truncating.

Android 9 or newer. Install the matching signed APK on each device.
The role-specific workflow and persistent radio operation were exercised
on two tablets during Lab testing. Simultaneous three-Conduit/four-tablet
hardware validation and long-shift endurance remain outstanding. Follow
event rules and keep a manual backup checklist.

**Start here:** [Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases)
· [User guide](docs/USER-GUIDE.md)
· [Role workflow](docs/ROLES.md)
· [Match flowchart](docs/WORKFLOW.md)
· [Training](docs/training/README.md)
· [Bluetooth setup](docs/SYNC.md)
· [Deployment checklist](docs/RELEASE-CHECKLIST.md)
· [Developer guide](docs/DEVELOPMENT.md)
· [Wiki](https://github.com/Team6344/Jiggawattz-Pit-Command/wiki).
Stable 1.3 release remains in Git history. This README describes the 2.0.0 stable runtime; 2.1 Lab candidates are separate test packages.

## Visual walkthrough

The [illustrated v2.0.0 workflow](docs/SCREENSHOTS.md) shows the five role workspaces, automatic initials prompts, battery assignment, field strategy, final approval and match completion. These are real captures of the released web-view UI with fictional practice data, not physical Bluetooth tests.

| Drive Team ready | Full-screen field strategy |
| :---: | :---: |
| [![Drive Team readiness](docs/media/v2.0.0/09-drive-ready.webp)](docs/media/v2.0.0/09-drive-ready.webp) | [![Field planner](docs/media/v2.0.0/08-field-planner.webp)](docs/media/v2.0.0/08-field-planner.webp) |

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
  radio requirements. Independent role edits on the same match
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
./android/build.sh
```

Use the same signing key for updates. Never put the key or password in Git.
The output is under `android/output/`. For 2.0.0 stable, build without the Lab flag. For future prerelease source, set PIT_LAB_BUILD=1 and use its explicit prerelease version.

## Local cards and optional integrations

Add or switch layouts manually. The optional Robot Viewer can load local CAD
files; local custom cards can be created or imported/exported without a server.
The Blue Alliance supports optional schedule import. Statbotics analytics are
a planned integration; no key or network is required for core operations.
See the upstream credit above and the [developer guide](docs/DEVELOPMENT.md).
