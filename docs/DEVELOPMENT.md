# JiggaGrid — developer and testing guide

This guide is for contributors to JiggaGrid 2.0.0. The stable source tag is v2.0.0; the historical sections below record development milestones. Current student workflow is in [ROLES.md](ROLES.md) and [training](training/README.md). For installation and
competition use, see [Bluetooth setup and operations](SYNC.md).

## Isolated test build: JiggaGrid Lab

Normal production builds use Android package `org.team6344.pitcommand`.
The v2 Lab build uses `org.team6344.pitcommand.lab.v2` (1.x Lab uses `org.team6344.pitcommand.lab`), a different
Bluetooth service UUID, separate settings, and separate local app data.
This is deliberate: developers can test new features without overwriting
competition data or exchanging test records with production tablets.
Lab and production do not sync with one another. For a normal event,
install the same official release on every device.

On a future explicitly versioned beta/rc/dev branch, build an isolated Lab APK after configuring the Android SDK and a private signing key as described in the [build instructions](../README.md). For the stable 2.0.0 source, use the standard build without PIT_LAB_BUILD.

```sh
PIT_LAB_BUILD=1 ./android/build.sh
```

Use the same Lab signing certificate for updates. Install the resulting APK
on each test device, one at a time. Fictional records are recommended for
all development tests. For 2.0 deployment start with fresh data. Do not assume v1.3 sync journals or Lab data can migrate automatically. Export backups before any intentional restore; import replaces the included local records.

## Fresh-setup test

Back up any Lab test records you intend to retain. To clear only Lab data and
settings on a connected Android device, use:

```sh
adb shell pm clear org.team6344.pitcommand.lab.v2
```

This is destructive to Lab data only. It does not delete the production
app, Android Bluetooth pairings, or the operating system. For an original
system-pairing test, manually forget the other test tablet in Android Settings
and pair it again. Follow the public setup guide and swap CJ/EC roles to
verify both tablets can serve either role.

## Validation checklist

- Clean setup, permissions, visible Sync Settings and remembered roles.
- Manual and automatic two-way exchanges, separate check/sync timestamps.
- Disconnected edits on both EC and CJ, automatic reconnect and convergence.
- Same-record conflict review, cleared readiness sign-off, deleted records
  against stale peers, interrupted exchange and recovery, export/restore.
- Third and fourth tablet test: one CJ, up to three approved ECs, overlapping
  connection attempts, propagation between ECs, rejection of unapproved
  devices, and endurance over a full competition-length shift.
- Review current event rules before enabling the radio.

One CJ + one EC has been physically validated on two Fire HD 10 tablets.
The expanded 1 CJ + 3 EC configuration remains untested on hardware.
`npm test` and `./android/test-sync-cadence.sh` exercise the merge logic
and scheduler independently of real Bluetooth hardware.

## Release responsibility

Keep production releases on an approved release commit, with matching signed
APK, full source and licenses. Do not publish Lab builds as production or
rewrite previous release tags to change documentation. A documentation-only
correction can be made on the development branch and linked from the release
page while its original corresponding-source archive remains unchanged.

## Adjustable touch targets (#4)

Settings → Appearance → Touch control size → Save. Standard (48), Large
(56), Extra large (64) are minimum CSS-pixel targets (dp equivalents in
the Android WebView), not page zoom. The Android backup/sync toolbar uses
the same minimum dp height, with Sync, Sync Settings and More in one row.
More contains backup import/export and full sync diagnostics. The condensed
status is on the same row on wider tablets, below on narrower screens. The
web header is slimmed down without shrinking its touch targets; version
is in Settings → About & licenses.
Native Android dialogs and system controls follow Android display settings.

Preferences are local to the device and not part of a profile, Bluetooth
exchange or pit backup. Existing data, Bluetooth roles and pairing are
unchanged. Test future Lab APKs first, separately from stable 2.0.0. Check
all three sizes, rotation, keyboard entry, long battery names, sync toolbar,
readiness sign-off, match removal cancellation, and save/reopen on each
10-inch tablet before promoting to stable.

## v1.3.0: purpose-built pit UI (historical stable workflow)

For current v2 role-specific changes, including final approval and lower-panel tasks, use [ROLES.md](ROLES.md).

- Keep manual profile switching; the old automatic rotation, top-bar timer
  and manual hide controls have been removed. Keyboard-only space recovery
  remains for text entry.
- The obsolete credential/proxy, welcome/setup flow, Easter eggs, remote
  community catalog and online-only webcast card are gone. Local custom card
  editing/import/export and local CAD remain available. Upstream credit and GPL
  notices are preserved. Existing layout identifiers and data migration remain.
