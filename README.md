# Jiggawattz Pit Command

Offline-first pit operations for FIRST Robotics Competition Team 6344, Yale
Jiggawattz. Forked from [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by
Team 7250, by Nathan Rodriguez-Alvarado and contributors. **Modified by
Team 6344 on 2026-12-22 and 2026-12-23; distributed under GPL-3.0-only, without warranty.**
The unmodified [GNU GPL v3 license](LICENSE), [copyright and modification
notice](NOTICE.md), and [third-party notices](THIRD_PARTY_NOTICES.txt) are
included. The exact source and build instructions are available alongside
each APK in [Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).

## Experimental branch (0.2.0-dev.2)

The native sync status shows a persistent tablet ID, role, remembered partner,
listener or auto-sync state, and last completed exchange. Tap the status to
inspect Bluetooth permissions, approved peers, latest attempt and error.
Hold Sync for setup. The demonstrated stable 1.0.0 release is separate.

This branch develops issues #1 and #2 without changing the stable 1.0.0
release or publishing a Lab release. The **Pit Command Lab** build
uses a distinct Android package, local app data and Bluetooth service UUID (Lab only connects to Lab). Build it with
`PIT_LAB_BUILD=1 ./android/build.sh`; install alongside the normal app.
Use only fictional data until physical tests and the applicable event rules
are verified.

### Quick start: Hub + one spoke, with automatic sync

Install the same **Pit Command Lab** APK on both tablets. The regular Pit
Command 1.0.0 app cannot sync with Lab. Use test data only.

1. On both tablets, pair them to each other in Android Settings → Bluetooth.
   Open Pit Command Lab on both and allow Nearby devices permission if asked.
2. **Tablet A (hub):** Press and hold the Sync button. In **Sync settings**,
   select **Set up a hub · approve tablets**. Check Tablet B in the list and
   tap **Save**. Dismiss the confirmation, then tap **Start hub**.
   The button changes to **Stop hub**, and the status reads **HUB** and
   **Hub ready · 1 approved** after the listener is ready.
3. **Tablet B (spoke):** Press and hold Sync. Select
   **Set up this tablet as a spoke**, choose Tablet A, then tap **Save** in
   the **Remember this hub** dialog. This saves the partner but does not
   enable automatic sync.
4. On B, press and hold Sync again. Select **Turn automatic sync on (spoke)**,
   then tap **Enable**. The status now shows **SPOKE**, **Auto ON** and the
   remembered hub. Keep both Lab apps open and both screens awake.
5. Add a fictional battery or task on B; save it and finish editing.
   A sync attempt should follow after a short quiet period. Then add a
   fictional match on A; B should retrieve it on its next periodic pull
   (nominally within 60 seconds when connected and not editing).
6. Confirm both tablets have all records and updated Last sync times.
   To test manual fallback, tap Sync on B only while A is listening.

**Troubleshooting:** Tap the status row to see **Bluetooth sync details**,
including the local role and ID, remembered partner/approved list,
automatic sync switch, listener/scheduler state, last attempt and last error.
If either tablet says **TABLET A** or **TABLET B**, it is in manual pair mode
rather than hub/spoke mode; repeat steps 2–4. If B says **Auto OFF**, enable
it as in step 4. If B says **Waiting for editing to finish**, save the record
and leave the input field. If A says **Hub paused**, tap **Start hub** again.
The hub stops when the app leaves the foreground; it must be restarted.
If **Conflict: tap Sync** appears, review the conflict using manual Sync.

### Behavior and limits

- Pair spokes to a designated hub through Android system Bluetooth settings.
  On the hub, hold Sync, select hub setup, and approve specific paired
  tablets. Tap Start hub; it accepts just one authenticated connection at a
  time (up to 15 approved spokes). Retiring a spoke removes its approval, not its causal history; the existing hard limit of 16 device identifiers per record is deliberately never silently pruned. Stop hub suspends its listener; it also stops when the application
  goes into the background. Tap the sync status to view settings and hub
  sync history, including last successful exchange per approved tablet.
- On each spoke, hold Sync, choose spoke setup and remember the hub. Manual
  Sync works when the hub is running. Optionally enable foreground-only
  automatic sync in settings: successful local edits change a revision token,
  and sync is attempted after a short quiet period. An occasional pull gets
  changes made by the hub or other spokes. In-flight edits are not overwritten;
  retries back off, and an automatic conflict pauses until manual review.
  There is no discovery scanning, Wi-Fi hotspot or background service.
- Physical acceptance tests: three independent devices, reverse/overlapping
  connection attempts, offline changes converging through the hub, same-record
  conflict review, stale peers, app restart, Bluetooth denied or unavailable,
  backup/export/recovery, and a full shift without unacceptable battery or
  memory use. No guarantee of multi-device hardware behavior until tested.

## Android prototype (0.1.8 baseline)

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
  ordinary changes merge without extra dialogs. Long-press Sync or tap the
  last-sync label to change setup. Each tablet can edit while disconnected;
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
