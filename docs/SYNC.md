# JiggaGrid 2.0.0 — Bluetooth setup and operations
**Yale Jiggawattz · FRC Team 6344 · Offline pit operations**

**Current production: 2.0.0.** All tablets participating in one event
must use the same production version. Lab and production use separate
packages, data and Bluetooth service UUIDs. Do not mix v1.3, Lab, or v2
production devices. The previous v1.3.0 release is retained in history;
fresh event setup is the expected 2.0 deployment. No automatic v1.3 peer
journal migration is supported.

## 1. What it does

JiggaGrid is an Android app that stores pit information on each tablet. The
tablets can work independently with no internet. Bluetooth keeps their
records in sync when they are close enough to connect. There is no external
server, team Wi-Fi hotspot, Google Play requirement, or cloud account.

| Role | Purpose |
| --- | --- |
| **Central Junction Tablet (CJ)** | Stays at the pit table. Listens for approved Energy Conduits. Students can edit records here too. |
| **Energy Conduit Tablet (EC)** | Mobile tablet. Students can read and edit pit records offline. Exchanges updates with the CJ when nearby. |

```text
                     CENTRAL JUNCTION (CJ)
                         Pit table
                     /       |       \
                 Bluetooth Bluetooth Bluetooth
                    /        |        \
                  EC 1      EC 2      EC 3
                (tested)   (planned) (planned)
```

JiggaGrid 2.0 keeps one paired Bluetooth connection per approved EC,
up to three; the CJ serializes merge transactions rather than closing the
connection between them. This is a hub-and-spoke topology, not a mesh. **Physical scope exercised during Lab development: one CJ
plus one EC (two tablets).** The software permits up to three approved ECs
(1 CJ + 3 ECs, four tablets total). The multi-EC configuration is expected to
work, but simultaneous multi-EC use, capacity, range and long-shift power
consumption have not been physically tested. Validate those before relying
on that configuration at an event.

## 2. Install or update

Export and verify any prior data before installation. Obtain the signed
**JiggaGrid-2.0.0.apk** from the [2.0.0 release](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v2.0.0). The launcher is **JiggaGrid**, without a LAB or BETA badge.
Connect each tablet to the computer, enable USB debugging as needed, and
accept its ADB authorization.

```sh
adb devices
adb install -r ~/Downloads/JiggaGrid-2.0.0.apk
```

With two devices connected select each by its ADB serial. Use the same
signed production build on every tablet. The production package is
org.team6344.pitcommand; the Lab app stays separate.
Use fresh event data: do not create a mixed-version peer network or clear
prior records before verifying your backups. A mentor should coordinate
initial setup and choose one authoritative Junction. See the
[deployment checklist](RELEASE-CHECKLIST.md).

## 3. Set up Bluetooth once

Use fictional test data first. Starting with one populated tablet and the
other empty avoids independently creating duplicate match labels.

### Central Junction

1. In Android Bluetooth settings, pair each intended EC to the CJ. Accept
   the system pairing prompts on both devices. Give tablets distinctive
   Android Bluetooth names if needed.
2. Open JiggaGrid; tap **Sync Settings**; allow **Nearby devices** permission
   when asked.
3. Choose **Set up Central Junction Tablet**.
4. Select the intended EC(s) in **Approve Energy Conduit Tablets (max 3)**.
   Tap **Save**, then dismiss the confirmation.
5. Tap **Start Junction**. It changes to **Stop Junction**. The status row
   should show **CENTRAL JUNCTION TABLET**, the device name/ID, and
   **Junction ready · 1/3 approved** for one approved EC.

Keep the CJ powered and JiggaGrid open. Leaving the foreground stops the
listener. In stable 2.0.0, an Android listener open/accept failure can also stop Junction; dismiss the error and tap **Start Junction** again. The listener does not restart automatically in this version. Never assume the Conduit is current until records are verified.

### Energy Conduit

1. Open JiggaGrid on the paired EC. Tap **Sync Settings** and allow Nearby
   devices access.
2. Choose **Set up Energy Conduit Tablet**. Select the CJ if a list appears
   and tap **Save**.
3. An **Enable automatic sync?** confirmation appears. Tap **Enable** if
   the event rules permit it. If you prefer manual sync, cancel this prompt;
   the partner remains remembered. You can use **Sync Settings → Turn
   auto-sync on** later.
4. The status should show **ENERGY CONDUIT TABLET**, **Auto ON** and the
   remembered Junction. Both apps must be open. Wait for the first full
   exchange and check that both devices display the same records.

You only need to choose roles and approved partners once. Students don't
need to know Bluetooth connection details in routine operation.

## 4. Everyday operation