- Settings labels The Blue Alliance and planned Statbotics integration; the
  latter makes no requests and shows no invented metrics.
- Battery tab → Manage roster: enter one name per line. Newly registered
  batteries are unverified until marked Ready. Select an available or any
  roster battery to view/edit voltage and status. Rename via its label.
  Flag marks batteries for attention and removes them from the available
  rotation. Match uses are counted automatically; legacy cycle counts stay
  in data and backups, without an editable cycle-count control.
  Existing records retain their IDs and data, and roster entries travel in
  existing battery records. Upgrade all Lab tablets to the same build before
  syncing; older builds cannot interpret the additional unverified status.

### Competition battery rotation

1. Battery tab → Manage roster: paste the names once. At the start of the
   day, physically check charge and select Mark charged batteries Ready.
   Flagged, dead, and outstanding assigned batteries are excluded.
2. Batteries → select the Ready battery, physically measure and save Starting
   voltage. In Event Desk → Robot Readiness, choose that battery from the
   Match battery dropdown. This reserves it immediately. Readings are recorded in Batteries or the match completion prompt. Complete readiness and sign-off.
3. After the match, tap Match complete → next. If the ending voltage is missing, enter it in the numeric prompt; alternatively record it in Batteries before completing. The battery becomes Charging and the match retains both actual readings.
4. Once physically charged, mark Ready. The next starting reading is blank;
   the previous match's readings remain in the battery card's Match history. An outstanding
   assignment remains reserved even after advancing the match. Release unused
   battery is only for a battery that did not run a match. To correct the latest
   returned readings before marking Ready, edit the pair in Batteries.

The existing backup format retains optional per-match battery logs; legacy
matches without them retain their original shape, including prior sign-offs.
Sync rejects double outstanding assignments across devices. Install the same
production or Lab version on all corresponding tablets, never mix channels. Physical rotation,
pairing and match handoff must be tested before competition release.

### Compact next match header

The match title, alliance, time and readiness badge share a wrapping header.
Partners and opponents sit in a compact two-column summary. Interactive
readiness controls retain their selected touch-size minimum.

Voltage boxes use numeric input type and decimal input mode, requesting the
Android numeric keypad. Only digits and a decimal point are accepted;
the existing measured-voltage validation requires 0–20 V and at most
three decimal places. The installed Android keyboard determines its appearance.

Competition event name is set in Settings → Team & data. Event Desk displays
the saved event name without an editable field. The Schedule disclosure in
the Event Desk header holds manual Add match, CSV/JSON import and Load TBA
event; it starts closed and closes after a schedule operation.

### Battery history CSV

Android: More → Export battery history (CSV), then choose the save location.
Web: Batteries → Export battery history (CSV). No network or account needed.
Exports all stored match records with measured readings, stable battery IDs,
match IDs, assigned/returned UTC timestamps, and numeric start/end/drop
columns. Unreturned packs have empty end/drop fields, not zero. Each pack also
includes current roster status, flagged state, and recorded uses in the
export; batteries with no match get a roster_only row. Legacy single readings
are not promoted to match voltages. Removed roster entries remain in match
history as not_in_roster. The event name and roster fields are snapshots at
export time, while match names and readings come from the match log.
Export after each event before changing the event name or clearing the queue.
Combine files by battery_id, match_id and assigned_at_utc; deduplicate repeated
exports of the same match. Counts are for stored matches, not lifetime cycles.
Voltage drop alone cannot determine retirement; compare measurements made
under comparable conditions and separately track actual capacity and internal
resistance from appropriate battery testing equipment.

### Android schedule file selection

The schedule picker opens local documents with no MIME restriction because
Android providers classify CSV files inconsistently. It validates the
selected filename (.csv/.json) and 2 MiB limit, reads only that explicitly
chosen document through the system content resolver, and invokes the same
offline parser/confirmation as the web importer. Other file pickers are
unchanged. More → Import match schedule is an additional native entry point.
No broad storage permissions or WebView content access are enabled.

### Lab vs stable builds

Prerelease versions show a prominent LAB · BETA (or DEV/RC) badge in
the main header; the Lab Android launcher is labeled JiggaGrid Lab BETA.
Stable releases have no badge and keep the production package/launcher.
The Android build script refuses a prerelease version without PIT_LAB_BUILD=1
and refuses a stable version with that Lab flag. The manifest and package.json
versions must agree. Lab and production remain separate package IDs and Bluetooth
service UUIDs; install the same accepted build on both test tablets.

### Match completion reminder (legacy Admin-only workflow)

The following describes the historical single-crew Admin flow. In normal split-crew 2.0.0 operation, Electrical records the ending voltage in Batteries before Drive Team can advance. See the [current role workflow](ROLES.md) and [visual walkthrough](SCREENSHOTS.md).

