# Admin / mentor — setup and supervision
**JiggaGrid 2027.1.1 · Team 6344**

Admin sees all role tools and can complete/sign every role. It is a local
workflow selector, not a password or permission system. Restrict role changes
through team practice and mentor supervision. Do not use it to fabricate
someone else's approval or bypass real checks.

## First setup

- Use the same signed 2027.1.1 production version on every tablet. Export and
  verify backups before upgrades. Do not mix production and Lab connections.
- Pair in Android, use the Setup wizard to configure team/event/schedule/battery
  roster, start the CJ, and leave the CJ wizard on step 3. On each EC start
  its wizard, request approval, assign the actual role on CJ, confirm
  configuration-ready and Finish setup on each EC. Finish CJ LAST only after
  all six rows including 3/3 are ready. Existing configured tablets can
  reopen setup. [Detailed pairing/setup and screenshots](../SYNC.md) · [Sync conflict recovery](../SYNC-CONFLICTS.md).
- Ordinary Settings changes save automatically. Configure touch sizes, dimming,
  and optional TBA key on the Junction.
- Import schedule only on one tablet, preferably Junction. CSV/JSON offline;
  optional TBA uses an event code/API read key with internet.
- Register and verify battery roster with Electrical; confirm no outstanding
  test assignments before a new rehearsal.
- Load appropriately licensed field image in Admin → Drive Team → Import field
  image (PNG/JPG/WebP up to 6 MB). Bundled 2026 REBUILT image is for practice.
  Import a matching field locally on the Drive tablet as Admin before switching
  back to Drive. Local CAD GLB loads from Mechanical → 3D model; do not expect
  field image pixels or CAD to sync. Saved field plans do sync in the Drive match record; import matching image files on other tablets.

![Coach wizard showing approved distinct roles](../screenshots/setup-guide-cj-3ready-1280x800.png)

## During the event rehearsal

The four lower tabs are **Mechanical, Electrical, Programming, Drive Team**.
Admin can see every role. Set the actual task list at **Settings → Event & public data → Role checklists**. Add, rename, remove or reorder checks for untouched future matches; active and completed match snapshots are not silently changed.
The upper Event Desk mirrors every actual task in the lower role panel. Electrical
includes the read-only measured battery requirement plus optional custom checks. In role workflow, sign each role only
after its actual checks; final Drive approval depends on valid Mechanical,
Electrical and Programming signatures. Admin can give final approval if
necessary, but Drive at Junction is the intended operator. Admin-only
matches with no role workflow started retain an all-in-one sign-off.
Admin can complete a match with the existing ending-voltage prompt; explicit
Record later leaves the battery reserved until the reading is saved. In the
normal split workflow, Drive advances independently; Electrical records any
pending returns before its next sign-off. Match history is preserved while the queue is retained; export/archive it before clearing an event.

## Backups, diagnostics and training

- Settings → Files & backup → Export backup at start/end of day and before upgrades; protect
  the file. Import replaces local records. Never restore over live event
  data without a verified backup and a reviewed recovery plan.
- Electrical → Battery Health → Details: record first-use year from the battery’s label,
  review Beak tests and classify/retire as appropriate. Retirement requires typed
  RETIRE and a reason. Export health CSV to preserve the test history.
- Mechanical/Electrical → Pit Inventory: import the revised stock sheet once as Admin at the Junction;
  review any count discrepancy and correct against the actual shelf count. Export stock and movement CSV.
- Settings → Files & backup → Export battery history (CSV) after the event, before changing event
  name or clearing the queue. Review match readings and battery use counts.
- Confirm connected/synced status on all devices; review conflicts explicitly.
  Note that settings, credentials, local role, field images and CAD files
  are local. Keep individual copies as appropriate.
- Run the [coach-led rehearsal](README.md). Validate four physical tablets,
  repeat multiple matches, test disconnection/recovery and endurance before
  relying on the display at an event. Smaller configurations were tested; the
  simultaneous four-tablet and actual USB/picker tests remain deployment checks.
- Ensure radio use is permitted by current event rules and event staff.
  Maintain a manual backup procedure. The app is not official safety,
  inspection, scoring or timing equipment.

## Changing from practice to a real event or between events

**Coach-only.** You should not reset tablets between events: preserve existing
battery health, inventory and team configuration. A CJ changing events while a
disconnected EC still has old matches will intentionally produce a prior-event
conflict. Complete the steps in order.

1. Gather all four correctly assigned tablets, same app version, all foreground
   and connected. Review/resolve conflicts and verify every actual old-event
   record on CJ. Return any used battery with its actual ending voltage; release
   only a genuinely unused battery.
2. On CJ open **Settings → Files & backup → Export backup**. In Android Files
   pick a safe filename/location, save JSON and copy it to a separate computer
   or USB drive. Open the saved JSON or inspect a disposable test restore to
   confirm event, matches, measurements and notes. Export battery history (CSV)
   too; use Battery Health health CSV and Pit Inventory stock/movement CSV as
   appropriate. Retain local field/CAD images and private key/config separately.
3. As Admin or Drive on CJ, scroll Event Desk to **Match queue**. For each old
   match tap **Remove → confirm** only after its record is securely backed up.
   Keep the OLD event name until all removals have synced.
4. Wait for current Sync on **all four** tablets. Confirm zero matches on every
   tablet while still on the old event. If an EC was offline, reconnect it and
   resolve any pending old-event edits before proceeding. Never force a reset
   to discard those records.
5. On CJ reopen Settings → Tablet identity & role → Setup wizard, step 2.
   Enter the NEW event name (and exact optional TBA code), Save event, import
   the real schedule once. Confirm its match count; leave the roster and
   assignments intact. The CJ distributes the new event/schedule; finish wizard
   when three ECs are configured/current.
6. Verify correct first match, event, lineup and role on all four tablets.
   Import the current season field on CJ if needed. Preserve the old export
   separately. Recorded match-voltage graphs depend on retained match history;
   clearing the old schedule removes those match entries from the live graph,
   so keep the battery history export. Beak records and inventory remain.

Do not import an old backup over a live deployment just to view history. Restore
only on a separate disposable test setup with the correct matching app build
and isolated Bluetooth links. If protective conflict remains, consult the
[conflict guide](../SYNC-CONFLICTS.md) and coach.
