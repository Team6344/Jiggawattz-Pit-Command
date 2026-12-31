# Admin / mentor — setup and supervision
**JiggaGrid 2027.1.0 · Team 6344**

Admin sees all role tools and can complete/sign every role. It is a local
workflow selector, not a password or permission system. Restrict role changes
through team practice and mentor supervision. Do not use it to fabricate
someone else's approval or bypass real checks.

## First setup

- Use the same signed 2027.1.0 production version on every tablet. Export and
  verify backups before upgrades. Do not mix production and Lab connections.
- Pair in Android, use the Setup wizard to configure team/event/schedule/battery
  roster, start the CJ, and explicitly approve and assign each of three ECs.
  Wait for actual configuration readiness. Existing configured tablets can
  reopen setup. [Detailed setup](../SYNC.md).
- Ordinary Settings changes save automatically. Configure touch sizes, dimming,
  and optional TBA key on the Junction.
- Import schedule only on one tablet, preferably Junction. CSV/JSON offline;
  optional TBA uses an event code/API read key with internet.
- Register and verify battery roster with Electrical; confirm no outstanding
  test assignments before a new rehearsal.
- Load appropriately licensed field image in Admin → Field → Import field
  image (PNG/JPG/WebP up to 6 MB). Bundled 2026 REBUILT image is for practice.
  Import a matching field locally on the Drive tablet as Admin before switching
  back to Drive. Local CAD GLB loads from Robot → 3D model; do not expect
  field image pixels or CAD to sync. Saved field plans do sync in the Drive match record; import matching image files on other tablets.

![Coach wizard showing approved distinct roles](../screenshots/hub-all-ready-1280.png)

## During the event rehearsal

All five lower tool tabs are available: Robot, Batteries, Parts,
Programming Changes and Field. Use Batteries for **Assign to Q…** and **Return to charger**; the Event Desk battery line is read-only. The four upper role indicators follow the six lower tasks automatically.
Electrical stays a separate actual check. All are shared match data. In role workflow, sign each role only
after its actual checks; final Drive approval depends on valid Mechanical,
Electrical and Controls signatures. Admin can give final approval if
necessary, but Drive at Junction is the intended operator. Admin-only
matches with no role workflow started retain an all-in-one sign-off.
Admin can complete a match with the existing ending-voltage prompt; explicit
Record later leaves the battery reserved until the reading is saved. In the
normal split workflow, Electrical records the value and Drive advances.

## Backups, diagnostics and training

- Settings → Files & backup → Export backup at start/end of day and before upgrades; protect
  the file. Import replaces local records. Never restore over live event
  data without a verified backup and a reviewed recovery plan.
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