A Ready battery without a saved measured starting voltage cannot be selected.
Measure it in Batteries before assigning. After the match, either save the
actual ending voltage in Batteries as before or tap Match complete → next;
if missing, a numeric ending-voltage prompt opens. Save & next match records
the reading, marks the battery Charging and advances the match together.
Cancel leaves everything unchanged. Record later requires a separate explicit
confirmation and leaves the battery reserved until its ending voltage is saved
in Batteries. A previously recorded ending voltage never prompts twice.


## v2.0 historical Lab regression checklist (through Beta 16)

- Run `npm test`, `npm run lint`, `bash android/test-sync-cadence.sh`.
- Build signed isolated Lab APK with `PIT_LAB_BUILD=1 ./android/build.sh`.
  Match manifest/package versions; inspect APK package, version and certificate.
- Build frontend and run real Chromium layout tests
  (`npm run build`, then `node tests/touch-layout.browser.mjs` with Playwright
  and Chromium installed). Test portrait/landscape, touch sizes, lower tasks,
  field preview, local GLB and in-place live merge.
- Test final approval: three prerequisite signatures, own checks, roster
  battery/start measurement, Junction authority, explicit initials, stale
  signatures, Admin role and next match reset. Green is not a substitute
  for verifying all actual inspections. Changing a prerequisite must
  invalidate final approval even if the Drive checks remain checked.
- Verify documents match installed version; never promote a beta until the
  coach accepts physical testing. A four-tablet rehearsal and sustained
  Bluetooth reliability test remain necessary before production deployment.


- Test Beta 9 assignment in Batteries with no staged reading, reject missing
  or invalid readings and stale match IDs, verify read-only Event Desk, preserve
  outstanding reservations and historical corrections, reject release of
  returned packs, then verify return and synced Drive advancement.


- Beta 10: test markers/routes for all three alliance slots, normalized
  position on rotation, edit/undo/clear, save/reopen, next match reset and
  read-only completed-match review, unavailable custom field identity,
  Drive signature invalidation, old backups and simultaneous independent
  role edits, with new Bluetooth UUID isolation.


- Beta 11 footprints: verify calibrated 24-inch size under resize/rotation,
  per-robot saved heading with visual front, older plans default to 0°,
  v4 backup and newer Bluetooth UUID isolation.


- Beta 12: exercise last upper/lower task auto-prompt, cancel/retry, empty
  initials rejection, persisted sign-off and border, Drive prerequisite
  arrival while full-screen and subsequent confirmation, stale match/role
  guard, and remote merge deferral during the initials dialog. Legacy
  Admin-only sign-off remains available.


- Beta 13: lower checks must update their matching read-only upper summary
  in the same save; composite Controls and Drive summaries require both lower
  tasks. Verify uncheck invalidates only relevant approvals, count seven
  actual tasks, keep Electrical independent, and migrate old eleven-check
  records without altering finished history. Test initials prompt/border.


- Beta 14 persistent transport: native PersistentCadence and PersistentWire
  tests exercise event-based decisions, heartbeat/reconcile/reconnect
  bounds, control-frame demultiplexing, concurrent frame writes and close.
  Causal snapshot/commit and browser refresh remain covered by existing
  tests. Rehearse paired physical links, CJ→EC and EC→CJ saved edits,
  idle then burst, disconnect/reconnect, foreground pause/resume,
  manual conflict, manual mode, and three approved Conduits before
  production promotion. No proof of physical radio concurrency from host tests.


- Beta 15: verify ordered TBA station labels (including our team in station 2/3),
  manual duplicate/foreign/unknown validation, opponent placement, rotation,
  path, backup v5 and sync, completed-match history and empty next match.
  Exercise all tablet layouts and retain Beta 14 transport regression tests.


- Beta 16: Undo/Redo placement, heading, opposing path, Clear robot, and
  confirmed Clear plan through the actual field UI. Verify branch truncation
  after new edits, reopening/reloading, remote plan change, match advance,
  and disabled controls for completed history. Keep the Beta 15 sync UUID.


## 2.0.0 release verification
- 230 app tests, 61 native scheduler/clock/wire assertions, all four actual browser tablet layouts.
- Schedule imports: reject case-insensitive duplicate labels and more than 250 matches without partial writes; TBA repeated IDs remain idempotent; manual edits cannot create duplicate labels.
- Signed production APK: versionCode 50, package org.team6344.pitcommand. Verify the APK, exact source and SHA256SUMS on the release page.
- Two-tablet Lab testing does not establish four-tablet physical coverage. Keep distinct Lab/production packages and Bluetooth service IDs; no 1.3 peer-journal migration in this release.
