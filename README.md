# JiggaGrid (formerly Jiggawattz Pit Command)

Offline-first pit operations for FIRST Robotics Competition Team 6344, Yale
Jiggawattz. Forked from [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by
Team 7250, by Nathan Rodriguez-Alvarado and contributors. **Modified by
Team 6344 on 2026-12-22 and 2026-12-23; distributed under GPL-3.0-only, without warranty.**
The unmodified [GNU GPL v3 license](LICENSE), [copyright and modification
notice](NOTICE.md), and [third-party notices](THIRD_PARTY_NOTICES.txt) are
included. The exact source and build instructions are available alongside
each APK in [Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).

## JiggaGrid 1.1.0 — stable for two tablets

The first JiggaGrid-branded release builds on Jiggawattz Pit Command 1.0.0.
Download the signed production APK and corresponding GPL source from
[Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v1.1.0).
Android 9 or newer is required. The production package ID and signing
certificate are unchanged, so 1.0.0 can be updated in place; export a JSON
backup before upgrading.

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

## Android features (1.0.0 baseline)

The APK bundles the frontend and its dependencies. Android serves the local
assets from its embedded WebView; no website, account, service worker cache or
Google Play is needed. The default layout shows the Event Desk and Pit Notes.
The native shell adapts to the actual orientation and uses the full available height. Portrait cards stack vertically and touch controls are enlarged.
The header and launcher use the Yale Jiggawattz logo provided by Team 6344;
navy and orange are sampled from that artwork. Team artwork identifies the
team and is not a grant of trademark rights.
When typing on Android, the keyboard hides the backup toolbar and dashboard
header and scrolls the active field into view without changing orientation.
Battery names have a full-width field and a separate row for voltage/cycles.
The refreshed tablet dashboard uses flat midnight-navy surfaces, orange
primary actions, large readiness checkboxes and a live check completion bar.
Settings → About & licenses displays the GPL and third-party notices offline.
The original four alert recordings have been replaced with original,
reproducible tones synthesized by GPL-3.0-only code; see
[AUDIO_PROVENANCE.md](AUDIO_PROVENANCE.md).

Optional TBA API requests and explicitly requested read-only Statbotics
analytics may contact the internet; upstream third-party catalog and proxy
services are disabled. All core pit functions and Bluetooth sync are local.
See [optional analytics development notes](docs/OPTIONAL-STATS.md).

- Enter match assignments manually; complete the pre-match readiness checks
  and student sign-off for each match. Advancing to the next match presents
  new checks. Actual field queue timing and results must be updated manually offline.
- To import a schedule, use a CSV with columns
  `match,time,alliance,partners,opponents` or JSON
  `{"matches":[{"label":"Q1","time":"9:30 AM","alliance":"red","partners":"123, 456","opponents":"789, 111, 222"}]}`.
- Optional TBA import uses an event code and the read key configured on the
  device. No API key is committed to this repository.
- Use the Android toolbar's Export backup / Import backup to transfer event
  records and Pit Notes as JSON. Import replaces those records; export first.
  Backups intentionally omit credentials, custom cards, settings and CAD files.
- Manual two-way Bluetooth sync: pair two tablets in Android Bluetooth
  settings; on the first Pit Command Sync, confirm the partner and choose
  Tablet A on one device and Tablet B on the other. After that, students tap
  Sync on both in either order; the partner and role are remembered and
  ordinary changes merge without extra dialogs. Tap Sync Settings to change setup. Each tablet can edit while disconnected;
  sync is an explicit exchange, not a continuous link. Conflicting changes
  still require explicit review and approval. Do not use dedicated
  Wi-Fi networks at FRC events; only use Bluetooth if the event rules allow it.
  Prefer starting with one populated tablet and one empty tablet. Edits to
  separate records merge; competing edits to the same record require a choice.
  Conflicting upcoming match records lose sign-off and must be checked again.
  Independent duplicate match numbers must be resolved before merging.
  Deleted records retain revision history so stale peers cannot resurrect them.
  Sync transfers event and Pit Notes records only, never credentials, settings,
  custom cards or CAD. Last-sync time is not a live connection indicator.
  If transfer is interrupted, repeat sync; the surviving merge history makes
  retry safe. A manual backup restore is a local edit and may affect the next
  peer exchange; review it before applying. Use fictional data for testing.
  Physical two-tablet interchange was confirmed on the Fire HD 10 test pair; verify new devices before competition.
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
The output is under `android/output/`.

## Upstream documentation

# PitBeacon

A pit display for FRC teams: match countdown and alerts, rankings, team stats,
Pit Notes (robot tasks, batteries, parts, check-ins), a built-in 3D robot
viewer, and community cards.

## Using it

Open the site once with a good connection. After that it loads from the
device's cache and keeps working without Wi-Fi. Settings → Offline shows what
is saved (app, last event data, robot model). The last data from The Blue
Alliance is kept for 14 days and shown with an "Offline" chip when the
connection drops.

Load your robot model in the **Robot Viewer** card (`.glb`, `.gltf` with its
files, or a `.urdf` with all referenced STL, OBJ, or DAE mesh files selected
together. For URDF exports, **Load URDF folder** can select the complete export
folder and preserve mesh paths; Draco and Meshopt compression work offline for
glTF). Until you load a model, the viewer shows a small lift-and-intake example
with sample poses; its files are in `public/examples/`. URDF joints
are imported as mate connectors: revolute and continuous joints rotate,
prismatic joints slide, and fixed joints are shown without a control. Joint
motion follows standard URDF kinematics: the child link and its descendants
move relative to the parent link from the joint's origin frame. For other
models, add a connector to one individual part and choose its local rotation or
linear travel axis.

Pit Notes link to individual named parts in the model, not to connectors.
Tap a part in the viewer to open its notes, or use **locate** on a linked
Pit Notes task to focus it. Parts with open tasks get a coloured box in the
viewer (red flagged, yellow in progress, blue to do).

All card management (your cards, the community catalog, and the card editor)
lives behind the single **Cards** button.

## Development

```
npm ci
npm run dev        # local dev server
npm run lint
npm test
npm run build      # outputs dist/ (also builds the service worker)
npm run preview    # serve dist/ locally
```

- `index.html` + `src/main.js`: the app. `viewer.html` + `src/viewer/`: the 3D
  viewer, loaded by the Robot Viewer card in a same-origin iframe.
- `src/app/`: app modules (settings, profiles, layout editor, cards modal,
  polling, offline). `src/core/`, `src/data/`: logic with unit tests in `tests/`.
- `src/cards/builtin/`: built-in cards. Community cards run in a sandbox; see
  `pitbeacon-developer-editor-guide.md`.
- Pushes to `main` deploy to the site root and pushes to `test` deploy to
  `/test`, via `.github/workflows/preview.yaml`.
