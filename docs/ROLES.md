# JiggaGrid v2.0.0 Beta 9: role-based pit operations
**Experimental Lab build; not production.** Existing JiggaGrid 1.3 and 1.x Lab
are unaffected. Install this same v2 Lab APK on each test tablet. App package
`org.team6344.pitcommand.lab.v2` and Bluetooth service are separate. Use
fictional test data; do not sync or restore v2 backup files into v1.x.

For student handouts and a coach-led rehearsal, see [Pit crew training](training/README.md).

## Configure the crew

In Settings → Pit crew role, select a role and Save. The role is specific to
the tablet and never exchanged as pit data. Existing layout preferences remain
local; the editable Layout Profiles section and header switcher are replaced
by the role selector and small role badge. The existing layout editor remains
available. All roles see overall readiness and can read the other checks.

| Role | Responsibilities |
| --- | --- |
| Mechanical | Mechanical inspection and bumpers/inspection in Event Desk; Bumper Color Checked and Guarding Checked in Robot/Parts; sign with initials. |
| Electrical | Electrical/battery check, named battery roster, starting and ending readings, battery assignment and charging status; sign with initials. |
| Controls | Software & controls in Event Desk; Drive test and Programming changes in the lower pane; sign with initials. |
| Drive team | Use the Central Junction. Manage event schedule, check Drive team ready, Starting position and Auton Selected, and perform the final sign-off after the other three roles. Complete the match after Electrical saves the ending reading. |
| Admin | Every check, schedule and battery function; can sign any role, including final drive approval. No override of required checks or starting measurement. For a match with no role-specific workflow started, Admin retains the 1.3 single-crew sign-off workflow. Once roles are used, Admin signs per role. |

The selector is a workflow aid, **not account authentication or a security
boundary**. Any user with Settings access can change the tablet role, including
Admin. Consider mentor-controlled access and an audit policy before competition.

## End-of-match procedure

Electrical records the end voltage in Batteries and returns the battery to
Charging before Drive Team advances to the next match. If the reading is
missing, Drive Team sees a reminder and must wait for Electrical. Admin may
use the existing completion prompt (including explicit Record later).
Admin and Electrical may manage batteries; Drive sees only the assigned battery and ending-reading status. Mechanical and Controls do not see battery tools.
Only Admin or Drive Team has schedule/import/completion controls; Drive Team
final approval and advancement require the Junction topology role.

## Synchronization and sign-off

The second-generation causal protocol tracks schedule/completion, workflow
mode, Mechanical, Electrical (including battery assignment), Controls and
Drive fields separately. Concurrent edits to different roles merge without a
whole-match conflict. Concurrent competing edits within one role require
explicit review and fresh initials for the affected role; no wall-clock
last-write-wins. Final Drive approval is bound to the exact three prerequisite
sign-off tokens and battery assignment/start voltage. A changed subordinate
check or new sign-off invalidates final readiness; other unaffected role
signatures remain. The historical signature is visible as re-sign required
until Drive/Admin signs again. Legacy Admin-only matches retain whole-record
conflict handling. Deletion versus concurrent edit requires explicit review.

Backups created by v2 are tagged `team6344-pitcommand-v2`; v2 can import an
explicitly selected v1 backup, but v1 will reject v2 backups instead of
silently stripping signatures. For Lab tests, import a practice schedule on
one tablet only and seed the others via Bluetooth to avoid duplicate records.

## Physical validation plan

1. Install v2 Lab on the test pair, pair in Android, approve the Conduit and
   start Junction. Use Drive role on Junction, Mechanical on Conduit. Import
   a fictional schedule only on Junction and sync. Role should stay local.
2. On Conduit, check the two upper and two lower Mechanical checks, enter initials and sign off.
   Junction should show their initials and both checks after syncing.
3. Switch Conduit to Electrical and enter an actual practice battery reading,
   assign and sign; switch to Controls and sign its check. Verify permissions
   and read-only controls before each role's edits.
4. At Junction, complete all three Drive checks. Verify the Final Sign-off panel names any pending roles and enables the final button only when prerequisites are met, then enter initials and sign.
   On Conduit, change a prior check and re-sign; Junction must show not-ready
   until a new final sign-off. Electrical records ending voltage then Drive
   advances. Admin can perform every action without circumventing prerequisites.
