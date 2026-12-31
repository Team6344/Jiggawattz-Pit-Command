# JiggaGrid 2027.1.0 · Install, set up and synchronize

**Coach guide | Yale Jiggawattz, FRC Team 6344**

## 1. Prepare tablets

Use Android 9 or newer and the same signed production APK on every device.
Obtain it from [Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).
Before upgrades export and verify a backup on a separate device/drive.
Record event, team, TBA key (privately), local tablet names, roles, pairings,
field image and CAD files; these are not all in the backup.

```sh
adb devices
adb install -r JiggaGrid-2027.1.0.apk
# Multiple USB-connected tablets: choose the intended serial.
adb -s SERIAL install -r JiggaGrid-2027.1.0.apk
```

Production is `org.team6344.pitcommand`, distinct from the LAB-ribbon
`org.team6344.pitcommand.lab.v2`. They have separate data and Bluetooth
service IDs. If moving from Lab, install alongside Lab, protect the
production data and deliberately restore the verified Junction backup only if
needed. Rebuild the role assignments in production. If an update reports a
signing-certificate mismatch, stop; do not uninstall without a verified
backup and the release-specific recovery instructions. Never mix builds at
the event.

### One-time migration from production 2.0.0

The previous production APK was signed with a different certificate. The
coach has approved the new Team 6344 release key. Android does not accept an
in-place upgrade across these certificates; an uninstall removes old app-local
data. Do not uninstall until the backup is proven safe.

1. Before leaving the old version, open the Junction and bring all old
   Conduits online. Resolve pending conflicts and check the actual records.
   Stop synchronization. Export each tablet's backup separately, label the
   file with its source tablet, and copy all backups off the tablets. In the
   old version use the existing backup export control. Open the JSON locally
   and verify event, matches, notes and battery readings/records; verify a
   second copy if possible. Export battery CSV for additional record review.
2. Keep TBA credentials private and record role/peer configuration, field
   image and CAD assets separately. Do not assume the JSON includes these.
3. Only after the coach checks the backups, uninstall **JiggaGrid production**
   on each intended tablet (package `org.team6344.pitcommand`). Do not uninstall
   JiggaGrid Lab, JiggaScout, or clear Android Bluetooth settings.
4. Install the signed 2027.1.0 production APK. From the new Junction choose
   Setup wizard → **Finish later** if necessary, then
   Settings → Files & backup → **Import backup**. Choose the verified
   authoritative Junction backup, confirm the resulting event and records.
   If separate EC backups contain undelivered edits, review them manually;
   do not blindly import multiple replacement backups. Do not restore the
   backup on every EC, independently create duplicate matches, or infer data.
5. Reopen setup. Confirm correct tablet names and crew roles, grant Nearby
   devices, approve the paired tablets and wait for configuration-ready sync.
   Reload local field/CAD assets and key if needed. Rehearse before deploying.

Future updates signed with this same Team key and a higher versionCode can
install in place. Backups remain recommended.

## 2. Name, pair and configure

Plan one Central Junction (CJ), plus up to three Energy Conduits (ECs):

| Tablet | Role | Example label |
|---|---|---|
| Pit tablet | CJ, Drive Team or Admin | GRID-CJ |
| Mechanical | EC | GRID-MECH |
| Electrical | EC | GRID-ELEC |
| Controls | EC | GRID-CTRL |

No other hub, mesh, paired Conduit-to-Conduit links or cross-app Bluetooth
bridge is needed. Pair each EC to the CJ using Android Bluetooth settings;
accept the actual system prompts. Turn on Bluetooth and grant Nearby
devices permission when the app asks. Confirm physical labels with the paired
device names or addresses. Do not approve unidentified devices.

### Junction setup wizard

![Tablet role and name selection](screenshots/hub-identity-1280.png)

1. On the CJ launch JiggaGrid and choose **Central Junction**. Name it.
2. Enter team number, exact competition event code/name and Junction pit
   role (Drive Team or Admin). Save event. Load CSV/JSON through the
   picker or optionally use **Load TBA event** with internet and a saved
   read-only TBA key. Use the same event code as JiggaScout. TBA import
   currently also asks for the event code; keep it identical.
3. **Prepare battery roster** if needed. Register actual packs, not fabricated
   readings. If temporarily using Admin, return to Drive when ready.
4. Tap **Start Junction**, with Bluetooth permitted and enabled.
5. Pair ECs in Android; select each known tablet, choose its distinct
   Mechanical/Electrical/Controls assignment and tap **Approve**. Confirm.
6. The final checklist requires team/event, non-empty schedule, valid
   Junction role, populated battery roster, Junction running and three
   distinct configuration-ready connected Conduits. Do not mistake approval
   alone for readiness. Finish when all are confirmed, or **Finish later**.

![Event configuration](screenshots/hub-event-1280.png)
![Junction readiness](screenshots/hub-all-ready-1280.png)

An existing configured deployment does not force setup again. Reopen it at
**Settings → Tablet identity & role → Setup wizard**.

### Energy Conduit setup wizard

1. Select **Energy Conduit**, enter a unique name.
2. Pair in Android with the CJ, select that paired Junction, then
   **Request approval**.
3. Coach approves and assigns the role at the CJ. The EC receives the event,
   schedule, team and assigned crew role. Those deployment fields become
   read-only on the EC.
4. **Finish setup** is available only after receiving confirmed configuration.
   Once approved, verify the correct role and current match. If an old pending
   event is incompatible, preserve the records and resolve with the coach;
   don't clear data or fabricate a new event to bypass the warning.

![Conduit selection](screenshots/client-connect-600.png)
![Conduit ready](screenshots/client-ready-600.png)

## 3. Everyday connection controls

