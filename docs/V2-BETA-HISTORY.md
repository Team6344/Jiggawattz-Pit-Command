# Historical development notes: v2.0 Lab Betas 1–16

**Archived for provenance; not current deployment instructions.** See [JiggaGrid 2.0 operations](ROLES.md) and [Bluetooth setup](SYNC.md).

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
| Mechanical | Bumper Color Checked and Guarding Checked in Robot/Parts automatically populate Bumpers and inspection / Mechanical inspection in Event Desk; sign with initials. |
| Electrical | Electrical/battery check, named battery roster, starting and ending readings, battery assignment and charging status; sign with initials. |
| Controls | Drive test and Programming changes in the lower pane automatically populate Software & controls; sign with initials. |
| Drive team | Use the Central Junction. Manage event schedule, check Starting position and Auton Selected (Drive team ready follows automatically), and perform the final sign-off after the other three roles. Complete the match after Electrical saves the ending reading. |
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

Beta 11 backups are tagged `team6344-pitcommand-v4` to protect saved field headings.
Beta 11 accepts earlier v1/v2/v3 backups; older builds reject v4 rather than
silently dropping headings. For Lab tests, import a practice schedule on
one tablet only and seed the others via Bluetooth to avoid duplicate records.

## Physical validation plan

1. Install v2 Lab on the test pair, pair in Android, approve the Conduit and
   start Junction. Use Drive role on Junction, Mechanical on Conduit. Import
   a fictional schedule only on Junction and sync. Role should stay local.
2. On Conduit, check the two lower Mechanical tasks and verify both upper indicators, enter initials and sign off.
   Junction should show their initials and both checks after syncing.
3. Switch Conduit to Electrical and enter an actual practice battery reading,
   assign and sign; switch to Controls and sign its check. Verify permissions
   and read-only controls before each role's edits.
4. At Junction, complete both lower Drive checks. Verify the Final Sign-off panel names any pending roles and enables the final button only when prerequisites are met, then enter initials and sign.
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

The field position and autonomous checks remain manual confirmations.
Beta 10 adds the interactive field planner requested in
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


### Beta 10: saved alliance field plans
Drive Team or Admin: open the Field image full screen. The match heading
shows current match/alliance, and the three colored robot buttons identify
our team and the scheduled two alliance partners (unassigned partner slots
remain placeholders until the schedule is populated). Select a robot, choose
**Set start**, then tap the desired point. Select **Draw path** and drag to
draw one route for that robot. Drawing again replaces that robot's route;
Undo restores the previous edit, Clear robot removes its marker/path, and
Clear plan asks before removing the entire current plan. Numbered markers and
paths use matching colors. Each completed gesture saves automatically.

The match history selector opens previously completed matches read-only;
select Current to return. When the current match advances, Current shows an
empty field unless a plan already exists for that specific match. Coordinates
are stored relative to the image, not screen pixels, so rotation does not
shift starts/paths. Sketch edits clear the two Drive confirmations and any
final signature, requiring explicit review and re-sign. All three allied
plans are sketches for human discussion, not official field geometry,
trajectory generation or executable robot code. No route is required to
sign off; the existing confirmations still describe the crew's actual checks.

Plans are part of the Drive section of a match: they join backups and causal
Bluetooth merges while independent Mechanical/Electrical/Controls edits
remain separate. Simultaneous divergent Drive edits require review.
Field image pixels remain local. Bundled field has a fixed identity; custom
images have content identities and locally archived copies for historical
review. A mismatched/unavailable image or changed alliance team list blocks
drawing over incorrect geometry; for a current match, clear and redraw only
after explicit confirmation. Import the matching file on the other tablet
to see its saved sketch.

**Update every Lab tablet to Beta 10 together.** New Bluetooth service UUID
isolates earlier builds (Beta 6–9) that cannot interpret field plan records.
Package, signing key, existing records and Android pairing are unchanged.
New backups use v3; older backups may be explicitly imported. Production
1.3 remains untouched.