5. When four tablets are available, use three Conduits with three independent
   crew roles. Disconnect them, make same-match independent changes, reconnect
   in varied order. Repeat with same-role conflicts, interrupted transfers,
   signed match changes and reconnect recovery. Only simulation covers the
   four-tablet flow so far; physical multi-Conduit validation is still required.

Keep 1.3.0 as the production app. Role-specific workflow, four-tablet radio
performance and any security/access policy must be reviewed before promotion.

## Beta 2: focused crew tools and field/3D model

The Event Desk stays available for match context and role sign-offs. The
adjacent tool panel now shows only the relevant tabs:

- Mechanical: Robot (tasks and **3D model**) and Parts. No battery selector or
  battery details in Event Desk.
- Electrical: Batteries, including match assignment and readings.
- Controls: Programming Changes (the former Check-in records, retained without
  a storage or Bluetooth format change).
- Drive team: 2026 REBUILT field and a compact assigned-battery label in Event Desk.
  Tap the picture to expand it. Use the **Back** button to return. The field
  view reopens after a sync-driven WebView reload until Back is pressed.
- Admin: all five tool tabs, plus the option to import or reset the field image.

The bundled field image is derived from WPILib 2026.2.1 under its BSD-3-Clause
license, resized to 1920 px. The source is
[WPILib field image](https://github.com/wpilibsuite/allwpilib/blob/v2026.2.1/fieldImages/src/main/native/resources/edu/wpi/first/fields/2026-field.png).
See the unmodified upstream license in `public/fields/WPILib-LICENSE.txt`.
The cached image requires no connection. To change seasons, Admin → Field →
Import field image (PNG/JPG/WebP up to 6 MB); use appropriately licensed
imagery. It is local to the tablet, not synced with pit data.

### 3D robot model

The original viewer is still present, and Mechanical/Admin → Robot →
**3D model** opens it directly. Choose **Load model → Choose model files** and
pick a single `.glb` (recommended for 2 GB Fire tablets). The viewer also
supports URDF with accompanying meshes, or glTF with sidecar files selected
together. Standalone STEP and STL are not directly loaded; convert/export to
GLB, or use URDF with mesh resources. Existing Layout Editor's 3D Robot Viewer
card remains an alternative. Models are stored locally in the viewer's
IndexedDB; import one on each tablet that needs it, not through Bluetooth.

The original 14-part `tests/fixtures/JiggaGrid-Test-Robot.glb` is a small
fictional practice chassis with named meshes (not competition robot CAD).
Use it to test import, persistence, orbit, part selection and zoom. The sample and its reproducible generator are GPL-3.0-only. To test on
Omarchy with a USB-connected tablet:
`adb push ~/Downloads/JiggaGrid-Test-Robot.glb /sdcard/Download/`.
Then navigate to Downloads when loading the model. ADB /sdcard is internal
shared storage, not a requirement for a removable card.

### Beta 3: completion after a synced ending voltage

Drive's assigned-battery line now reports **Ending reading saved** or
**Ending reading pending** for the displayed match. Match Complete reads the
latest committed match record and opens an in-app confirmation (not a system
JavaScript confirmation). Cancel leaves it unchanged; Complete & next match
rechecks the ending reading and Junction role before saving. A background
merge waits while this short confirmation is open, avoiding interruption.
If the ending is still pending, the message names the exact match and pack;
Electrical should save that match's reading and sync again. Junction authority
is refreshed after page reloads.

### Beta 4 status outline and sync cadence

The app border is orange while the current role sign-off is pending, green
once that role has a valid saved signature, and neutral if no upcoming
match exists. Mechanical, Electrical and Controls each turn green for
their own sign-off even while other roles remain pending; Drive and Admin
require overall readiness. An invalidated sign-off or a new unsigned
match returns the outline to orange. The border is display-only and follows
persisted local or synchronized records even in the full-screen field/CAD
view. Android draws the border around the app including its native toolbar.

Saved record changes immediately wake EC auto-sync (subject to current
editing, connection availability, conflict and retry gates). Idle ECs
probe the Junction one second after the previous exchange, with one-minute
full reconciliation and unchanged failure backoff. CJ changes reach ECs on
their next probe. Verify with the physical tablets before promotion.

### Beta 5 smooth data refresh

Normal Bluetooth merges refresh affected mounted cards only after the durable
journal commits. The native WebView, top bar, fullscreen field/CAD and
unchanged sign-off outline remain mounted, without a blank screen flash.
Open match and battery-roster drafts defer background merges, as does
active text entry or the Drive completion dialog. A recovery reload is
retained only for a failed UI refresh or incomplete transaction.

### Beta 6 permanent per-match readiness tasks

Existing checks keep the same IDs and indices. Six additional checks start
unchecked on each match and are editable only by their role or Admin:

- Drive: Starting position, Auton Selected.
- Mechanical: Bumper Color Checked, Guarding Checked.
- Controls: Drive test, Programming changes (reviewed, including no changes).
- Electrical: unchanged.

The original shared status checks remain visible; role-specific extra tasks
are displayed on their assigned role and on Admin. All eleven checks count
toward overall readiness. Sign-off requires that role's own checks; changed
checks invalidate only their owning role and, when relevant, final Drive
approval. On upgrade, upcoming matches require the newly added checks and
fresh approvals (Electrical's unchanged valid approval is retained); match
history and battery measurements stay intact. Five-check peer records are
validated under their former canonical shape before being expanded, preserving
rank, causal clocks and tombstones. Completed old matches retain their
historical signatures without inventing new check results.

Update **every v2 Lab tablet** together. Beta 6 uses a new Bluetooth service
UUID to prevent older five-check builds from merging with eleven-check builds.
Existing device pairing, app package, role and data are retained; restart the
Junction and automatic Conduits normally. Production v1.3 remains unchanged.

### Beta 7 lower role workspace tasks

Move the six permanent tasks out of the Event Desk and into the lower tools
pane. Mechanical sees them in Robot/Parts, Controls above Programming
Changes, Drive above the field. Admin sees them on the corresponding
Robot/Parts, Programming Changes and Field tabs. The upper Event Desk
retains its five original checkboxes and the overall eleven-check progress
and role signature summary. Lower task checkboxes use the current persisted
match ID, obey role ownership, and update sign-off state and sync immediately.
They stay mounted independently of field/CAD and notes; new match resets
them and there is no delete control. No transport/schema change from Beta 6.


### Beta 8: explicit final approval

Every role-workflow Event Desk displays three prerequisite signature chips
(Mechanical, Electrical, Controls), followed by a distinct **FINAL SIGN-OFF ·
DRIVE TEAM** status panel. It names outstanding actual signatures and any
remaining Drive checks, battery prerequisite, or Junction requirement.
Once all prerequisites are satisfied, Drive Team enters initials and presses
**Final sign-off · Drive Team**. The action is disabled until the checks and
prerequisites are met. Entering initials is still required. An approved
match shows the final signer's initials and Robot ready. Changes made after
approval can require a fresh final approval; the panel identifies re-sign
required. Admin retains the ability to sign every role, including final
approval, and the legacy all-in-one workflow for an Admin-only match.

The field position and autonomous checks are confirmations only in Beta 8.
Interactive starting-position and route drawing are planned in
[issue #20](https://github.com/Team6344/Jiggawattz-Pit-Command/issues/20).
No transport/schema change from Beta 6/7.


### Beta 9: streamlined battery actions
Electrical (and Admin) select an available Ready pack in Batteries, enter the
actual starting voltage, then tap **Assign to Q…**. One action creates the
match battery log; no Event Desk dropdown or separate save step. The assigned
pack and outstanding returns remain visible even under the Ready filter.
The starting voltage is read-only during the active assignment; enter the
ending voltage and tap **Return to charger**. Match history and Charging
status are saved; the next match can be advanced on Drive when the ending
reading arrives. Release unused battery requires confirmation and is available
only for a current, unreturned assignment. Do not release a pack that ran a
match. If an old match was advanced before return, the outstanding pack stays
reserved until its ending reading is saved. Historical returned readings may
still be corrected in the roster. The old no-match staged start remains
supported, but it is not required for normal match assignment.
Drive and Admin/Electrical see only the read-only assigned battery and
return status in Event Desk; the other roles do not see battery controls.
No peer schema, Bluetooth UUID, cadence or production change.