- Set each tablet’s local pit crew role in Settings (separate from its Bluetooth topology). Drive Team uses Junction; Mechanical, Electrical and Controls use Conduits. Admin can access all tools. Save changes before leaving a form. See [role setup](ROLES.md) and [training](training/README.md).
- In auto mode, leave the EC open; it will check the CJ and synchronize
  without anyone touching the Sync button.
- **Check** is the last successful contact/revision check. **Sync** is the
  last completed full exchange, so it may remain unchanged when nothing
  has changed.
- **Sync** on the EC forces a manual full exchange when the CJ is running.
  If an automatic exchange is already underway, let it finish first; the
  button may temporarily show **Cancel sync**.
- Use **Sync Settings → View Junction sync history** for per-device last
  successful exchange. When the Junction is running, use **Sync Settings →
  Sync history**. Open **More → Sync details** for Bluetooth diagnostics.
- To disable auto-sync, choose **Sync Settings → Turn auto-sync off** on the
  EC. To stop the CJ, tap **Stop Junction**.

### When does synchronization happen?

| Trigger | What happens |
| --- | --- |
| EC saves a changed record | The persistent connection worker wakes immediately and requests a full causal merge. |
| CJ saves a changed record | It sends a revision notice to each approved connected Conduit; each requests a merge on its existing socket. |
| No records changed | Lightweight heartbeat every seven seconds. No record payload, no repeated Bluetooth reconnect. |
| One minute since last full exchange | A full reconciliation is attempted even if unchanged. |
| User enters text or edits a plan | Auto-sync defers while an input/draft is active; saved data remains local. |
| Connection fails | Socket is closed; reconnect after 2, 4, 8, 16, 32 or 60 seconds, then full reconciliation. |
| Conflicting edits | Auto-sync pauses; tap Sync for manual conflict review. |

The [illustrated role workflow](SCREENSHOTS.md) uses real stable web-view captures with fictional records; Android pairing dialogs and live radio status are not depicted.

The Junction serializes the existing causal exchange across its approved
Conduits. A busy Junction replies to wait and retry. Heartbeat loss closes
a stalled idle link; failed exchanges close the link and re-reconcile,
rather than reusing uncertain buffered messages. These are target times,
not actual radio latency guarantees. Radio range, active entry, manual
conflict review and multiple peers affect delivery. No sync occurs while the app is closed. Physical multi-Conduit endurance testing remains outstanding.

## 5. What is synchronized?

**Included:** Local event and match records (schedule, match labels,
alliance details, completion/readiness and sign-off), pit notes, robot tasks,
battery inventory and status, parts records, check-ins and per-match field plans. The field image itself stays local.

**Not synchronized:** Android or JiggaGrid settings, API keys/credentials,
custom cards, CAD files/models, field images, local undo/redo history, browser data, or arbitrary tablet files.
Optional The Blue Alliance data is not fetched through another tablet;
offline match times/results remain manual. Export/import backup is a
separate local operation and can change what is synchronized next.

Records have stable IDs and revision history. Edits on different records or different roles of the same match
merge without overwriting one another, including when tablets were
disconnected. Deleted records retain history so stale peers do not silently
bring them back. Conflicting edits to the same record or same role partition require a decision:
there is no silent newest-timestamp-wins behavior. The affected upcoming role loses sign-off and final Drive approval must be reviewed again. Normal committed merges refresh the affected cards in-place rather than reloading the full app. Treat official match queues
and field announcements as authoritative.

## 6. Recover from a disconnect or conflict

**Disconnected:** Keep working. Turn Bluetooth back on and bring the EC
within range. Ensure the CJ is still listening and the EC is open with Auto
ON. After its retry, it will merge independent edits from both devices. If
needed, tap Sync on the EC for a manual exchange. Check both tablets before
assuming every record is current.

**Conflict:** When the same record or same role partition was edited independently, the EC shows a
conflict status and stops automatic exchanges. Tap **Sync** there. Compare
the two records, choose the correct complete record (**Keep this**, **Keep
other**), review/apply the choices, and allow the CJ to confirm if prompted.
If duplicate independently-created match labels are reported, resolve the
duplicates before retrying. Re-check any cleared upcoming match sign-off.
After a successful manual resolution automatic sync resumes.

If a transfer is interrupted halfway through, do not recreate records.
Re-run sync when both tablets are available; merge history and recoverable
local writes make retries safe. Export a fresh backup if you need to retain
records before making significant changes.

## 7. Troubleshooting