### Beta 11: scaled, rotating robot footprints
The three robot start markers are now approximately 24 × 24 inches on the
field, rather than screen-size circles. The bundled 2026 REBUILT field uses
[WPILib 2026.2.1 field dimensions and image corners](https://github.com/wpilibsuite/allwpilib/blob/v2026.2.1/fieldImages/src/main/native/resources/edu/wpi/first/fields/2026-rebuilt.json):
54.269 × 26.474 ft, interior corners (245,118)–(3942,1914) in the original
4196 × 2035 image, resized without crop. This accounts for image margins.
Custom field images without calibration metadata use an explicitly approximate
standard-field scale. This is a planning sketch, not a clearance/inspection
tool; actual robot/bumpers may differ.

After placing a footprint, choose that robot and tap **⟲ 15°** or **⟳ 15°**
to rotate left/right. The dark triangle marks the robot front; 0° faces the
top of the field image, positive angles rotate clockwise. The heading and
position are saved independently for each robot and retained in match history.
Rotation is an edit and requires re-confirming Drive readiness. Earlier plans
without a saved heading display at 0°. Route endpoints remain small circles.

Update all v2 Lab tablets to Beta 11 together. New Bluetooth service UUID
isolates earlier builds that cannot interpret the heading. New v4 backups
retain headings; v1/v2/v3 backups are accepted. Android pairing, package,
existing data, cadence and stable 1.3 are unchanged.


### Beta 12: automatic initials prompt
On Mechanical, Electrical and Controls, check the last assigned upper or lower
task locally and the app automatically prompts for initials. Electrical
must still have an assigned measured battery if a roster exists.
Enter initials/name and explicitly confirm; a checked box by itself never
signs. The Event Desk header now describes the selected crew role's status,
and the existing orange/green border changes only after a valid persisted
signature. The overall Final Sign-off panel still shows the entire robot's
readiness and other role sign-offs.

Drive receives the final-approval prompt only after all its own tasks and
three prerequisite signatures are valid and it is on Central Junction.
If the last prerequisite arrives over Bluetooth while the Drive Team is
using a full-screen field planner, typing or another dialog, the prompt
waits until the student returns. Initials and explicit **Confirm final
approval** are required. Incoming subordinate checks do not automatically
prompt another tablet to sign someone else's work.

Cancel leaves tasks checked but approval pending. The retry sign-off action
is visible when eligible and not signed, but the permanent initials field
is removed from role workflow. A readiness change or new match resets the
signature and border; the next local completion can prompt again.
Admin can still sign each role explicitly, using the same initials dialog;
the legacy Admin-only match workflow remains intact. No data format,
Bluetooth service or timing changes from Beta 11; update all Lab tablets
together for consistent user experience.


### Beta 13: seven actual checks, automatic upper readiness rollup
Crew members check the necessary tasks in their lower workspace only, with
one exception: Electrical still directly checks **Electrical / battery**
after completing the inspection. The upper checkmarks are read-only
summaries of the lower tasks:

| Lower tasks (one tap each) | Automatic upper indicator |
| --- | --- |
| Guarding Checked | Mechanical inspection |
| Bumper Color Checked | Bumpers and inspection |
| Drive test **and** Programming changes | Software & controls |
| Starting position **and** Auton Selected | Drive team ready |

The readiness count is out of seven real tasks, not eleven duplicate
checkboxes. The last real task opens the Beta 12 initials prompt; cancel
leaves approval pending and confirmation explicitly signs the role and
turns its border green. Clearing a task clears its upper indicator and
invalidates relevant approvals. Drive still requires all subordinate
signatures and explicit final confirmation at the Junction. Admin has all
lower tasks plus Electrical; role-specific upper indicators are not editable
even by Admin because they follow recorded tasks.

The original eleven stored check indices, causal partitions, v4 backups,
Bluetooth UUID and cadence stay unchanged. On upcoming legacy matches,
normalize old upper values to the actual lower checks and remove any
affected stale signatures; completed match history stays unchanged.
The older canonical peer records are accepted for migration. Install the
same Beta 13 on all Lab tablets for consistent behavior.


### Beta 14: experimental event-driven persistent sync
Stay connected while JiggaGrid is open: each approved Conduit maintains its
own authenticated RFCOMM connection to Central Junction. Locally saved edits
wake the Conduit worker immediately; Junction changes send a revision notice
to every connected peer. Each notice requests a causal merge over the same
socket, not a new Bluetooth connection. The Junction serializes one merge
at a time across up to three connected Conduits. The seven-second heartbeat
carries clock samples and connection health; the one-minute full
reconciliation remains a safety net. Initial/reconnected links reconcile
fully; repeated failures retry after 2, 4, 8, 16, 32 and up to 60 seconds.
Existing input deferral, conflict review, durable merge journal and in-place
data refresh remain. A partial failed transaction closes its socket rather
than reusing ambiguous buffered frames. Manual Sync requests a full
reconciliation on the same live link, or connects if needed. Manual A/B mode
remains the original one-shot flow.

The toolbar reports connected peers/connection state. Bluetooth sync details
retains the most recent failure even after recovery, plus last full exchange
duration and seconds in timestamps. This is a transport experiment; native
wire and scheduler tests run on the host, not actual Android radios. Test
both directions, multiple successive matches, idle heartbeat, disconnect
and reconnect, manual Sync and conflict recovery on physical tablets.
Validate three simultaneous Conduits separately before competition.
New transport UUIDs require all Beta 14 tablets together; same package,
backup v4/data and pairing are retained. Earlier Lab beta source is
preserved as a fallback; production 1.3 remains untouched.


### Beta 15: numbered driver stations and optional opposing robots

The bundled REBUILT field shows B1–B3 and R1–R3 at their physical stations.
The Blue Alliance import retains both ordered team-key arrays; team 6344's
station is highlighted. Manual and older schedules show unassigned stations
until Drive/Admin uses **Assign stations** to choose the published order.
CSV imports may include red1, red2, red3, blue1, blue2, blue3. Do not infer
station order from a partner list. Duplicate or out-of-alliance assignments are
rejected. Custom field images show station assignments in text, not uncalibrated
locations.

**Opponents** selects opposing robots instead of the three alliance robots;
tap **Alliance** to switch back. Both sets of marks remain visible. Opposing
routes and footprints use dashed styling. All six robot positions, headings,
and routes remain match-specific, including read-only history. Editing a lineup
or sketch requires Drive to review its confirmations again. Plans are human
strategy sketches, never executable robot paths.

Beta 15 backup v5 retains station assignments and opponent sketches; v1–v4
can still be imported. Update both/all Lab tablets together. Beta 14's
persistent synchronization engine is unchanged except for UUID isolation.
The two-tablet Beta 14 field trial was reported working flawlessly so far;
four-tablet physical validation remains outstanding.

References: [FIRST REBUILT manual, Figure 5-14](https://firstfrc.blob.core.windows.net/frc2026/Manual/2026GameManual.pdf#page=28);
[TBA station-order reference](https://pkg.go.dev/github.com/the-blue-alliance/tba-cli%40v0.4.0/internal/frc#Station).


### Beta 16: reversible field editing

**Undo** and **Redo** step through the last 30 edits to the current match's
field sketch. Each placement/move, rotation, completed path, Clear robot and
confirmed Clear plan is a separate reversible edit. New edits after Undo
discard the redo branch. Undo history stays local to the editing tablet even
when leaving the field or reopening the app. The selected sketch alone syncs
as before; review Drive confirmations after any edit, undo or redo.
If another tablet changes the plan or the scheduled teams change, the local
journal resets rather than overwriting the newer plan. Advancing the match
starts a new journal; completed match history remains read-only.
Beta 15 was physically tested and reported working well. Beta 16 uses the
same v5 backup, package, certificate, service UUID and sync transport.