The CJ automatically starts in the foreground when configured and permitted.
Leaving the app can suspend its radio activity. Returning resumes the CJ unless
the coach has deliberately selected **Stop Junction**. Use **Start Junction**
from the Sync button or Settings → Connections if intentionally stopped. A
new EC defaults to automatic sync; confirm the toggle where allowed. Previously
saved explicit OFF remains OFF. Approvals are never automatic.

| Sync indicator | Meaning |
|---|---|
| Gray · Sync or Start Junction | Local/stopped, not confirmed online |
| Orange · Reconnecting / X/3 Connected | Connecting or awaiting current acknowledgment |
| Blue · Syncing | Transaction in progress |
| Green · Synced / 3/3 Connected | Native-confirmed current acknowledgment; CJ needs all three ECs |
| Red · Sync error | Review the named error or conflict |

Tap the CJ's connection count for Connections, or the EC's Sync button to
request a manual exchange. It does not stay green while a new transaction
is pending. See individual approved/paired devices, last sync, connection
diagnostics and Junction-only connection-test CSV in Settings → Connections.
No fabricated signal-strength estimate is displayed.

Connections use persistent Bluetooth Classic RFCOMM: saved changes trigger
causal merges; lightweight heartbeat checks and minute reconciliation
keep idle links current. Change-driven delta envelopes are negotiated,
falling back to full snapshots safely. A failed link retries at 2, 4, 8, then
15 seconds (capped); explicit Stop cancels retry. Active text entry, drafts and
conflict review defer merges. Actual radio range/cadence can vary.

## 4. Records and conflicts

Shared records: schedule/current match, role checks and signatures, robot
tasks, battery roster/measurements, parts, programming notes and committed
field plans. The CJ separately distributes authoritative deployment metadata.
Not shared: private API credentials, individual settings, Android pairings,
field image bytes, CAD/GLB files, public-data caches and the imported Scout copy.
Backups include pit records; export to a safe local file using
Settings → Files & backup. Backup import replaces the local included records
and is disabled on managed ECs. Preserve the prior event before switching. After verifying the backup and returning/releasing assigned batteries, remove the previous match records individually using Event Desk → Match queue → Remove, then set the new event name and import its schedule. No bulk clear action is included in this release.

Independent edits (including separate role partitions of the same match)
can converge without silent last-write-wins. Same-record divergent edits
need review; the app pauses auto-sync and asks the user to resolve a conflict.
Verify the records and both devices' state. Re-sign affected readiness and
final Drive approval. If a transfer is interrupted, retry rather than
recreating the match; durable snapshots and causal history make retries safe.

## 5. Settings and diagnostics

![Landscape settings showing the clear Close button and grouped controls](screenshots/grid-settings-1280x800.png)

- Reopen setup or rename this tablet in **Tablet identity & role**.
- **Connections:** permission, mode, explicit confirmation, automatic sync,
  approved tablets, connection details/test log. Remove approvals deliberately;
  other approved links are not reset.
- **Display:** touch size, portrait and idle dimming. New installs default to
  dim after 60 seconds, 80% reduction; first touch restores brightness.
- **Event & public data:** store optional TBA key locally. Blank key field
  leaves it unchanged. Removing it is an explicit confirmation.
- **Files & backup:** export/import JSON; battery-history CSV and local schedule.
- **Advanced:** full app reset is destructive. Type exact `RESET` to confirm.
- **Connections → Bluetooth role reset:** separately type exact `RESET` to
  stop connections and forget only this package's app-level mode, selected
  peers, approvals, setup assignments and diagnostics. Preserves local pit
  data, identity, Android bonds, keys and display settings. It recreates the
  activity. Reopen setup and approve known devices again. This is not an
  ordinary reconnection button; save logs/backups first. Other tablets and apps
  remain untouched.

## 6. Troubleshooting

| Symptom | Check |
|---|---|
| CJ stopped | Keep app foreground; unpause with Start Junction if intentionally stopped |
| EC disconnected | Bring within range, verify Bluetooth permission, paired CJ, approval, auto ON |
| EC waiting for configuration | Verify correct paired address/role on CJ; don't overwrite local incompatible event |
| Orange / check time old | Let draft finish; confirm native acknowledgments, reconnect if needed |
| Conflict/red | Resolve explicitly; verify signatures again |
| Green local role but not shown on CJ | Green role is local; verify Sync and CJ's actual signature |
| Imported Scout data old | Export fresh confirmed JSON in Scout and import locally again |
| File picker paused Bluetooth | Return to the app; verify CJ resumes and ECs reconnect |
| No internet | Local workflow works; optional online public results may remain stale |

The app clock uses CJ time where available: **CJ**, **CJ hold** after stale
sample, or **Local**. It does not change Android's system clock. Set date,
time and time zone correctly before an event.

## 7. Rehearse before relying on the display

- [ ] Current competition rules and FTA permit the intended radio operation.
- [ ] Charge tablets, safe power and mounts, labels, matching production APKs.
- [ ] CJ + three ECs all connected/configuration-ready, actual role and match verified.
- [ ] Run practice matches: subordinate approvals, measured battery, final approval,
      end reading and next match; invalidate a prior check and require re-sign.
- [ ] Simultaneous independent edits, disconnect/reconnect, rejected unknown peer,
      explicit Stop then reopen, auto-start after picker, long-shift endurance.
- [ ] Export/verify JSON and battery CSV; USB file-transfer/picker test.
- [ ] Check both orientations, dimming/wake touch and correct clock.
- [ ] Keep paper checklist/manual battery log available.

Team 6344 exercised smaller real Lab tablet configurations and the existing
workflow. Automated native and browser tests use fixtures, not physical radio.
Simultaneous four-tablet configuration, physical USB and event-shift performance
are deployment validation checks, not guaranteed solely by software tests.
