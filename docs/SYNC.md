# JiggaGrid 2027.1.1 · Install, set up and synchronize

**Coach and student guide | Yale Jiggawattz, FRC Team 6344**

Prefer to print this? [Setup and Sync Guide PDF](release-assets/JiggaGrid-2027.1.1-Setup-and-Sync-Guide.pdf) · [One-page setup checklist](release-assets/JiggaGrid-2027.1.1-Setup-Checklist.pdf).

## 1. Prepare tablets

Use Android 9 or newer and the same signed production APK on every device.
Obtain it from [Releases](https://github.com/Team6344/JiggaGrid/releases).
Before upgrades export and verify a backup on a separate device/drive.
Record event, team, TBA key (privately), local tablet names, roles, pairings,
field image and CAD files; these are not all in the backup.

```sh
adb devices
adb install -r JiggaGrid-2027.1.1.apk
# Multiple USB-connected tablets: choose the intended serial.
adb -s SERIAL install -r JiggaGrid-2027.1.1.apk
```

Production is `org.team6344.pitcommand`, distinct from the LAB-ribbon
`org.team6344.pitcommand.lab.v2`. They have separate data and Bluetooth
service IDs. If moving from Lab, install alongside Lab, protect the
production data and deliberately restore the verified Junction backup only if
needed. Rebuild the role assignments in production. If an update reports a
signing-certificate mismatch, stop; do not uninstall without a verified
backup and the release-specific recovery instructions. Never mix builds at
the event.

### Fresh installation without ADB

1. Ask the coach for the approved APK from GitHub Releases (use the same version
   for all four tablets; do not install a Lab APK by mistake).
2. With the tablet connected to a computer by a data-capable USB cable, unlock it.
   On Android's USB notification choose File transfer if offered. On the
   computer open the tablet storage, copy the APK and practice CSV to Downloads.
   Alternatively use a permitted USB-C flash drive and copy both into Downloads
   through Android Files. For the APK, use only your team's trusted release.
3. On the tablet open **Files → Downloads** and tap the APK. Android may ask
   whether that source can install unknown apps. With mentor approval, allow
   just that trusted file manager to install the app, then tap Install. Return
   to Android Settings and disable that permission after installation if appropriate.
   No Internet or Google sign-in is needed for the local install.
4. Verify the **JiggaGrid** icon has no LAB ribbon for production. In Android
   Settings → Apps → JiggaGrid → App info, verify version 2027.1.1 (exact
   Android menus vary). If installing an update, do not uninstall merely
   because installation fails: back up records and ask the coach to review signer/version.
5. Repeat on all tablets. **Do not launch JiggaGrid yet.** First label and pair
   all three ECs with the CJ using Android Bluetooth below.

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
4. Install the signed 2027.1.1 production APK. From the new Junction choose
   Setup wizard → **Finish later** if necessary, then
   Settings → Files & backup → **Import backup**. Choose the verified
   authoritative Junction backup, confirm the resulting event and records.
   If separate EC backups contain undelivered edits, review them manually;
   do not blindly import multiple replacement backups. Do not restore the
   backup on every EC, independently create duplicate matches, or infer data.
5. Reopen setup. Confirm correct tablet names and crew roles, grant Nearby
   devices, approve the paired tablets and wait for configuration-ready sync.
   Reload local field/CAD assets and key if needed. Rehearse before deploying.

2027.1.0 → 2027.1.1 is an in-place upgrade signed with the same Team key.
Export backups first, then update every production tablet together.

## 2. First-time deployment — follow these stages in order

Screenshots in this chapter were captured from the candidate's exact bundled UI using fictional practice records and simulated Android Bluetooth approvals/acknowledgments. Android pairing screens vary by device; verify the actual physical devices.

Start with four charged tablets, the same JiggaGrid production APK on each,
one coach/mentor available, and a schedule. For an offline practice session use
[this three-match sample CSV](examples/JiggaGrid-PRACTICE-6344.csv). It is **fictional
practice data for Team 6344**, not a real event schedule. If your team number differs,
prepare your own CSV with the same header and correct team numbers. Do not mix
practice matches or fabricated readings with competition records.

### A. Label the tablets and pair them in Android (before opening JiggaGrid)

A **Central Junction (CJ)** is the main tablet, normally used by Drive Team.
An **Energy Conduit (EC)** is a crew tablet connected to that CJ. One CJ,
three ECs. The role is not a separate user account.

| Physical label | App Bluetooth role | Crew responsibility |
|---|---|---|
| GRID-CJ | Central Junction | Coach / Drive Team |
| GRID-MECH | Energy Conduit | Mechanical |
| GRID-ELEC | Energy Conduit | Electrical |
| GRID-PROG | Energy Conduit | Programming |

![Bluetooth star: three independent two-way links to the CJ; no Conduit-to-Conduit links](diagrams/bluetooth-topology.png)

**Do this before starting any app wizard.** Bluetooth pairing happens in
Android, not JiggaGrid. A Bluetooth pairing lets devices establish a radio link;
JiggaGrid separately authorizes that link and assigns its crew role.

1. Put all four tablets next to each other and identify their Android device
   names. Label each physically (a piece of tape is fine). If all show the
   same name, rename them in Android Bluetooth/Connected devices settings
   where supported, or use one powered-on EC at a time to identify it.
2. On each tablet, open Android **Settings → Connected devices → Pair new device**
   or **Bluetooth → Pair new device** (the exact system menu depends on Android).
   Make sure Bluetooth is ON. On older tablets, use the Bluetooth screen's
   Available devices list. Leave the CJ's pairing screen visible.
3. On the CJ, choose the **GRID-MECH** tablet from Available devices. Compare
   the displayed pairing code on both screens and tap **Pair** on both.
   If Android prompts on the other tablet first, accept only the matching CJ.
4. Repeat from the CJ with **GRID-ELEC** and **GRID-PROG**. Do not pair the three
   ECs to one another. Do not pair Grid Junction to Scout Junction for JiggaGrid.
5. On the CJ's Android Bluetooth screen, confirm all three ECs are in the
   **Saved/Paired devices** list. On each EC, verify the CJ is paired. Android
   may show a paired device as disconnected outside the app; that is normal
   because the app has not opened its link yet.
6. If a device is missing or pairing fails, check both Bluetooth screens,
   keep them nearby, compare actual device names, reboot both devices if
   necessary and retry. Do not clear all bonds or reset the app unnecessarily.

**Checkpoint:** three CJ–EC pairs are saved in Android; no EC–EC pairings are
needed. Now launch JiggaGrid only on the CJ.

### B. Configure the CJ first

![CJ step 1: select Central Junction and enter its name](screenshots/setup-guide-cj-identity-1280x800.png)

1. Open **JiggaGrid** (not the orange LAB app for production). A fresh app
   opens **Setup wizard**. If the wizard is not visible, tap **Settings →
   Tablet identity & role → Setup wizard**.
2. In **1 · Tablet identity**, choose **Central Junction**, type **GRID-CJ**
   under **Tablet name**, tap **Next**, and allow Nearby devices/Bluetooth
   when Android asks. The app should move to **2 · Event configuration**.
3. Enter your team number (6344 for this team), **Competition event name**,
   optional **TBA event code**, and **Junction pit role**. For first-time
   setup choose **Admin (all roles)** so you can configure everything.
   Tap **Save event**. The feedback should say configuration is saved.
   For practice use event name **PRACTICE · REBUILT** and leave TBA code blank.
4. Load the match schedule here **once** (not on every EC):
   - **Without Internet:** save the [practice CSV](examples/JiggaGrid-PRACTICE-6344.csv)
     to the CJ's Downloads first. Tap **Import match schedule (CSV/JSON)**,
     choose the file in Android Files, read “Append 3 matches to the queue?”,
     then confirm. The wizard should show **3 matches**. In production use the
     actual event schedule with columns match,time,alliance,partners,opponents
     (optional six station columns red1,red2,red3,blue1,blue2,blue3).
     If using USB transfer from a computer, copy the file to Downloads, or run
     the command below from the directory containing the file.
   - **With Internet:** enter the exact TBA event code, tap **Import TBA read key (.txt)**
     to choose the coach's private one-line key file, or use **Configure optional TBA key**
     to paste it locally in Settings. Reopen wizard if you left it. Tap
     **Load TBA event (optional)**. Review the import result and match count.
     If Internet is offline/unverified or the key/event is wrong, read the
     error instead of assuming the empty queue is correct. Do not put the API
     key on ECs or in a shared screenshot. The CJ sends the schedule.
5. Tap **Prepare battery roster**. This intentionally pauses/closes the wizard
   (and may offer to switch temporarily to Admin). In the dashboard select the
   **Electrical** lower tab, tap **Manage roster**, enter one actual battery name
   per line and tap **Add to roster**. You should see each pack as a separate
   record. For practice use clearly labeled test packs and safe real measurements.
   Mark packs Ready only after physically confirming their charge and eligibility.

   ![Register one battery name per line from Electrical](screenshots/setup-guide-roster-600x960.png)

6. Return to **Settings → Tablet identity & role → Setup wizard**. It resumes
   **2 · Event configuration**. Confirm the team/event, a non-empty schedule,
   battery roster and Junction role. If desired choose **Drive Team** as the
   Junction pit role and **Save event**. Admin remains a selectable coach
   workflow, not a password-protected account.
7. Tap **Start Junction**. The CJ now shows
   **3 · Ready for competition**, including **Approve tablets** and **0/3 Conduits ready**.
   It must say **Junction running**.

Optional USB copy command (only one intended tablet attached):

    adb push JiggaGrid-PRACTICE-6344.csv /sdcard/Download/

![CJ step 2: save event, optional key and schedule, prepare roster](screenshots/setup-guide-cj-event-1280x800.png)

![The CJ wizard after Start Junction, with a populated schedule/roster and 0/3 Conduits ready](screenshots/setup-guide-cj-waiting-1280x800.png)

**STOP HERE ON THE CJ.** Leave its wizard open, keep it powered nearby
and its screen awake. Do **not** try to finish the CJ first; its **Finish setup**
button remains unavailable until all three different ECs are approved, connected,
configured and acknowledged. **Finish later** is only a deliberate pause, not a
successful setup. If you used it to prepare the roster, reopen the wizard;
if you use it later, you must return to step 3 and complete all checks.

### C. Set up one EC at a time while leaving the CJ on step 3

![EC step 2: choose the previously paired CJ and request approval](screenshots/setup-guide-ec-connect-600x960.png)

1. Pick up **GRID-MECH**. Open JiggaGrid. In the Setup wizard choose
   **Energy Conduit** under Tablet role, type its name and tap **Next**.
   Allow Nearby devices if prompted.
2. In **2 · Connect to Junction**, open the **Paired Junction** dropdown.
   Choose the CJ's **Android Bluetooth name** (it may not match the name
   typed in the app). If it is not listed, return to Android Bluetooth and
   verify the actual CJ pairing; do not select an unrelated tablet.
