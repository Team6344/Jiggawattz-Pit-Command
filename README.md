# JiggaGrid (formerly Jiggawattz Pit Command)

Offline-first pit operations for FIRST Robotics Competition Team 6344, Yale
Jiggawattz. Forked from [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by
Team 7250, by Nathan Rodriguez-Alvarado and contributors. **Modified by
Team 6344 on 2026-12-22 and 2026-12-23; distributed under GPL-3.0-only, without warranty.**
The unmodified [GNU GPL v3 license](LICENSE), [copyright and modification
notice](NOTICE.md), and [third-party notices](THIRD_PARTY_NOTICES.txt) are
included. The exact source and build instructions are available alongside
each APK in [Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).

## JiggaGrid Lab (1.1.0-rc.1)

The native sync status shows a persistent tablet ID, role, remembered partner,
listener or auto-sync state, and last completed exchange. Tap the status to
inspect Bluetooth permissions, approved peers, latest attempt and error.
Open the visible **Sync Settings** button for setup. The demonstrated stable 1.0.0 release is separate.

This branch develops issues #1 and #2 without changing the stable 1.0.0
release or publishing a Lab release. The **JiggaGrid Lab** build
uses a distinct Android package, local app data and Bluetooth service UUID (Lab only connects to Lab). Build it with
`PIT_LAB_BUILD=1 ./android/build.sh`; install alongside the normal app.
Use only fictional data until physical tests and the applicable event rules
are verified.

### Quick start: Central Junction + Energy Conduit Tablets

A **Central Junction Tablet** stays at the pit table. Up to **three Energy
Conduit Tablets** can edit and exchange records with it over Bluetooth.
Install the same **JiggaGrid Lab** APK on every tablet. The regular 1.0.0
app cannot sync with Lab. Use fictional data while testing.

**Clean-start test:** Back up Lab data if you need it. On each connected tablet, after installing the same Lab APK, use `adb shell pm clear org.team6344.pitcommand.lab` (this deletes only Lab records and settings, not the installed app, stable 1.0.0, LineageOS, or Android Bluetooth pairings). Open JiggaGrid Lab and follow the steps below. To test the original Android pairing flow too, manually forget the other test tablet in Android Bluetooth settings and pair again. Swap roles on the two tablets to verify either can be the Central Junction.

1. Pair all Energy Conduit Tablets to the Central Junction through Android
   Settings → Bluetooth. Open Lab on each and allow Nearby devices access.
2. **Central Junction:** Tap **Sync Settings** → **Set up Central Junction
   Tablet**. Check up to three paired tablets in **Approve Energy Conduit
   Tablets (max 3)** and tap **Save**. Dismiss the confirmation, then tap
   **Start Junction**. The button changes to **Stop Junction**, and the
   status reads **CENTRAL JUNCTION TABLET** and **Junction ready · 1/3 approved**
   (if one Energy Conduit is approved).
3. **Energy Conduit:** Tap **Sync Settings** → **Set up Energy Conduit Tablet**,
   choose the Central Junction, and tap **Save**.
4. Tap **Enable** in the automatic sync confirmation. The status now reads
   **ENERGY CONDUIT TABLET**, **Auto ON** and the remembered Junction.
   To enable later, tap **Sync Settings** → **Turn auto-sync on**.
   Keep Lab open and screens awake.
5. Add and save a fictional battery or task on an Energy Conduit and finish
   editing. A sync attempt should follow after a short quiet period.
   Add a fictional match on the Central Junction; the Energy Conduit should
   retrieve it on its next lightweight revision check (nominally every four
   seconds, plus Bluetooth connection and transfer time).
6. Confirm all records and updated Check/Sync times; unchanged checks update
   Check, not Sync. For manual fallback, tap
   Sync on the Energy Conduit only while the Central Junction is running.

**Troubleshooting:** Tap the status row for Bluetooth sync details including
role and unique local ID, Bluetooth availability, remembered partner,
approved tablets, scheduler state, last attempt and error. If either tablet
says TABLET A or TABLET B, it is in manual two-tablet mode; select the correct
role in Sync Settings. If **Auto OFF**, enable it as in step 4.
If **Waiting for editing to finish**, save and leave the input field.
If **Junction paused**, tap **Start Junction**. The Junction stops when Lab
leaves the foreground and must be restarted. If **Conflict: tap Sync**,
review the conflict manually.

### Behavior and limits

- One Central Junction and up to three approved Energy Conduit Tablets can
  sync. The Central Junction accepts one authenticated connection at a time.
  Stop Junction pauses syncing; leaving the foreground also stops it.
  Sync history shows the last successful exchange per approved tablet.
- Each Energy Conduit can edit offline. When auto-sync is enabled, saved
  edits trigger a short-delayed exchange while Lab is open. Every four seconds,
  a lightweight revision query checks whether the Junction changed. If not,
  the check completes without record transfer; a changed/unknown revision
  triggers the normal full merge. A full reconciliation runs at least once
  per minute when awake, connected, and not editing. Retries back off. Conflicts pause
  until manually reviewed. No Wi-Fi hotspot, scanning, or background service.
- Retiring a tablet removes its approval, not its causal record history.
  The hard limit of 16 device identifiers per record is not silently pruned.
- Physical acceptance tests: two devices first, then up to four including
  reverse/overlapping connection attempts, offline changes, conflicts,
  stale peers, restarts, permissions, backup/restore and full-shift resource
  usage. Multi-device hardware behavior remains unverified.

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
- Use the Android toolbar's Export backup / Import backup to transfer event
  records and Pit Notes as JSON. Import replaces those records; export first.
  Backups intentionally omit credentials, custom cards, settings and CAD files.
- Experimental two-way Bluetooth sync: pair two tablets in Android Bluetooth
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
  Physical Bluetooth connection and two-tablet interchange must be tested before use.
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