| Symptom | Check or fix |
| --- | --- |
| Role says TABLET A/B | The original manual pair mode was selected. Open Sync Settings and choose the CJ/EC role instead. |
| CJ says Junction paused or Junction unavailable | Dismiss any failure dialog; tap Start Junction again. Keep the app in the foreground. |
| EC says Auto OFF | Sync Settings → Turn auto-sync on → Enable. |
| No approved tablet | Pair in Android first, then approve it in the CJ app. |
| Waiting for editing to finish | Save/complete the edit and leave the input field. |
| Sync pending / retry | Check Bluetooth is on, the CJ says Junction ready, both apps remain awake, and they are within range. |
| Check updates but Sync is old | The tablets are communicating; no records changed since the full exchange. |
| Conflict: tap Sync | Resolve it manually using the steps above. |
| Device picker shows duplicate names | Use distinct Android Bluetooth names or compare the address suffix shown in JiggaGrid. |
| Other tablet has incompatible software | Make sure every tablet has the same released JiggaGrid version. |

Open **More → Sync details** for diagnostics: persistent connection, last full session duration, most recent failure retained after recovery,  tablet name/ID, role, Bluetooth
availability, remembered partner/approved devices, listener/scheduler state,
last check, last attempt and error. If sync stops updating, capture both status rows, recent Check/Sync times, error messages and app versions if practical, then close and reopen both apps and restart Junction/Auto. Do not assume the last successful transfer confirms a new change arrived. Do not clear production data
without a verified backup.

## 8. Manual two-tablet mode (1.0 behavior)

If you don't need CJ/EC mode, pair two tablets in Android, open **Sync
Settings → Manual two-tablet sync** on each, remember its partner, and choose
**Tablet A** on one and **Tablet B** on the other. After first setup the
students tap **Sync** on both tablets in either order. No auto-sync in this
mode; both remain editable.

## 9. Competition checklist and validation

- [ ] Check the current FIRST manual and event-specific instructions; only
  enable Bluetooth if allowed, and stop if instructed by event staff.
- [ ] Charge devices, mount and power the CJ safely; open JiggaGrid and
  Start Junction.
- [ ] Check the EC registration, Auto ON and recent Check time.
- [ ] Verify all devices show the same match queue, readiness and pit records.
- [ ] Make a JSON backup at the start/end of the day and before any updates.
- [ ] Keep a manual checklist/backup plan so the pit can operate if sync is
  unavailable.

**Historical stable validation:** On 2026-12-23 Team 6344 tested two Fire HD 10
(2019) tablets running LineageOS 24.0 with independent edits, rapid CJ→EC
updates, clean configuration with reversed roles, two minutes of
Bluetooth disconnection, automatic reconnect merging separate edits and
manual resolution of same-record conflicts. 159 JavaScript tests and 26
native scheduler assertions pass. Other Android models and full-shift
endurance are not yet validated. The 1 CJ + 3 EC configuration is supported
by design, not a tested hardware claim.

During v2 Lab testing on Dec 27, two-tablet role sign-off, CAD loading, field plans and persistent synchronization were exercised. Initial Beta 14 persistent sync was reported working flawlessly so far, and Beta 15 field planning worked well. Sustained reliability and simultaneous four-tablet operation still need validation (issue #19). The final 2.0.0 code was tested locally and in CI; this does not substitute for real radio hardware testing.

This is an offline pit aid, not official competition timing, safety or
inspection equipment. Always follow official field instructions.

### Offline event clock

Set correct date, time and matching time zone on the Central Junction and
Conduits before an event. The Junction is the authority for **JiggaGrid's app
clock**, not an NTP server; Android settings are never changed. Each approved
Conduit obtains Junction UTC in existing full sync and lightweight check replies,
using two Junction timestamps and a monotonic round-trip estimate. No extra
Bluetooth connections or Internet requests are required. Slow or malformed
samples are ignored (maximum estimated network round trip: 2 seconds);
record sync continues unchanged and retains causal conflict resolution.

The header displays CJ when using Junction time, Local while waiting for the
first sample, and CJ hold when the last valid sample is over two minutes old.
The Conduit keeps advancing the last estimate while disconnected; reopening
the app after a process restart falls back to local time until a new sample.
Sync Settings → Clock status (or More → sync details) shows offset and sample
age. Manual Tablet A/B sync does not elect a clock authority. Test Mode still
uses its configured date. Match countdowns, readiness sign-offs, battery
assignment/return and export timestamps use the app clock; existing records
are not retroactively modified. Set matching Android time zones; UTC offset
correction does not replace time zone configuration.

To verify on the paired tablets: turn off automatic time on a Conduit (leave time zone
unchanged), set it a minute fast, start Junction and enable Conduit auto sync.
Compare the app clocks; Clock status should show approximately -60 s. Retry
with the Conduit a minute slow (+60 s), disconnect/reconnect, verify CJ hold
after two minutes, confirm battery and readiness records and check that Android
system clocks were not changed. Restore Android automatic time afterward if desired.