3. Tap **Request approval**. The EC enters **3 · Ready for competition** and
   waits. Leave the EC on this screen. It does not ask for event or team.
4. Now pick up the **CJ**. In **Approve tablets**, find GRID-MECH by the name
   you verified in Android. Select **Mechanical** in its **Role** dropdown,
   tap **Approve**, then confirm the displayed name and role.

![CJ approval list: paired tablets are approved individually](screenshots/setup-guide-cj-approve-1280x800.png)

![An approved EC is still awaiting sync; Finish setup is disabled](screenshots/setup-guide-cj-awaiting-sync-1280x800.png)

5. The CJ peer may say **Approved · awaiting sync**. This is NOT Ready. Wait
   for it to say **Ready**, and the checklist to show **1/3 Conduits ready**.
   On GRID-MECH, confirm green checks for **Junction selected**, **Assigned role:
   Mechanical**, the event name and match count, and **Configuration received
   and synced**. If it remains waiting, see [the troubleshooting checklist](#6-troubleshooting).
6. Only then tap **Finish setup on the Mechanical EC**. Leave JiggaGrid open.
   Its dashboard shows Mechanical and the same current match as CJ.
![After the first EC receives configuration, CJ shows 1/3 ready](screenshots/setup-guide-cj-1ready-1280x800.png)

7. Repeat steps C1–C6 for **GRID-ELEC**, choosing **Electrical** on the CJ.
   The CJ should reach **2/3 Conduits ready**. Finish the Electrical EC.
8. Repeat for **GRID-PROG**, choosing **Programming**. Verify its role and
   event, then finish its setup. Do not assign two ECs to the same role.

![EC with all four setup checks complete](screenshots/setup-guide-ec-ready-600x960.png)

### D. Finish the CJ last

![The CJ's six readiness checks including 3/3 Conduits ready](screenshots/setup-guide-cj-3ready-1280x800.png)

On the CJ, all six readiness rows must be green:

- Team and event configured
- At least one match loaded
- Junction pit role selected (Drive Team or Admin)
- Battery roster populated
- Junction running
- **3/3 Conduits ready** (Mechanical, Electrical, Programming each connected,
  approved, paired, with confirmed configuration)

Tap **Finish setup on the CJ last**. All four dashboards must show the same next
match/event, their correct role, and current Sync status (CJ **3/3 Connected**,
ECs **Synced** in green after configuration and acknowledged records).

![Steps from Android pairing to the final CJ completion](diagrams/setup-sequence.png)

![Completed CJ dashboard: Drive Team role and green 3/3 Connected](screenshots/setup-guide-cj-complete-1280x800.png)

A blank/partial test with one or two ECs can exercise a subset of the workflow,
but it is not a completed four-tablet deployment. Do not mistake a paired or
approved tablet, a locally green check, or a connected count alone for confirmed
records. For a real event, use the full topology and complete the rehearsal.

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

**New to sync?** Read [Sync rules and conflict recovery](SYNC-CONFLICTS.md) for the
exact two-tablet dialog sequence, worked examples and special cases.

Shared records: schedule/current match, role checks and signatures, robot
tasks, battery roster/measurements, Battery Health tests/designations, Pit Inventory
stock/movements, programming notes and committed
field plans. The CJ separately distributes authoritative deployment metadata.
Not shared: private API credentials, individual settings, Android pairings,
field image bytes, CAD/GLB files, public-data caches and the imported Scout copy.
Backups include pit records; export to a safe local file using
Settings → Files & backup. Backup import replaces the local included records
and is disabled on managed ECs. Preserve the prior event before switching. Follow the coach-only
[change-event procedure](training/ADMIN.md#changing-from-practice-to-a-real-event-or-between-events):
return/release outstanding packs, verify an off-device backup and CSV exports,
then remove the old matches on CJ while all ECs are connected and the OLD event
name remains unchanged. Wait until **all four tablets have an empty match queue**
before changing the event name and importing the new schedule. Otherwise a stale
EC's prior-event records may be retained and produce a protective conflict.
No bulk clear action is included in this release.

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
- **Event & public data:** import a local TBA key TXT or paste the key, and set role checklists for untouched future matches. Blank key field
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

Start with **the exact message and tablet**. Keep all devices nearby and
foreground. Reconfirm Android pairing, Bluetooth ON, Nearby devices access,
approved distinct role and the same JG version. If a system permission is
missing, Settings → Connections opens the native control; permit Nearby devices.

| What you see | What to do next |
|---|---|
| CJ “Junction stopped” or Start Junction | Keep the CJ foreground, tap **Start Junction** in the header or Settings → Connections; verify Junction running on wizard. |
| Paired CJ not listed on EC | Return to Android Settings → Connected devices/Bluetooth, confirm CJ under paired devices; turn on Bluetooth and allow Nearby devices; return to EC wizard. |
| EC waiting for approval or role | CJ wizard step 3 → Approve tablets → select that known EC's distinct role → Approve → confirm. |
| “Approved · awaiting sync” | Keep both apps open, confirm same version and correct roles; wait for **Ready** and EC's **Configuration received and synced**. Press EC Sync if needed after setup. |
| CJ Finish setup greyed out | Read all six checklist rows; if only 2/3 Conduits ready, identify the missing EC; finish it, leave app running, wait for 3/3. |
| Orange / reconnecting | Bring EC closer, check the CJ running and EC Automatic sync ON, leave text editor/dialog and allow retries. Pairing is not the same as a current link. |
| Blue “Syncing” | Transaction in progress. Wait rather than restart; check the final green/acknowledged state and matching data. |
| Red “Conflict: tap Sync” | Follow [conflict recovery](SYNC-CONFLICTS.md): manual Sync on the affected EC; review and apply on EC, then CJ. Recheck actual values and approvals. |
| Error says prior event/unmatched match/catalogue/checklist | Stop changes. Coach reviews saved records/verified backups and authoritative CJ configuration; see conflict guide. Do not use Reset to discard pending edits. |
| Local role green but Junction still pending | Verify same match and correct role, then use the EC Sync button and check the actual signature on CJ. |
| Stuck after normal checks | Before restarting, capture Settings → Connections status on each of the two affected tablets; note names, last sync/check/attempt and error. On the CJ use **Connection test / log → Export test log (CSV)**. Save unfinished edits first. Fully restart both affected tablets and reopen the CJ then EC. If still stuck, send the logs to the mentor and fall back to paper. |
| No Internet, TBA import failed | Offline local workflow still works; check the Internet label, explicit error and exact key/event. Use local CSV/JSON if needed. |
| Imported Scout observations stale | Export fresh confirmed JSON in Scout and import locally again. No cross-app Bluetooth. |
| File picker interrupts radio | Return to JiggaGrid, verify Junction resumed and ECs reconnect. If manually stopped, tap Start Junction. |

The app clock uses CJ time where available: **CJ**, **CJ hold** after stale
sample, or **Local**. It does not change Android's clock. Set date, time and
time zone correctly before an event. Red and orange are not a reason to
press Reset. Full reset erases local app records; ask the mentor first.

## 7. Rehearse before relying on the display

- [ ] Current competition rules and FTA permit the intended radio operation.
- [ ] Charge tablets, safe power and mounts, labels, matching production APKs.
- [ ] CJ + three ECs all connected/configuration-ready, actual role and match verified.
- [ ] Run practice matches: subordinate approvals, measured battery, final approval,
      Drive advancement with pending return; Electrical must enter prior end voltage before next sign-off.
- [ ] Test editable checklists, Pit Inventory CSV/XLSX import and movements, actual Battery Beak entries and graphs.
- [ ] Simultaneous independent edits, disconnect/reconnect, rejected unknown peer,
      explicit Stop then reopen, auto-start after picker, long-shift endurance.
- [ ] Export/verify JSON and battery CSV; USB file-transfer/picker test.
- [ ] Check both orientations, dimming/wake touch and correct clock.
- [ ] Keep paper checklist/manual battery log available.

Team 6344 exercised smaller real Lab tablet configurations and the existing
workflow. Automated native and browser tests use fixtures, not physical radio.
Simultaneous four-tablet configuration, physical USB and event-shift performance
are deployment validation checks, not guaranteed solely by software tests.
